import json
from typing import Any
from fastapi import APIRouter, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse
from app.services.runtime import runtime

router = APIRouter(tags=["telemetry"])


@router.post("/api/telemetry")
async def ingest_esp32_http_push(request: Request):
    """Primary HTTP POST endpoint for ESP32 devices over Wi-Fi."""
    try:
        payload = await request.json()
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid JSON payload.")

    if not isinstance(payload, dict):
        raise HTTPException(status_code=400, detail="Payload must be a JSON object.")

    source_ip = request.client.host if request.client else None
    transport = str(payload.get("transport") or "wifi").lower()
    if transport not in {"wifi", "ble"}:
        transport = "wifi"

    result = await runtime.ingest_hardware_packet(
        raw_data=payload,
        transport=transport,
        source_ip=source_ip,
    )
    if not result.get("accepted"):
        code = 423 if result.get("reason") == "wifi_disabled" else 422
        return JSONResponse(status_code=code, content=result)
    return result


@router.post("/api/telemetry/ble")
async def ingest_ble_relay(payload: dict[str, Any]):
    """Receives parsed JSON sensor packets forwarded from browser Web Bluetooth BLE."""
    result = await runtime.ingest_hardware_packet(
        raw_data=payload,
        transport="ble",
        source_ip="web-bluetooth",
    )
    if not result.get("accepted"):
        return JSONResponse(status_code=422, content=result)
    return result


@router.get("/api/telemetry/latest")
def get_latest_telemetry():
    return {
        "mode": runtime.operating_mode,
        "status": runtime.get_status(),
        "data": runtime.get_latest_packet(),
    }


@router.get("/api/telemetry/history")
def get_telemetry_history(limit: int = 120):
    buf = runtime.get_buffer()
    return {
        "mode": runtime.operating_mode,
        "items": buf[-max(1, min(limit, 300)):],
    }


@router.websocket("/ws/telemetry")
async def dashboard_websocket(ws: WebSocket):
    """Real-time WebSocket stream consumed by the CHEST-TRACK PRO dashboard."""
    await runtime.register_client(ws)
    try:
        while True:
            msg = await ws.receive_text()
            if msg == "ping":
                await ws.send_json({"type": "pong"})
    except WebSocketDisconnect:
        runtime.unregister_client(ws)
    except Exception:
        runtime.unregister_client(ws)


@router.websocket("/ws/esp32")
async def esp32_websocket_ingest(ws: WebSocket):
    """Direct WebSocket endpoint where an ESP32 pushes JSON packets over Wi-Fi."""
    await ws.accept()
    source_ip = ws.client.host if ws.client else None
    try:
        while True:
            raw_text = await ws.receive_text()
            try:
                data = json.loads(raw_text)
            except json.JSONDecodeError:
                runtime.packets_rejected += 1
                await ws.send_json({"accepted": False, "reason": "invalid_json"})
                continue
            if not isinstance(data, dict):
                await ws.send_json({"accepted": False, "reason": "expected_object"})
                continue
            res = await runtime.ingest_hardware_packet(data, transport="wifi", source_ip=source_ip)
            await ws.send_json(res)
    except WebSocketDisconnect:
        pass
    except Exception:
        pass
