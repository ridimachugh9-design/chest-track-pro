import asyncio
import json
from typing import Any
import httpx
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import DeviceConfig
from app.schemas import (
    ModeSwitchRequest,
    WifiConnectRequest,
    WifiScanRequest,
    WifiToggleRequest,
)
from app.services.runtime import get_local_ipv4_addresses, runtime

router = APIRouter(prefix="/api/wifi", tags=["wifi"])


def _get_or_create_cfg(db: Session) -> DeviceConfig:
    cfg = db.query(DeviceConfig).first()
    if not cfg:
        cfg = DeviceConfig()
        db.add(cfg)
        db.commit()
        db.refresh(cfg)
    return cfg


@router.get("/status")
def get_wifi_status():
    return runtime.get_status()


@router.get("/network-info")
def get_network_info():
    ips = get_local_ipv4_addresses()
    primary = ips[0]["ip"] if ips else "127.0.0.1"
    return {
        "server_ips": ips,
        "primary_ip": primary,
        "port": 8000,
        "http_push_endpoint": f"http://{primary}:8000/api/telemetry",
        "ws_push_endpoint": f"ws://{primary}:8000/ws/esp32",
        "example_esp32_pull_url": "http://<ESP32_IP>/data",
    }


@router.post("/toggle")
async def toggle_wifi(payload: WifiToggleRequest, db: Session = Depends(get_db)):
    cfg = _get_or_create_cfg(db)
    cfg.wifi_enabled = payload.enabled
    db.commit()

    runtime.wifi_enabled = payload.enabled
    if payload.enabled:
        runtime.wifi_status = "listening"
        runtime.wifi_last_error = None
        if runtime.wifi_protocol in {"http_pull", "ws_client"} and (runtime.esp32_ip or runtime.esp32_ws_url):
            runtime.restart_wifi_client()
    else:
        await runtime.stop_wifi_client()
        runtime.wifi_status = "disabled"
        runtime.wifi_last_error = None

    await runtime.broadcast({"type": "status", "status": runtime.get_status()})
    return runtime.get_status()


@router.post("/connect")
async def connect_esp32_wifi(payload: WifiConnectRequest, db: Session = Depends(get_db)):
    cfg = _get_or_create_cfg(db)
    if not runtime.wifi_enabled:
        cfg.wifi_enabled = True
        runtime.wifi_enabled = True

    clean_ip = (payload.esp32_ip or "").strip()
    clean_ws = (payload.esp32_ws_url or "").strip()

    if payload.protocol == "http_pull" and not clean_ip:
        raise HTTPException(status_code=400, detail="Enter the ESP32 IP address to connect via HTTP Pull.")
    if payload.protocol == "ws_client" and not (clean_ws or clean_ip):
        raise HTTPException(status_code=400, detail="Enter the ESP32 IP address or WebSocket URL.")

    cfg.wifi_protocol = payload.protocol
    cfg.esp32_ip = clean_ip
    cfg.esp32_port = payload.esp32_port
    cfg.esp32_data_path = payload.esp32_data_path if payload.esp32_data_path.startswith("/") else f"/{payload.esp32_data_path}"
    cfg.esp32_ws_url = clean_ws
    cfg.poll_interval_ms = payload.poll_interval_ms
    cfg.auto_reconnect = payload.auto_reconnect
    db.commit()

    runtime.wifi_protocol = cfg.wifi_protocol
    runtime.esp32_ip = cfg.esp32_ip
    runtime.esp32_port = cfg.esp32_port
    runtime.esp32_data_path = cfg.esp32_data_path
    runtime.esp32_ws_url = cfg.esp32_ws_url
    runtime.poll_interval_ms = cfg.poll_interval_ms
    runtime.auto_reconnect = cfg.auto_reconnect
    runtime.wifi_last_error = None
    runtime.reconnect_attempts = 0

    # Immediate probe when connecting via HTTP Pull so user gets instant honest feedback
    probe_result: dict[str, Any] | None = None
    if payload.protocol == "http_pull":
        url = f"http://{clean_ip}:{cfg.esp32_port}{cfg.esp32_data_path}"
        try:
            async with httpx.AsyncClient(timeout=3.5) as client:
                resp = await client.get(url)
            if resp.status_code == 200:
                data = resp.json()
                ingest = await runtime.ingest_hardware_packet(data, transport="wifi", source_ip=clean_ip)
                probe_result = {"reachable": True, "url": url, "status_code": 200, "ingest": ingest}
            else:
                probe_result = {"reachable": False, "url": url, "status_code": resp.status_code}
                runtime.wifi_last_error = f"HTTP {resp.status_code} from {url}"
                runtime.wifi_status = "error"
        except Exception as exc:
            probe_result = {"reachable": False, "url": url, "error": f"{exc.__class__.__name__}: {exc}"}
            runtime.wifi_last_error = f"Could not reach {url}: {exc.__class__.__name__}"
            runtime.wifi_status = "disconnected"

    runtime.restart_wifi_client()
    await runtime.broadcast({"type": "status", "status": runtime.get_status()})
    return {"status": runtime.get_status(), "probe": probe_result}


