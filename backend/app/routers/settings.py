from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import DeviceConfig
from app.schemas import DeviceConfigOut, DeviceConfigUpdate
from app.services.runtime import runtime

router = APIRouter(prefix="/api/settings", tags=["settings"])


def _get_or_create_cfg(db: Session) -> DeviceConfig:
    cfg = db.query(DeviceConfig).first()
    if not cfg:
        cfg = DeviceConfig()
        db.add(cfg)
        db.commit()
        db.refresh(cfg)
    return cfg


@router.get("/device", response_model=DeviceConfigOut)
def get_device_config(db: Session = Depends(get_db)):
    return _get_or_create_cfg(db)


@router.put("/device", response_model=DeviceConfigOut)
async def update_device_config(payload: DeviceConfigUpdate, db: Session = Depends(get_db)):
    cfg = _get_or_create_cfg(db)
    updates = payload.model_dump(exclude_unset=True)
    for k, v in updates.items():
        setattr(cfg, k, v)
    db.commit()
    db.refresh(cfg)

    # Sync live runtime state immediately
    runtime.operating_mode = cfg.operating_mode
    runtime.wifi_enabled = cfg.wifi_enabled
    runtime.wifi_protocol = cfg.wifi_protocol
    runtime.esp32_ip = cfg.esp32_ip or ""
    runtime.esp32_port = int(cfg.esp32_port or 80)
    runtime.esp32_data_path = cfg.esp32_data_path or "/data"
    runtime.esp32_ws_url = cfg.esp32_ws_url or ""
    runtime.poll_interval_ms = int(cfg.poll_interval_ms or 1000)
    runtime.auto_reconnect = bool(cfg.auto_reconnect)
    runtime.connection_timeout_seconds = int(cfg.connection_timeout_seconds or 8)
    runtime.restart_wifi_client()

    await runtime.broadcast({"type": "status", "status": runtime.get_status()})
    return cfg


@router.get("/diagnostics")
def get_diagnostics(db: Session = Depends(get_db)):
    cfg = _get_or_create_cfg(db)
    status = runtime.get_status()
    return {
        "device_name": cfg.device_name,
        "status": status,
        "sensors_enabled": cfg.sensors_enabled,
        "ble": {
            "service_uuid": cfg.ble_service_uuid,
            "characteristic_uuid": cfg.ble_characteristic_uuid,
        },
        "recent_raw_count": len(runtime.recent_raw_log),
        "latest_raw_packet": runtime.recent_raw_log[-1] if runtime.recent_raw_log else None,
    }
