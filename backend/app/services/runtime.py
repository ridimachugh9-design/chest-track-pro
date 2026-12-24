import asyncio
import json
import socket
from collections import deque
from datetime import datetime, timezone
from typing import Any, Optional
import httpx
import websockets
from fastapi import WebSocket
from pydantic import ValidationError
from sqlalchemy.orm import Session

from app.config import settings
from app.database import SessionLocal
from app.models import (
    AlertThresholdConfig,
    Athlete,
    DeviceConfig,
    TelemetrySample,
    WorkoutSession,
)
from app.schemas import TelemetryPacketIn
from app.services.alerts import alert_evaluator
from app.services.analytics import compute_movement_intensity
from app.services.demo_simulator import demo_simulator


def get_local_ipv4_addresses() -> list[dict[str, str]]:
    """Discover real local IPv4 addresses on this machine for ESP32 Wi-Fi pairing."""
    results: list[dict[str, str]] = []
    seen: set[str] = set()
    try:
        sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        sock.settimeout(0.5)
        sock.connect(("8.8.8.8", 80))
        primary_ip = sock.getsockname()[0]
        sock.close()
        if primary_ip and not primary_ip.startswith("127."):
            results.append({"ip": primary_ip, "role": "primary_wifi_or_lan"})
            seen.add(primary_ip)
    except Exception:
        pass

    try:
        hostname = socket.gethostname()
        for info in socket.getaddrinfo(hostname, None, socket.AF_INET):
            ip = info[4][0]
            if ip and not ip.startswith("127.") and ip not in seen:
                results.append({"ip": ip, "role": "interface"})
                seen.add(ip)
    except Exception:
        pass

    return results


def _safe_iso_now() -> str:
    return datetime.now(timezone.utc).isoformat()


