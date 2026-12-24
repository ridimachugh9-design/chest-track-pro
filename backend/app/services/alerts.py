from datetime import datetime, timezone
from typing import Any, Optional
from sqlalchemy.orm import Session
from app.models import AlertEvent, AlertThresholdConfig

PROTOTYPE_NOTE = (
    " (Prototype sensor measurement — may be inaccurate; not a medical emergency alert.)"
)


class AlertEvaluator:
    def __init__(self) -> None:
        self._last_fired: dict[str, datetime] = {}

    def _can_fire(self, key: str, cooldown_seconds: int) -> bool:
        now = datetime.now(timezone.utc)
        last = self._last_fired.get(key)
        if last is None or (now - last).total_seconds() >= cooldown_seconds:
            self._last_fired[key] = now
            return True
        return False

    def _create_alert(
        self,
        db: Session,
        category: str,
        severity: str,
        title: str,
        message: str,
        source_mode: str,
        athlete_id: Optional[int] = None,
        session_id: Optional[int] = None,
        metric_name: Optional[str] = None,
        metric_value: Optional[float] = None,
        threshold_value: Optional[float] = None,
    ) -> dict[str, Any]:
        ev = AlertEvent(
            athlete_id=athlete_id,
            session_id=session_id,
            category=category,
            severity=severity,
            title=title,
            message=message + PROTOTYPE_NOTE,
            metric_name=metric_name,
            metric_value=metric_value,
            threshold_value=threshold_value,
            source_mode=source_mode,
        )
        db.add(ev)
        db.commit()
        db.refresh(ev)
        return {
            "id": ev.id,
            "athlete_id": ev.athlete_id,
            "session_id": ev.session_id,
            "category": ev.category,
            "severity": ev.severity,
            "title": ev.title,
            "message": ev.message,
            "metric_name": ev.metric_name,
            "metric_value": ev.metric_value,
            "threshold_value": ev.threshold_value,
            "source_mode": ev.source_mode,
            "acknowledged": ev.acknowledged,
            "created_at": ev.created_at.isoformat(),
        }

    def evaluate_sample(
        self,
        db: Session,
        sample: dict[str, Any],
        thresholds: AlertThresholdConfig,
        source_mode: str,
        athlete_id: Optional[int] = None,
        session_id: Optional[int] = None,
    ) -> list[dict[str, Any]]:
        fired: list[dict[str, Any]] = []
        cd = max(5, thresholds.cooldown_seconds)

        hr = sample.get("heart_rate")
        if hr is not None:
            if hr > thresholds.max_heart_rate and self._can_fire(f"{source_mode}:hr_high", cd):
                fired.append(
                    self._create_alert(
                        db, "heart_rate_high", "high",
                        "Heart Rate Above Threshold",
                        f"Measured heart rate {hr:.0f} BPM exceeded configured threshold of {thresholds.max_heart_rate:.0f} BPM.",
                        source_mode, athlete_id, session_id, "heart_rate", hr, thresholds.max_heart_rate,
                    )
                )
            elif hr < thresholds.min_heart_rate and self._can_fire(f"{source_mode}:hr_low", cd):
                fired.append(
                    self._create_alert(
                        db, "heart_rate_low", "warning",
                        "Heart Rate Below Threshold",
                        f"Measured heart rate {hr:.0f} BPM is below configured threshold of {thresholds.min_heart_rate:.0f} BPM.",
                        source_mode, athlete_id, session_id, "heart_rate", hr, thresholds.min_heart_rate,
                    )
                )

        spo2 = sample.get("spo2")
        if spo2 is not None and spo2 < thresholds.min_spo2 and self._can_fire(f"{source_mode}:spo2_low", cd):
            fired.append(
                self._create_alert(
                    db, "spo2_low", "high",
                    "SpO2 Below Threshold",
                    f"Estimated SpO2 {spo2:.1f}% dropped below configured threshold of {thresholds.min_spo2:.1f}%.",
                    source_mode, athlete_id, session_id, "spo2", spo2, thresholds.min_spo2,
                )
            )

        br = sample.get("breathing_rate")
        if br is not None:
            if br > thresholds.max_breathing_rate and self._can_fire(f"{source_mode}:br_high", cd):
                fired.append(
                    self._create_alert(
                        db, "breathing_unusual", "warning",
                        "Elevated Breathing Trend",
                        f"Estimated breathing rate {br:.1f} br/min exceeded configured threshold of {thresholds.max_breathing_rate:.1f} br/min.",
                        source_mode, athlete_id, session_id, "breathing_rate", br, thresholds.max_breathing_rate,
                    )
                )
            elif br < thresholds.min_breathing_rate and self._can_fire(f"{source_mode}:br_low", cd):
                fired.append(
                    self._create_alert(
                        db, "breathing_unusual", "warning",
                        "Low Breathing Rate Reading",
                        f"Estimated breathing rate {br:.1f} br/min is below configured threshold of {thresholds.min_breathing_rate:.1f} br/min.",
                        source_mode, athlete_id, session_id, "breathing_rate", br, thresholds.min_breathing_rate,
                    )
                )

        batt = sample.get("battery_percentage")
        if batt is not None and batt < thresholds.low_battery_pct and self._can_fire(f"{source_mode}:battery_low", cd * 3):
            fired.append(
                self._create_alert(
                    db, "low_battery", "warning",
                    "ESP32 Low Battery",
                    f"Device battery level reported at {batt:.0f}% (threshold: {thresholds.low_battery_pct:.0f}%).",
                    source_mode, athlete_id, session_id, "battery_percentage", batt, thresholds.low_battery_pct,
                )
            )

        sig = sample.get("signal_quality")
        if (
            thresholds.alert_on_poor_signal
            and sig
            and sig.lower() in {"poor", "bad", "noisy", "invalid"}
            and self._can_fire(f"{source_mode}:poor_signal", cd)
        ):
            fired.append(
                self._create_alert(
                    db, "poor_signal", "info",
                    "Poor Sensor Signal Quality",
                    f"Incoming packet reported signal quality '{sig}'. Check sensor contact and placement.",
                    source_mode, athlete_id, session_id, "signal_quality",
                )
            )

        return fired

    def emit_disconnect_alert(
        self,
        db: Session,
        thresholds: AlertThresholdConfig,
        reason: str,
        athlete_id: Optional[int] = None,
        session_id: Optional[int] = None,
    ) -> Optional[dict[str, Any]]:
        if not thresholds.alert_on_disconnect:
            return None
        if not self._can_fire("hardware:disconnect", max(10, thresholds.cooldown_seconds)):
            return None
        return self._create_alert(
            db, "device_disconnected", "high",
            "ESP32 Disconnected",
            reason,
            "hardware", athlete_id, session_id,
        )


alert_evaluator = AlertEvaluator()