@router.post("/disconnect")
async def disconnect_esp32_wifi():
    await runtime.stop_wifi_client()
    runtime.last_wifi_packet_at = None
    runtime.wifi_status = "listening" if runtime.wifi_enabled else "disabled"
    runtime.wifi_last_error = None
    await runtime.broadcast({"type": "status", "status": runtime.get_status()})
    return runtime.get_status()


@router.post("/test-ip")
async def test_esp32_ip(payload: WifiConnectRequest):
    if not payload.esp32_ip:
        raise HTTPException(status_code=400, detail="ESP32 IP address is required.")
    path = payload.esp32_data_path if payload.esp32_data_path.startswith("/") else f"/{payload.esp32_data_path}"
    url = f"http://{payload.esp32_ip.strip()}:{payload.esp32_port}{path}"
    t0 = asyncio.get_running_loop().time()
    try:
        async with httpx.AsyncClient(timeout=3.5) as client:
            resp = await client.get(url)
        latency = round((asyncio.get_running_loop().time() - t0) * 1000.0, 1)
        body_preview = None
        valid_json = False
        try:
            body_preview = resp.json()
            valid_json = isinstance(body_preview, dict)
        except json.JSONDecodeError:
            body_preview = resp.text[:300]
        return {
            "reachable": resp.status_code == 200,
            "url": url,
            "status_code": resp.status_code,
            "latency_ms": latency,
            "valid_json": valid_json,
            "sample": body_preview,
        }
    except Exception as exc:
        return {
            "reachable": False,
            "url": url,
            "error": f"{exc.__class__.__name__}: {exc}",
        }


@router.post("/scan")
async def scan_wifi_subnet(payload: WifiScanRequest):
    """Lightweight LAN probe to locate an ESP32 serving JSON on the local Wi-Fi subnet."""
    subnet = (payload.subnet_prefix or "").strip()
    if not subnet:
        ips = get_local_ipv4_addresses()
        if not ips:
            raise HTTPException(status_code=400, detail="Could not detect local Wi-Fi subnet. Enter it manually (e.g. 192.168.1).")
        parts = ips[0]["ip"].split(".")
        subnet = ".".join(parts[:3])

    path = payload.path if payload.path.startswith("/") else f"/{payload.path}"
    start = min(payload.start_host, payload.end_host)
    end = min(254, max(payload.start_host, payload.end_host))
    if end - start > 80:
        end = start + 80

    sem = asyncio.Semaphore(16)
    found: list[dict[str, Any]] = []

    async def probe(host: int):
        ip = f"{subnet}.{host}"
        url = f"http://{ip}:{payload.port}{path}"
        async with sem:
            try:
                async with httpx.AsyncClient(timeout=0.55) as client:
                    resp = await client.get(url)
                if resp.status_code == 200:
                    data = resp.json()
                    if isinstance(data, dict) and any(
                        k in data for k in ("device_id", "heart_rate", "spo2", "ecg", "temperature")
                    ):
                        found.append(
                            {
                                "ip": ip,
                                "port": payload.port,
                                "path": path,
                                "device_id": data.get("device_id", "ESP32_DEVICE"),
                                "sample": data,
                            }
                        )
            except Exception:
                pass

    await asyncio.gather(*(probe(h) for h in range(start, end + 1)))
    return {
        "subnet_scanned": f"{subnet}.{start}-{end}",
        "port": payload.port,
        "path": path,
        "devices_found": found,
    }


@router.post("/mode")
async def switch_mode(payload: ModeSwitchRequest, db: Session = Depends(get_db)):
    cfg = _get_or_create_cfg(db)
    cfg.operating_mode = payload.mode
    db.commit()
    runtime.operating_mode = payload.mode
    await runtime.broadcast(
        {
            "type": "snapshot",
            "status": runtime.get_status(),
            "latest": runtime.get_latest_packet(),
            "history": runtime.get_buffer()[-90:],
            "raw_log": list(runtime.recent_raw_log)[-10:],
        }
    )
    return runtime.get_status()


@router.get("/raw-log")
def get_raw_packet_log():
    return list(runtime.recent_raw_log)
