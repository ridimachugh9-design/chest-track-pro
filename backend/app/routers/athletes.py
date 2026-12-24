from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Athlete, WorkoutSession
from app.schemas import (
    ActiveAthleteRequest,
    AthleteCreate,
    AthleteOut,
    AthleteUpdate,
    BaselineCalibrateRequest,
)
from app.services.runtime import runtime

router = APIRouter(prefix="/api/athletes", tags=["athletes"])


@router.get("", response_model=list[AthleteOut])
def list_athletes(db: Session = Depends(get_db)):
    return db.query(Athlete).order_by(Athlete.id.asc()).all()


@router.post("", response_model=AthleteOut, status_code=201)
def create_athlete(payload: AthleteCreate, db: Session = Depends(get_db)):
    athlete = Athlete(**payload.model_dump())
    db.add(athlete)
    db.commit()
    db.refresh(athlete)
    if runtime.active_athlete_id is None:
        runtime.active_athlete_id = athlete.id
    return athlete


@router.get("/{athlete_id}", response_model=AthleteOut)
def get_athlete(athlete_id: int, db: Session = Depends(get_db)):
    athlete = db.query(Athlete).filter(Athlete.id == athlete_id).first()
    if not athlete:
        raise HTTPException(status_code=404, detail="Athlete not found")
    return athlete


@router.put("/{athlete_id}", response_model=AthleteOut)
def update_athlete(athlete_id: int, payload: AthleteUpdate, db: Session = Depends(get_db)):
    athlete = db.query(Athlete).filter(Athlete.id == athlete_id).first()
    if not athlete:
        raise HTTPException(status_code=404, detail="Athlete not found")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(athlete, k, v)
    db.commit()
    db.refresh(athlete)
    return athlete


@router.delete("/{athlete_id}")
def delete_athlete(athlete_id: int, db: Session = Depends(get_db)):
    athlete = db.query(Athlete).filter(Athlete.id == athlete_id).first()
    if not athlete:
        raise HTTPException(status_code=404, detail="Athlete not found")
    count = db.query(Athlete).count()
    if count <= 1:
        raise HTTPException(status_code=400, detail="At least one athlete profile is required.")
    db.delete(athlete)
    db.commit()
    if runtime.active_athlete_id == athlete_id:
        next_a = db.query(Athlete).order_by(Athlete.id.asc()).first()
        runtime.active_athlete_id = next_a.id if next_a else None
    return {"deleted": True, "id": athlete_id}


@router.post("/select-active")
async def select_active_athlete(payload: ActiveAthleteRequest, db: Session = Depends(get_db)):
    athlete = db.query(Athlete).filter(Athlete.id == payload.athlete_id).first()
    if not athlete:
        raise HTTPException(status_code=404, detail="Athlete not found")
    runtime.active_athlete_id = athlete.id
    await runtime.broadcast({"type": "status", "status": runtime.get_status()})
    return {"active_athlete_id": athlete.id, "name": athlete.name}


@router.post("/{athlete_id}/calibrate-baseline", response_model=AthleteOut)
def calibrate_baseline(
    athlete_id: int,
    payload: BaselineCalibrateRequest,
    db: Session = Depends(get_db),
):
    athlete = db.query(Athlete).filter(Athlete.id == athlete_id).first()
    if not athlete:
        raise HTTPException(status_code=404, detail="Athlete not found")

    q = db.query(WorkoutSession).filter(
        WorkoutSession.athlete_id == athlete_id,
        WorkoutSession.status == "completed",
    )
    if payload.session_ids:
        q = q.filter(WorkoutSession.id.in_(payload.session_ids))
    sessions = q.all()
    if not sessions:
        raise HTTPException(
            status_code=400,
            detail="No completed workout sessions found to calibrate baseline.",
        )

    def avg_attr(attr: str):
        vals = [getattr(s, attr) for s in sessions if getattr(s, attr) is not None]
        return round(sum(vals) / len(vals), 1) if vals else None

    rhr = avg_attr("resting_heart_rate_est") or avg_attr("min_heart_rate")
    hrv = avg_attr("avg_hrv_rmssd")
    br = avg_attr("avg_breathing_rate")
    spo2 = avg_attr("avg_spo2")
    mov = avg_attr("avg_movement_intensity")

    if rhr is not None:
        athlete.baseline_resting_hr = rhr
    if hrv is not None:
        athlete.baseline_hrv_rmssd = hrv
    if br is not None:
        athlete.baseline_breathing_rate = br
    if spo2 is not None:
        athlete.baseline_spo2 = spo2
    if mov is not None:
        athlete.baseline_movement_intensity = mov
    athlete.baseline_sessions_count = len(sessions)
    athlete.baseline_updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(athlete)
    return athlete
