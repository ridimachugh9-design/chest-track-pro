from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import (
    Athlete,
    DeviceConfig,
    PerformanceWeightConfig,
    TelemetrySample,
    WorkoutSession,
)
from app.schemas import SessionOut, SessionStartRequest
from app.services.analytics import summarize_session_samples
from app.services.reports import build_session_csv, build_session_pdf
from app.services.runtime import runtime

router = APIRouter(prefix="/api/sessions", tags=["sessions"])


def _compute_duration(sess: WorkoutSession) -> float:
    now = datetime.now(timezone.utc)
    start = sess.started_at
    if start.tzinfo is None:
        start = start.replace(tzinfo=timezone.utc)
    end_ref = sess.ended_at or now
    if end_ref.tzinfo is None:
        end_ref = end_ref.replace(tzinfo=timezone.utc)
    paused_extra = 0.0
    if sess.status == "paused" and sess.paused_at:
        p = sess.paused_at
        if p.tzinfo is None:
            p = p.replace(tzinfo=timezone.utc)
        paused_extra = max(0.0, (now - p).total_seconds())
    return max(0.0, (end_ref - start).total_seconds() - sess.total_paused_seconds - paused_extra)


@router.get("", response_model=list[SessionOut])
def list_sessions(
    athlete_id: Optional[int] = None,
    source_mode: Optional[str] = None,
    db: Session = Depends(get_db),
):
    q = db.query(WorkoutSession)
    if athlete_id is not None:
        q = q.filter(WorkoutSession.athlete_id == athlete_id)
    if source_mode in {"hardware", "demo"}:
        q = q.filter(WorkoutSession.source_mode == source_mode)
    rows = q.order_by(WorkoutSession.started_at.desc()).all()
    for r in rows:
        if r.status in {"active", "paused"}:
            r.duration_seconds = round(_compute_duration(r), 1)
    return rows


@router.get("/active", response_model=Optional[SessionOut])
def get_active_session(db: Session = Depends(get_db)):
    if not runtime.active_session_id:
        return None
    sess = db.query(WorkoutSession).filter(WorkoutSession.id == runtime.active_session_id).first()
    if not sess or sess.status == "completed":
        return None
    sess.duration_seconds = round(_compute_duration(sess), 1)
    return sess


@router.post("/start", response_model=SessionOut, status_code=201)
async def start_session(payload: SessionStartRequest, db: Session = Depends(get_db)):
    athlete = db.query(Athlete).filter(Athlete.id == payload.athlete_id).first()
    if not athlete:
        raise HTTPException(status_code=404, detail="Athlete not found")

    # End any lingering active session cleanly
    if runtime.active_session_id:
        old = db.query(WorkoutSession).filter(WorkoutSession.id == runtime.active_session_id).first()
        if old and old.status in {"active", "paused"}:
            old.status = "completed"
            old.ended_at = datetime.now(timezone.utc)
            old.duration_seconds = round(_compute_duration(old), 1)
            samples = db.query(TelemetrySample).filter(TelemetrySample.session_id == old.id).all()
            weights = db.query(PerformanceWeightConfig).first()
            summarize_session_samples(samples, old, athlete, weights)
            db.commit()

    sess = WorkoutSession(
        athlete_id=athlete.id,
        title=(payload.title or "Training Session").strip() or "Training Session",
        notes=payload.notes,
        source_mode=runtime.operating_mode,
        status="active",
        device_id=runtime.last_device_id if runtime.operating_mode == "hardware" else "DEMO_SIM_ESP32",
        started_at=datetime.now(timezone.utc),
    )
    db.add(sess)
    db.commit()
    db.refresh(sess)
    runtime.active_session_id = sess.id
    runtime.active_athlete_id = athlete.id
    await runtime.broadcast({"type": "status", "status": runtime.get_status()})
    return sess


@router.post("/{session_id}/pause", response_model=SessionOut)
async def pause_session(session_id: int, db: Session = Depends(get_db)):
    sess = db.query(WorkoutSession).filter(WorkoutSession.id == session_id).first()
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")
    if sess.status != "active":
        raise HTTPException(status_code=400, detail="Only an active session can be paused.")
    sess.status = "paused"
    sess.paused_at = datetime.now(timezone.utc)
    sess.duration_seconds = round(_compute_duration(sess), 1)
    db.commit()
    db.refresh(sess)
    await runtime.broadcast({"type": "status", "status": runtime.get_status()})
    return sess


