from typing import Optional
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Athlete, PerformanceWeightConfig, WorkoutSession
from app.schemas import PerformanceWeightsOut, PerformanceWeightsUpdate
from app.services.analytics import (
    calculate_fatigue_trend,
    calculate_performance_score,
    calculate_recovery_trend,
)
from app.services.runtime import runtime

router = APIRouter(prefix="/api/analytics", tags=["analytics"])


def _get_or_create_weights(db: Session) -> PerformanceWeightConfig:
    w = db.query(PerformanceWeightConfig).first()
    if not w:
        w = PerformanceWeightConfig()
        db.add(w)
        db.commit()
        db.refresh(w)
    return w


@router.get("/weights", response_model=PerformanceWeightsOut)
def get_weights(db: Session = Depends(get_db)):
    return _get_or_create_weights(db)


@router.put("/weights", response_model=PerformanceWeightsOut)
def update_weights(payload: PerformanceWeightsUpdate, db: Session = Depends(get_db)):
    total = (
        payload.heart_rate_weight
        + payload.movement_weight
        + payload.breathing_weight
        + payload.hrv_weight
        + payload.duration_weight
    )
    if total <= 0:
        raise HTTPException(status_code=400, detail="At least one weight must be greater than 0.")
    w = _get_or_create_weights(db)
    w.heart_rate_weight = round(payload.heart_rate_weight, 3)
    w.movement_weight = round(payload.movement_weight, 3)
    w.breathing_weight = round(payload.breathing_weight, 3)
    w.hrv_weight = round(payload.hrv_weight, 3)
    w.duration_weight = round(payload.duration_weight, 3)
    db.commit()
    db.refresh(w)
    return w


@router.get("/overview")
def get_analytics_overview(athlete_id: Optional[int] = None, db: Session = Depends(get_db)):
    aid = athlete_id or runtime.active_athlete_id
    athlete = db.query(Athlete).filter(Athlete.id == aid).first() if aid else None
    weights = _get_or_create_weights(db)

    completed = []
    if athlete:
        completed = (
            db.query(WorkoutSession)
            .filter(WorkoutSession.athlete_id == athlete.id, WorkoutSession.status == "completed")
            .order_by(WorkoutSession.started_at.desc())
            .all()
        )

    latest = runtime.get_latest_packet()
    buf = [b for b in runtime.get_buffer() if not b.get("gap")]

    def _avg_buf(key: str) -> Optional[float]:
        vals = [b.get(key) for b in buf if b.get(key) is not None]
        return round(sum(vals) / len(vals), 2) if vals else None

    avg_hr = _avg_buf("heart_rate") if buf else (completed[0].avg_heart_rate if completed and runtime.operating_mode == "demo" else None)
    avg_mov = _avg_buf("movement_intensity") if buf else (completed[0].avg_movement_intensity if completed and runtime.operating_mode == "demo" else None)
    avg_br = _avg_buf("breathing_rate") if buf else (completed[0].avg_breathing_rate if completed and runtime.operating_mode == "demo" else None)
    avg_hrv = _avg_buf("hrv_rmssd") if buf else (completed[0].avg_hrv_rmssd if completed and runtime.operating_mode == "demo" else None)

    duration_s = 0.0
    if runtime.active_session_id:
        sess = db.query(WorkoutSession).filter(WorkoutSession.id == runtime.active_session_id).first()
        if sess:
            duration_s = sess.duration_seconds
    if duration_s == 0.0 and buf:
        duration_s = len(buf) * 0.5

    performance = calculate_performance_score(
        avg_hr=avg_hr,
        avg_movement=avg_mov,
        avg_breathing=avg_br,
        avg_hrv=avg_hrv,
        duration_seconds=duration_s,
        baseline_rhr=athlete.baseline_resting_hr if athlete else None,
        baseline_hrv=athlete.baseline_hrv_rmssd if athlete else None,
        baseline_br=athlete.baseline_breathing_rate if athlete else None,
        weights=weights,
    )

    fatigue = calculate_fatigue_trend(
        athlete=athlete,
        current_hr=latest.get("heart_rate") if latest else None,
        current_hrv=latest.get("hrv_rmssd") if latest else None,
        current_br=latest.get("breathing_rate") if latest else None,
        current_movement=latest.get("movement_intensity") if latest else None,
        recent_sessions=completed,
        signal_quality=latest.get("signal_quality") if latest else None,
    )

    recovery = calculate_recovery_trend(athlete=athlete, completed_sessions=completed)

    session_trends = [
        {
            "id": s.id,
            "title": s.title,
            "date": s.started_at.strftime("%b %d"),
            "source_mode": s.source_mode,
            "performance_score": s.performance_score,
            "fatigue_index": s.fatigue_index,
            "recovery_index": s.recovery_index,
            "avg_heart_rate": s.avg_heart_rate,
            "avg_hrv_rmssd": s.avg_hrv_rmssd,
            "resting_hr": s.resting_heart_rate_est or s.min_heart_rate,
            "avg_movement_intensity": s.avg_movement_intensity,
            "avg_breathing_rate": s.avg_breathing_rate,
        }
        for s in sorted(completed, key=lambda x: x.started_at)
    ]

    return {
        "mode": runtime.operating_mode,
        "athlete_id": athlete.id if athlete else None,
        "athlete_name": athlete.name if athlete else None,
        "performance": performance,
        "fatigue": fatigue,
        "recovery": recovery,
        "weights": {
            "heart_rate_weight": weights.heart_rate_weight,
            "movement_weight": weights.movement_weight,
            "breathing_weight": weights.breathing_weight,
            "hrv_weight": weights.hrv_weight,
            "duration_weight": weights.duration_weight,
        },
        "session_trends": session_trends,
    }