class RuntimeManager:
    """
    Central real-time hub for CHEST-TRACK PRO.
    - Strictly enforces Hardware Mode (ZERO fake data; Wi-Fi gate blocks output if disabled/disconnected).
    - Manages real ESP32 Wi-Fi communication: HTTP Push ingest, HTTP Pull polling, WebSocket client.
    - Relays BLE packets forwarded by the browser Web Bluetooth client.
    - Broadcasts validated telemetry, status changes, and alerts to dashboard WebSockets.
    """

    def __init__(self) -> None:
        self.clients: set[WebSocket] = set()
        self.operating_mode: str = settings.DEFAULT_MODE if settings.DEFAULT_MODE in {"hardware", "demo"} else "hardware"
        self.active_athlete_id: Optional[int] = None
        self.active_session_id: Optional[int] = None

        # Wi-Fi link state machine
        self.wifi_enabled: bool = True
        self.wifi_protocol: str = "http_push"  # http_push | http_pull | ws_client
        self.wifi_status: str = "listening"  # disabled | listening | connecting | connected | disconnected | error
        self.wifi_last_error: Optional[str] = None
        self.esp32_ip: str = ""
        self.esp32_port: int = 80
        self.esp32_data_path: str = "/data"
        self.esp32_ws_url: str = ""
        self.poll_interval_ms: int = 1000
        self.auto_reconnect: bool = True
        self.connection_timeout_seconds: int = settings.DEVICE_TIMEOUT_SECONDS
        self.last_esp32_source_ip: Optional[str] = None
        self.last_wifi_packet_at: Optional[datetime] = None
        self.last_ble_packet_at: Optional[datetime] = None
        self.last_packet_at: Optional[datetime] = None
        self.last_device_id: Optional[str] = None
        self.last_latency_ms: Optional[float] = None
        self.packets_received: int = 0
        self.packets_rejected: int = 0
        self.packets_dropped_wifi_off: int = 0
        self.reconnect_attempts: int = 0

        # Live buffers (strictly segregated per mode)
        self.latest_hardware_packet: Optional[dict[str, Any]] = None
        self.latest_demo_packet: Optional[dict[str, Any]] = None
        self.hardware_buffer: deque[dict[str, Any]] = deque(maxlen=180)
        self.demo_buffer: deque[dict[str, Any]] = deque(maxlen=180)
        self.recent_raw_log: deque[dict[str, Any]] = deque(maxlen=30)

        # Background tasks
        self._bg_tasks: list[asyncio.Task] = []
        self._wifi_client_task: Optional[asyncio.Task] = None
        self._disconnect_alert_sent: bool = False
        self._db_persist_counter: int = 0

    def sync_from_db(self) -> None:
        db = SessionLocal()
        try:
            cfg = db.query(DeviceConfig).first()
            if cfg:
                self.operating_mode = cfg.operating_mode if cfg.operating_mode in {"hardware", "demo"} else "hardware"
                self.wifi_enabled = bool(cfg.wifi_enabled)
                self.wifi_protocol = cfg.wifi_protocol or "http_push"
                self.esp32_ip = cfg.esp32_ip or ""
                self.esp32_port = int(cfg.esp32_port or 80)
                self.esp32_data_path = cfg.esp32_data_path or "/data"
                self.esp32_ws_url = cfg.esp32_ws_url or ""
                self.poll_interval_ms = int(cfg.poll_interval_ms or 1000)
                self.auto_reconnect = bool(cfg.auto_reconnect)
                self.connection_timeout_seconds = int(cfg.connection_timeout_seconds or settings.DEVICE_TIMEOUT_SECONDS)
                self.wifi_status = "listening" if self.wifi_enabled else "disabled"

            athlete = db.query(Athlete).filter(Athlete.is_active == True).order_by(Athlete.id.asc()).first()
            if athlete:
                self.active_athlete_id = athlete.id

            active_sess = (
                db.query(WorkoutSession)
                .filter(WorkoutSession.status.in_(["active", "paused"]))
                .order_by(WorkoutSession.started_at.desc())
                .first()
            )
            if active_sess:
                self.active_session_id = active_sess.id
        finally:
            db.close()

    async def start(self) -> None:
        self.sync_from_db()
        self._bg_tasks.append(asyncio.create_task(self._watchdog_loop()))
        self._bg_tasks.append(asyncio.create_task(self._demo_loop()))
        if self.wifi_enabled and self.wifi_protocol in {"http_pull", "ws_client"} and (self.esp32_ip or self.esp32_ws_url):
            self.restart_wifi_client()

    async def stop(self) -> None:
        await self.stop_wifi_client()
        for t in self._bg_tasks:
            t.cancel()
        self._bg_tasks.clear()

    def restart_wifi_client(self) -> None:
        if self._wifi_client_task and not self._wifi_client_task.done():
            self._wifi_client_task.cancel()
        if not self.wifi_enabled:
            self.wifi_status = "disabled"
            return
        if self.wifi_protocol == "http_pull" and self.esp32_ip:
            self._wifi_client_task = asyncio.create_task(self._http_pull_loop())
        elif self.wifi_protocol == "ws_client" and (self.esp32_ws_url or self.esp32_ip):
            self._wifi_client_task = asyncio.create_task(self._ws_client_loop())
        else:
            self.wifi_status = "listening"

    async def stop_wifi_client(self) -> None:
        if self._wifi_client_task and not self._wifi_client_task.done():
            self._wifi_client_task.cancel()
            try:
                await self._wifi_client_task
            except (asyncio.CancelledError, Exception):
                pass
        self._wifi_client_task = None

    def get_status(self) -> dict[str, Any]:
        now = datetime.now(timezone.utc)
        wifi_age = (now - self.last_wifi_packet_at).total_seconds() if self.last_wifi_packet_at else None
        ble_age = (now - self.last_ble_packet_at).total_seconds() if self.last_ble_packet_at else None
        wifi_live = bool(
            self.wifi_enabled
            and wifi_age is not None
            and wifi_age <= self.connection_timeout_seconds
        )
        ble_live = bool(ble_age is not None and ble_age <= self.connection_timeout_seconds)

        local_ips = get_local_ipv4_addresses()
        primary_ip = local_ips[0]["ip"] if local_ips else "127.0.0.1"

        return {
            "operating_mode": self.operating_mode,
            "active_athlete_id": self.active_athlete_id,
            "active_session_id": self.active_session_id,
            "wifi": {
                "enabled": self.wifi_enabled,
                "protocol": self.wifi_protocol,
                "status": "connected" if wifi_live else self.wifi_status,
                "connected": wifi_live,
                "esp32_ip": self.esp32_ip,
                "esp32_port": self.esp32_port,
                "esp32_data_path": self.esp32_data_path,
                "esp32_ws_url": self.esp32_ws_url,
                "last_source_ip": self.last_esp32_source_ip,
                "poll_interval_ms": self.poll_interval_ms,
                "auto_reconnect": self.auto_reconnect,
                "last_packet_at": self.last_wifi_packet_at.isoformat() if self.last_wifi_packet_at else None,
                "seconds_since_last_packet": round(wifi_age, 1) if wifi_age is not None else None,
                "latency_ms": self.last_latency_ms,
                "last_error": self.wifi_last_error,
                "reconnect_attempts": self.reconnect_attempts,
                "server_ips": local_ips,
                "ingest_http_url": f"http://{primary_ip}:{settings.PORT}/api/telemetry",
                "ingest_ws_url": f"ws://{primary_ip}:{settings.PORT}/ws/esp32",
            },
            "ble": {
                "connected": ble_live,
                "last_packet_at": self.last_ble_packet_at.isoformat() if self.last_ble_packet_at else None,
                "seconds_since_last_packet": round(ble_age, 1) if ble_age is not None else None,
            },
            "device": {
                "connected": (wifi_live or ble_live) if self.operating_mode == "hardware" else True,
                "last_device_id": self.last_device_id if self.operating_mode == "hardware" else "DEMO_SIM_ESP32",
                "last_packet_at": self.last_packet_at.isoformat() if self.last_packet_at else None,
                "packets_received": self.packets_received,
                "packets_rejected": self.packets_rejected,
                "packets_dropped_wifi_off": self.packets_dropped_wifi_off,
                "timeout_seconds": self.connection_timeout_seconds,
            },
            "ws_clients": len(self.clients),
        }

    def get_latest_packet(self) -> Optional[dict[str, Any]]:
        if self.operating_mode == "demo":
            return self.latest_demo_packet
        # Hardware mode: strictly return live data only when Wi-Fi (or BLE) is enabled & active
        now = datetime.now(timezone.utc)
        wifi_live = bool(
            self.wifi_enabled
            and self.last_wifi_packet_at
            and (now - self.last_wifi_packet_at).total_seconds() <= self.connection_timeout_seconds
        )
        ble_live = bool(
            self.last_ble_packet_at
            and (now - self.last_ble_packet_at).total_seconds() <= self.connection_timeout_seconds
        )
        if not (wifi_live or ble_live):
            return None
        return self.latest_hardware_packet

    def get_buffer(self) -> list[dict[str, Any]]:
        if self.operating_mode == "demo":
            return list(self.demo_buffer)
        if not self.wifi_enabled and not (
            self.last_ble_packet_at
            and (datetime.now(timezone.utc) - self.last_ble_packet_at).total_seconds() <= self.connection_timeout_seconds
        ):
            return []
        return list(self.hardware_buffer)

    async def register_client(self, ws: WebSocket) -> None:
        await ws.accept()
        self.clients.add(ws)
        await ws.send_json(
            {
                "type": "snapshot",
                "status": self.get_status(),
                "latest": self.get_latest_packet(),
                "history": self.get_buffer()[-90:],
                "raw_log": list(self.recent_raw_log)[-10:],
            }
        )

    def unregister_client(self, ws: WebSocket) -> None:
        self.clients.discard(ws)

    async def broadcast(self, message: dict[str, Any]) -> None:
        if not self.clients:
            return
        dead: list[WebSocket] = []
        payload = json.dumps(message, default=str)
        for ws in list(self.clients):
            try:
                await ws.send_text(payload)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.clients.discard(ws)

    async def ingest_hardware_packet(
        self,
        raw_data: dict[str, Any],
        transport: str = "wifi",
        source_ip: Optional[str] = None,
        latency_ms: Optional[float] = None,
    ) -> dict[str, Any]:
        """Validate, normalize, persist, alert-check, and broadcast a real ESP32 packet."""
        if transport == "wifi" and not self.wifi_enabled:
            self.packets_dropped_wifi_off += 1
            return {
                "accepted": False,
                "reason": "wifi_disabled",
                "message": "Wi-Fi connectivity is disabled in CHEST-TRACK PRO. Enable Wi-Fi to receive ESP32 data.",
            }

        try:
            packet = TelemetryPacketIn.model_validate(raw_data)
        except ValidationError as exc:
            self.packets_rejected += 1
            return {"accepted": False, "reason": "validation_error", "errors": exc.errors()}

        now = datetime.now(timezone.utc)
        mov = compute_movement_intensity(
            packet.accel_x, packet.accel_y, packet.accel_z,
            packet.gyro_x, packet.gyro_y, packet.gyro_z,
        )

        # Respect disabled sensors from DeviceConfig
        db = SessionLocal()
        try:
            cfg = db.query(DeviceConfig).first()
            enabled_map = cfg.sensors_enabled if cfg and cfg.sensors_enabled else {}

            def _keep(sensor_key: str, val: Any) -> Any:
                return val if enabled_map.get(sensor_key, True) else None

            normalized: dict[str, Any] = {
                "device_id": packet.device_id,
                "timestamp": packet.timestamp or now.isoformat(),
                "recorded_at": now.isoformat(),
                "heart_rate": _keep("pulse_sensor", packet.heart_rate) if _keep("pulse_sensor", packet.heart_rate) is not None else _keep("max30102", packet.heart_rate),
                "spo2": _keep("max30102", packet.spo2),
                "ecg": _keep("ad8232_ecg", packet.ecg),
                "hrv_rmssd": _keep("ad8232_ecg", packet.hrv_rmssd),
                "breathing_rate": _keep("ld2410b_radar", packet.breathing_rate),
                "presence_detected": _keep("ld2410b_radar", packet.presence_detected),
                "temperature": _keep("bmp280", packet.temperature),
                "pressure": _keep("bmp280", packet.pressure),
                "accel_x": _keep("mpu6500_imu", packet.accel_x),
                "accel_y": _keep("mpu6500_imu", packet.accel_y),
                "accel_z": _keep("mpu6500_imu", packet.accel_z),
                "gyro_x": _keep("mpu6500_imu", packet.gyro_x),
                "gyro_y": _keep("mpu6500_imu", packet.gyro_y),
                "gyro_z": _keep("mpu6500_imu", packet.gyro_z),
                "movement_intensity": _keep("mpu6500_imu", mov),
                "battery_percentage": packet.battery_percentage,
                "signal_quality": packet.signal_quality or "unknown",
                "transport": transport,
                "source_mode": "hardware",
                "simulated": False,
                "source_ip": source_ip,
            }

            # Determine if there is an active (non-paused) session to attach sample to
            session_id_to_save: Optional[int] = None
            if self.active_session_id:
                sess = db.query(WorkoutSession).filter(WorkoutSession.id == self.active_session_id).first()
                if sess and sess.status == "active":
                    session_id_to_save = sess.id

            # Persist sample if active session OR every 4th idle sample (prevents DB bloat)
            self._db_persist_counter += 1
            if session_id_to_save is not None or self._db_persist_counter % 4 == 0:
                sample_row = TelemetrySample(
                    session_id=session_id_to_save,
                    athlete_id=self.active_athlete_id,
                    device_id=packet.device_id,
                    source_mode="hardware",
                    transport=transport,
                    recorded_at=now,
                    packet_timestamp=packet.timestamp,
                    heart_rate=normalized["heart_rate"],
                    spo2=normalized["spo2"],
                    ecg=normalized["ecg"],
                    hrv_rmssd=normalized["hrv_rmssd"],
                    breathing_rate=normalized["breathing_rate"],
                    temperature=normalized["temperature"],
                    pressure=normalized["pressure"],
                    accel_x=normalized["accel_x"],
                    accel_y=normalized["accel_y"],
                    accel_z=normalized["accel_z"],
                    gyro_x=normalized["gyro_x"],
                    gyro_y=normalized["gyro_y"],
                    gyro_z=normalized["gyro_z"],
                    movement_intensity=normalized["movement_intensity"],
                    battery_percentage=normalized["battery_percentage"],
                    signal_quality=normalized["signal_quality"],
                    presence_detected=normalized["presence_detected"],
                    raw_payload=raw_data,
                )
                db.add(sample_row)
                db.commit()

            # Evaluate alerts
            thresholds = db.query(AlertThresholdConfig).first()
            fired_alerts = []
            if thresholds:
                fired_alerts = alert_evaluator.evaluate_sample(
                    db=db,
                    sample=normalized,
                    thresholds=thresholds,
                    source_mode="hardware",
                    athlete_id=self.active_athlete_id,
                    session_id=session_id_to_save,
                )
        finally:
            db.close()

        # Update live state
        self.packets_received += 1
        self.last_packet_at = now
        self.last_device_id = packet.device_id
        if latency_ms is not None:
            self.last_latency_ms = round(latency_ms, 1)
        if transport == "wifi":
            self.last_wifi_packet_at = now
            self.wifi_status = "connected"
            self.wifi_last_error = None
            self.reconnect_attempts = 0
            if source_ip:
                self.last_esp32_source_ip = source_ip
        elif transport == "ble":
            self.last_ble_packet_at = now

        self._disconnect_alert_sent = False
        self.latest_hardware_packet = normalized
        self.hardware_buffer.append(normalized)
        self.recent_raw_log.append(
            {
                "received_at": now.isoformat(),
                "transport": transport,
                "source_ip": source_ip,
                "device_id": packet.device_id,
                "payload": raw_data,
            }
        )

        if self.operating_mode == "hardware":
            await self.broadcast(
                {
                    "type": "telemetry",
                    "data": normalized,
                    "status": self.get_status(),
                    "alerts": fired_alerts,
                    "raw_entry": self.recent_raw_log[-1],
                }
            )
        else:
            # Still notify status so Wi-Fi indicator reflects real hardware presence
            await self.broadcast({"type": "status", "status": self.get_status()})

        return {"accepted": True, "transport": transport, "alerts_triggered": len(fired_alerts)}

    async def _http_pull_loop(self) -> None:
        """Continuously polls an ESP32 Wi-Fi HTTP JSON endpoint using its configured IP."""
        self.wifi_status = "connecting"
        self.wifi_last_error = None
        await self.broadcast({"type": "status", "status": self.get_status()})

        while self.wifi_enabled and self.wifi_protocol == "http_pull" and self.esp32_ip:
            path = self.esp32_data_path if self.esp32_data_path.startswith("/") else f"/{self.esp32_data_path}"
            url = f"http://{self.esp32_ip}:{self.esp32_port}{path}"
            t0 = asyncio.get_running_loop().time()
            try:
                async with httpx.AsyncClient(timeout=3.5) as client:
                    resp = await client.get(url)
                latency = (asyncio.get_running_loop().time() - t0) * 1000.0
                if resp.status_code == 200:
                    data = resp.json()
                    if isinstance(data, dict):
                        await self.ingest_hardware_packet(
                            data, transport="wifi", source_ip=self.esp32_ip, latency_ms=latency
                        )
                    else:
                        self.wifi_last_error = f"Expected JSON object from {url}"
                else:
                    self.wifi_last_error = f"ESP32 returned HTTP {resp.status_code} from {url}"
                    self.wifi_status = "error"
                    await self.broadcast({"type": "status", "status": self.get_status()})
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                self.reconnect_attempts += 1
                self.wifi_last_error = f"Cannot reach {url}: {exc.__class__.__name__}"
                self.wifi_status = "disconnected"
                await self.broadcast({"type": "status", "status": self.get_status()})
                if not self.auto_reconnect:
                    break
                await asyncio.sleep(2.5)
                continue

            await asyncio.sleep(max(0.25, self.poll_interval_ms / 1000.0))

    async def _ws_client_loop(self) -> None:
        """Maintains a WebSocket client connection to an ESP32 Wi-Fi WebSocket server."""
        while self.wifi_enabled and self.wifi_protocol == "ws_client":
            ws_url = self.esp32_ws_url.strip() if self.esp32_ws_url else f"ws://{self.esp32_ip}:{self.esp32_port}/ws"
            if not ws_url or ws_url == "ws://:80/ws":
                self.wifi_status = "disconnected"
                break
            self.wifi_status = "connecting"
            await self.broadcast({"type": "status", "status": self.get_status()})
            try:
                async with websockets.connect(ws_url, open_timeout=4.0, ping_interval=10) as esp_ws:
                    self.wifi_status = "connected"
                    self.wifi_last_error = None
                    self.reconnect_attempts = 0
                    await self.broadcast({"type": "status", "status": self.get_status()})
                    async for message in esp_ws:
                        if not self.wifi_enabled:
                            break
                        try:
                            data = json.loads(message)
                            if isinstance(data, dict):
                                await self.ingest_hardware_packet(
                                    data, transport="wifi", source_ip=self.esp32_ip or ws_url
                                )
                        except json.JSONDecodeError:
                            self.packets_rejected += 1
            except asyncio.CancelledError:
                raise
            except Exception as exc:
                self.reconnect_attempts += 1
                self.wifi_last_error = f"WebSocket error ({ws_url}): {exc.__class__.__name__}"
                self.wifi_status = "disconnected"
                await self.broadcast({"type": "status", "status": self.get_status()})
                if not self.auto_reconnect:
                    break
                await asyncio.sleep(2.5)

    async def _watchdog_loop(self) -> None:
        """Inserts null gap markers in Hardware Mode when ESP32 disconnects and emits alerts."""
        while True:
            await asyncio.sleep(2.0)
            try:
                if self.operating_mode != "hardware":
                    continue
                now = datetime.now(timezone.utc)
                wifi_age = (now - self.last_wifi_packet_at).total_seconds() if self.last_wifi_packet_at else None
                ble_age = (now - self.last_ble_packet_at).total_seconds() if self.last_ble_packet_at else None
                wifi_live = bool(self.wifi_enabled and wifi_age is not None and wifi_age <= self.connection_timeout_seconds)
                ble_live = bool(ble_age is not None and ble_age <= self.connection_timeout_seconds)

                if self.last_packet_at is not None and not wifi_live and not ble_live:
                    if self.wifi_enabled and self.wifi_status == "connected":
                        self.wifi_status = "disconnected"
                    # Append explicit null gap point so live charts break rather than interpolating
                    gap_point = {
                        "device_id": self.last_device_id,
                        "timestamp": now.isoformat(),
                        "recorded_at": now.isoformat(),
                        "heart_rate": None,
                        "spo2": None,
                        "ecg": None,
                        "hrv_rmssd": None,
                        "breathing_rate": None,
                        "temperature": None,
                        "pressure": None,
                        "movement_intensity": None,
                        "battery_percentage": None,
                        "signal_quality": "disconnected",
                        "transport": "none",
                        "source_mode": "hardware",
                        "simulated": False,
                        "gap": True,
                    }
                    self.hardware_buffer.append(gap_point)

                    fired = []
                    if not self._disconnect_alert_sent:
                        self._disconnect_alert_sent = True
                        db = SessionLocal()
                        try:
                            thresholds = db.query(AlertThresholdConfig).first()
                            if thresholds:
                                ev = alert_evaluator.emit_disconnect_alert(
                                    db, thresholds,
                                    "No ESP32 packets received within the configured timeout window. Check Wi-Fi/IP or BLE connection.",
                                    self.active_athlete_id, self.active_session_id,
                                )
                                if ev:
                                    fired.append(ev)
                        finally:
                            db.close()

                    await self.broadcast(
                        {
                            "type": "gap",
                            "data": gap_point,
                            "status": self.get_status(),
                            "alerts": fired,
                        }
                    )
            except asyncio.CancelledError:
                raise
            except Exception:
                pass

    async def _demo_loop(self) -> None:
        """Emits clearly labeled simulated readings ONLY while operating_mode == 'demo'."""
        tick = 0
        while True:
            await asyncio.sleep(0.5)
            if self.operating_mode != "demo":
                continue
            tick += 1
            pkt = demo_simulator.next_packet()
            mov = compute_movement_intensity(
                pkt["accel_x"], pkt["accel_y"], pkt["accel_z"],
                pkt["gyro_x"], pkt["gyro_y"], pkt["gyro_z"],
            )
            pkt["movement_intensity"] = mov
            pkt["recorded_at"] = pkt["timestamp"]
            pkt["source_mode"] = "demo"

            fired_alerts = []
            # Save demo samples when an active demo workout session is running (or every 4th tick)
            if self.active_session_id and tick % 2 == 0:
                db = SessionLocal()
                try:
                    sess = db.query(WorkoutSession).filter(WorkoutSession.id == self.active_session_id).first()
                    if sess and sess.status == "active" and sess.source_mode == "demo":
                        db.add(
                            TelemetrySample(
                                session_id=sess.id,
                                athlete_id=sess.athlete_id,
                                device_id=pkt["device_id"],
                                source_mode="demo",
                                transport="demo",
                                recorded_at=datetime.now(timezone.utc),
                                packet_timestamp=pkt["timestamp"],
                                heart_rate=pkt["heart_rate"],
                                spo2=pkt["spo2"],
                                ecg=pkt["ecg"],
                                hrv_rmssd=pkt["hrv_rmssd"],
                                breathing_rate=pkt["breathing_rate"],
                                temperature=pkt["temperature"],
                                pressure=pkt["pressure"],
                                accel_x=pkt["accel_x"],
                                accel_y=pkt["accel_y"],
                                accel_z=pkt["accel_z"],
                                gyro_x=pkt["gyro_x"],
                                gyro_y=pkt["gyro_y"],
                                gyro_z=pkt["gyro_z"],
                                movement_intensity=mov,
                                battery_percentage=pkt["battery_percentage"],
                                signal_quality=pkt["signal_quality"],
                                presence_detected=True,
                            )
                        )
                        db.commit()
                    thresholds = db.query(AlertThresholdConfig).first()
                    if thresholds and tick % 6 == 0:
                        fired_alerts = alert_evaluator.evaluate_sample(
                            db, pkt, thresholds, "demo", self.active_athlete_id, self.active_session_id
                        )
                finally:
                    db.close()

            self.latest_demo_packet = pkt
            self.demo_buffer.append(pkt)
            await self.broadcast(
                {
                    "type": "telemetry",
                    "data": pkt,
                    "status": self.get_status(),
                    "alerts": fired_alerts,
                }
            )


runtime = RuntimeManager()