@router.post("/{session_id}/resume", response_model=SessionOut)
async def resume_session(session_id: int, db: Session = Depends(get_db)):
    sess = db.query(WorkoutSession).filter(WorkoutSession.id == session_id).first()
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")
    if sess.status != "paused":
        raise HTTPException(status_code=400, detail="Only a paused session can be resumed.")
    now = datetime.now(timezone.utc)
    if sess.paused_at:
        p = sess.paused_at
        if p.tzinfo is None:
            p = p.replace(tzinfo=timezone.utc)
        sess.total_paused_seconds += max(0.0, (now - p).total_seconds())
    sess.paused_at = None
    sess.status = "active"
    db.commit()
    db.refresh(sess)
    await runtime.broadcast({"type": "status", "status": runtime.get_status()})
    return sess


@router.post("/{session_id}/end", response_model=SessionOut)
async def end_session(session_id: int, db: Session = Depends(get_db)):
    sess = db.query(WorkoutSession).filter(WorkoutSession.id == session_id).first()
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")
    now = datetime.now(timezone.utc)
    if sess.status == "paused" and sess.paused_at:
        p = sess.paused_at
        if p.tzinfo is None:
            p = p.replace(tzinfo=timezone.utc)
        sess.total_paused_seconds += max(0.0, (now - p).total_seconds())
    sess.paused_at = None
    sess.ended_at = now
    sess.status = "completed"
    sess.duration_seconds = round(_compute_duration(sess), 1)

    athlete = db.query(Athlete).filter(Athlete.id == sess.athlete_id).first()
    samples = db.query(TelemetrySample).filter(TelemetrySample.session_id == sess.id).order_by(TelemetrySample.recorded_at.asc()).all()
    weights = db.query(PerformanceWeightConfig).first()
    summarize_session_samples(samples, sess, athlete, weights)

    db.commit()
    db.refresh(sess)
    if runtime.active_session_id == sess.id:
        runtime.active_session_id = None
    await runtime.broadcast({"type": "status", "status": runtime.get_status()})
    return sess


@router.get("/{session_id}", response_model=SessionOut)
def get_session(session_id: int, db: Session = Depends(get_db)):
    sess = db.query(WorkoutSession).filter(WorkoutSession.id == session_id).first()
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")
    if sess.status in {"active", "paused"}:
        sess.duration_seconds = round(_compute_duration(sess), 1)
    return sess


@router.get("/{session_id}/samples")
def get_session_samples(session_id: int, limit: int = 400, db: Session = Depends(get_db)):
    rows = (
        db.query(TelemetrySample)
        .filter(TelemetrySample.session_id == session_id)
        .order_by(TelemetrySample.recorded_at.asc())
        .limit(max(1, min(limit, 2000)))
        .all()
    )
    return [
        {
            "recorded_at": r.recorded_at.isoformat(),
            "heart_rate": r.heart_rate,
            "spo2": r.spo2,
            "ecg": r.ecg,
            "hrv_rmssd": r.hrv_rmssd,
            "breathing_rate": r.breathing_rate,
            "movement_intensity": r.movement_intensity,
            "temperature": r.temperature,
            "pressure": r.pressure,
            "signal_quality": r.signal_quality,
            "transport": r.transport,
        }
        for r in rows
    ]


@router.delete("/{session_id}")
def delete_session(session_id: int, db: Session = Depends(get_db)):
    sess = db.query(WorkoutSession).filter(WorkoutSession.id == session_id).first()
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")
    if runtime.active_session_id == session_id:
        runtime.active_session_id = None
    db.delete(sess)
    db.commit()
    return {"deleted": True, "id": session_id}


@router.get("/{session_id}/export/csv")
def export_session_csv(session_id: int, db: Session = Depends(get_db)):
    sess = db.query(WorkoutSession).filter(WorkoutSession.id == session_id).first()
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")
    athlete = db.query(Athlete).filter(Athlete.id == sess.athlete_id).first()
    cfg = db.query(DeviceConfig).first()
    samples = (
        db.query(TelemetrySample)
        .filter(TelemetrySample.session_id == sess.id)
        .order_by(TelemetrySample.recorded_at.asc())
        .all()
    )
    csv_text = build_session_csv(sess, athlete, samples, include_raw=bool(cfg.export_include_raw if cfg else False))
    filename = f"chest_track_session_{sess.id}.csv"
    return Response(
        content=csv_text,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/{session_id}/export/pdf")
def export_session_pdf(session_id: int, db: Session = Depends(get_db)):
    sess = db.query(WorkoutSession).filter(WorkoutSession.id == session_id).first()
    if not sess:
        raise HTTPException(status_code=404, detail="Session not found")
    athlete = db.query(Athlete).filter(Athlete.id == sess.athlete_id).first()
    cfg = db.query(DeviceConfig).first()
    pdf_bytes = build_session_pdf(sess, athlete, include_disclaimer=bool(cfg.export_include_disclaimer if cfg else True))
    filename = f"chest_track_report_{sess.id}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
