from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import AlertEvent, AlertThresholdConfig
from app.schemas import AlertOut, AlertThresholdOut, AlertThresholdUpdate

router = APIRouter(prefix="/api/alerts", tags=["alerts"])


def _get_or_create_thresholds(db: Session) -> AlertThresholdConfig:
    t = db.query(AlertThresholdConfig).first()
    if not t:
        t = AlertThresholdConfig()
        db.add(t)
        db.commit()
        db.refresh(t)
    return t


@router.get("", response_model=list[AlertOut])
def list_alerts(limit: int = 50, db: Session = Depends(get_db)):
    return (
        db.query(AlertEvent)
        .order_by(AlertEvent.created_at.desc())
        .limit(max(1, min(limit, 200)))
        .all()
    )


@router.post("/{alert_id}/ack", response_model=AlertOut)
def acknowledge_alert(alert_id: int, db: Session = Depends(get_db)):
    ev = db.query(AlertEvent).filter(AlertEvent.id == alert_id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Alert not found")
    ev.acknowledged = True
    db.commit()
    db.refresh(ev)
    return ev


@router.post("/ack-all")
def acknowledge_all_alerts(db: Session = Depends(get_db)):
    db.query(AlertEvent).filter(AlertEvent.acknowledged == False).update({"acknowledged": True})
    db.commit()
    return {"acknowledged_all": True}


@router.delete("")
def clear_alerts(db: Session = Depends(get_db)):
    db.query(AlertEvent).delete()
    db.commit()
    return {"cleared": True}


@router.get("/thresholds", response_model=AlertThresholdOut)
def get_thresholds(db: Session = Depends(get_db)):
    return _get_or_create_thresholds(db)


@router.put("/thresholds", response_model=AlertThresholdOut)
def update_thresholds(payload: AlertThresholdUpdate, db: Session = Depends(get_db)):
    t = _get_or_create_thresholds(db)
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(t, k, v)
    db.commit()
    db.refresh(t)
    return t
