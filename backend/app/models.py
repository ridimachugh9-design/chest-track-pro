from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import relationship
from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Athlete(Base):
    __tablename__ = "athletes"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(120), nullable=False)
    age = Column(Integer, nullable=True)
    sport = Column(String(80), nullable=True)
    gender = Column(String(40), nullable=True)
    height_cm = Column(Float, nullable=True)
    weight_kg = Column(Float, nullable=True)
    experience_level = Column(String(40), nullable=True)  # beginner, intermediate, advanced, elite
    notes = Column(Text, nullable=True)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    # Personal baseline (derived from recorded sessions or user-calibrated)
    baseline_resting_hr = Column(Float, nullable=True)
    baseline_hrv_rmssd = Column(Float, nullable=True)
    baseline_breathing_rate = Column(Float, nullable=True)
    baseline_spo2 = Column(Float, nullable=True)
    baseline_movement_intensity = Column(Float, nullable=True)
    baseline_sessions_count = Column(Integer, default=0, nullable=False)
    baseline_updated_at = Column(DateTime(timezone=True), nullable=True)

    sessions = relationship(
        "WorkoutSession", back_populates="athlete", cascade="all, delete-orphan"
    )
    alerts = relationship(
        "AlertEvent", back_populates="athlete", cascade="all, delete-orphan"
    )


class WorkoutSession(Base):
    __tablename__ = "workout_sessions"

    id = Column(Integer, primary_key=True, index=True)
    athlete_id = Column(Integer, ForeignKey("athletes.id"), nullable=False, index=True)
    title = Column(String(160), nullable=False, default="Training Session")
    source_mode = Column(String(20), nullable=False, default="hardware")  # hardware | demo
    status = Column(String(20), nullable=False, default="active")  # active | paused | completed
    device_id = Column(String(80), nullable=True)

    started_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    paused_at = Column(DateTime(timezone=True), nullable=True)
    ended_at = Column(DateTime(timezone=True), nullable=True)
    total_paused_seconds = Column(Float, default=0.0, nullable=False)
    duration_seconds = Column(Float, default=0.0, nullable=False)

    # Summary statistics (computed from valid samples only)
    sample_count = Column(Integer, default=0, nullable=False)
    avg_heart_rate = Column(Float, nullable=True)
    max_heart_rate = Column(Float, nullable=True)
    min_heart_rate = Column(Float, nullable=True)
    resting_heart_rate_est = Column(Float, nullable=True)
    avg_spo2 = Column(Float, nullable=True)
    min_spo2 = Column(Float, nullable=True)
    avg_breathing_rate = Column(Float, nullable=True)
    avg_hrv_rmssd = Column(Float, nullable=True)
    avg_movement_intensity = Column(Float, nullable=True)
    max_movement_intensity = Column(Float, nullable=True)
    avg_temperature = Column(Float, nullable=True)
    avg_pressure = Column(Float, nullable=True)

    # Experimental analytics snapshots
    performance_score = Column(Float, nullable=True)
    performance_breakdown = Column(JSON, nullable=True)
    fatigue_index = Column(Float, nullable=True)
    fatigue_label = Column(String(40), nullable=True)
    recovery_index = Column(Float, nullable=True)
    data_quality_summary = Column(String(40), nullable=True)  # good | moderate | poor | insufficient
    good_quality_ratio = Column(Float, nullable=True)
    notes = Column(Text, nullable=True)

    athlete = relationship("Athlete", back_populates="sessions")
    samples = relationship(
        "TelemetrySample", back_populates="session", cascade="all, delete-orphan"
    )


class TelemetrySample(Base):
    __tablename__ = "telemetry_samples"

    id = Column(Integer, primary_key=True, index=True)
    session_id = Column(Integer, ForeignKey("workout_sessions.id"), nullable=True, index=True)
    athlete_id = Column(Integer, ForeignKey("athletes.id"), nullable=True, index=True)
    device_id = Column(String(80), nullable=True, index=True)
    source_mode = Column(String(20), nullable=False, default="hardware")  # hardware | demo
    transport = Column(String(20), nullable=False, default="wifi")  # wifi | ble | demo

    recorded_at = Column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)
    packet_timestamp = Column(String(64), nullable=True)

    heart_rate = Column(Float, nullable=True)
    spo2 = Column(Float, nullable=True)
    ecg = Column(Float, nullable=True)
    hrv_rmssd = Column(Float, nullable=True)
    breathing_rate = Column(Float, nullable=True)
    temperature = Column(Float, nullable=True)
    pressure = Column(Float, nullable=True)
    accel_x = Column(Float, nullable=True)
    accel_y = Column(Float, nullable=True)
    accel_z = Column(Float, nullable=True)
    gyro_x = Column(Float, nullable=True)
    gyro_y = Column(Float, nullable=True)
    gyro_z = Column(Float, nullable=True)
    movement_intensity = Column(Float, nullable=True)
    battery_percentage = Column(Float, nullable=True)
    signal_quality = Column(String(30), nullable=True)
    presence_detected = Column(Boolean, nullable=True)
    raw_payload = Column(JSON, nullable=True)

    session = relationship("WorkoutSession", back_populates="samples")


class AlertEvent(Base):
    __tablename__ = "alert_events"

    id = Column(Integer, primary_key=True, index=True)
    athlete_id = Column(Integer, ForeignKey("athletes.id"), nullable=True, index=True)
    session_id = Column(Integer, ForeignKey("workout_sessions.id"), nullable=True)
    category = Column(String(50), nullable=False, index=True)
    severity = Column(String(20), nullable=False, default="warning")  # info | warning | high
    title = Column(String(160), nullable=False)
    message = Column(Text, nullable=False)
    metric_name = Column(String(50), nullable=True)
    metric_value = Column(Float, nullable=True)
    threshold_value = Column(Float, nullable=True)
    source_mode = Column(String(20), nullable=False, default="hardware")
    acknowledged = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)

    athlete = relationship("Athlete", back_populates="alerts")


class DeviceConfig(Base):
    __tablename__ = "device_config"

    id = Column(Integer, primary_key=True)
    device_name = Column(String(100), nullable=False, default="CHESTTRACK_001")
    operating_mode = Column(String(20), nullable=False, default="hardware")  # hardware | demo

    # Wi-Fi configuration (PRIMARY transport)
    wifi_enabled = Column(Boolean, default=True, nullable=False)
    wifi_protocol = Column(String(20), default="http_push", nullable=False)  # http_push | http_pull | ws_client
    esp32_ip = Column(String(80), nullable=True, default="")
    esp32_port = Column(Integer, default=80, nullable=False)
    esp32_data_path = Column(String(120), default="/data", nullable=False)
    esp32_ws_url = Column(String(200), nullable=True, default="")
    auto_reconnect = Column(Boolean, default=True, nullable=False)
    poll_interval_ms = Column(Integer, default=1000, nullable=False)
    api_endpoint = Column(String(200), default="/api/telemetry", nullable=False)
    connection_timeout_seconds = Column(Integer, default=8, nullable=False)

    # BLE configuration
    ble_service_uuid = Column(String(64), default="4fafc201-1fb5-459e-8fcc-c5c9c331914b", nullable=False)
    ble_characteristic_uuid = Column(String(64), default="beb5483e-36e1-4688-b7f5-ea07361b26a8", nullable=False)

    # Sensor enable flags
    sensors_enabled = Column(
        JSON,
        nullable=False,
        default=lambda: {
            "pulse_sensor": True,
            "max30102": True,
            "bmp280": True,
            "ld2410b_radar": True,
            "mpu6500_imu": True,
            "ad8232_ecg": True,
        },
    )

    # Export settings
    export_include_raw = Column(Boolean, default=False, nullable=False)
    export_include_disclaimer = Column(Boolean, default=True, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class AlertThresholdConfig(Base):
    __tablename__ = "alert_thresholds"

    id = Column(Integer, primary_key=True)
    max_heart_rate = Column(Float, default=155.0, nullable=False)
    min_heart_rate = Column(Float, default=65.0, nullable=False)
    min_spo2 = Column(Float, default=94.0, nullable=False)
    max_breathing_rate = Column(Float, default=28.0, nullable=False)
    min_breathing_rate = Column(Float, default=10.0, nullable=False)
    low_battery_pct = Column(Float, default=20.0, nullable=False)
    max_temperature_c = Column(Float, default=40.0, nullable=False)
    alert_on_disconnect = Column(Boolean, default=True, nullable=False)
    alert_on_poor_signal = Column(Boolean, default=True, nullable=False)
    browser_notifications_enabled = Column(Boolean, default=False, nullable=False)
    cooldown_seconds = Column(Integer, default=30, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class PerformanceWeightConfig(Base):
    __tablename__ = "performance_weights"

    id = Column(Integer, primary_key=True)
    heart_rate_weight = Column(Float, default=0.30, nullable=False)
    movement_weight = Column(Float, default=0.25, nullable=False)
    breathing_weight = Column(Float, default=0.20, nullable=False)
    hrv_weight = Column(Float, default=0.15, nullable=False)
    duration_weight = Column(Float, default=0.10, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)
