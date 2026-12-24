import math
from datetime import datetime
from typing import Any, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator


def _clamp_or_none(value: Any, low: float, high: float) -> Optional[float]:
    if value is None or isinstance(value, bool):
        return None
    try:
        num = float(value)
    except (TypeError, ValueError):
        return None
    if math.isnan(num) or math.isinf(num):
        return None
    if num < low or num > high:
        return None
    return round(num, 4)


def _float_or_none(value: Any) -> Optional[float]:
    if value is None or isinstance(value, bool):
        return None
    try:
        num = float(value)
    except (TypeError, ValueError):
        return None
    if math.isnan(num) or math.isinf(num):
        return None
    return round(num, 4)


class TelemetryPacketIn(BaseModel):
    """Flexible, crash-safe parser for ESP32 JSON packets over Wi-Fi or BLE."""

    model_config = ConfigDict(extra="allow")

    device_id: str = "CHESTTRACK_001"
    timestamp: Optional[str] = None
    heart_rate: Optional[float] = None
    spo2: Optional[float] = None
    ecg: Optional[float] = None
    hrv_rmssd: Optional[float] = None
    breathing_rate: Optional[float] = None
    temperature: Optional[float] = None
    pressure: Optional[float] = None
    accel_x: Optional[float] = None
    accel_y: Optional[float] = None
    accel_z: Optional[float] = None
    gyro_x: Optional[float] = None
    gyro_y: Optional[float] = None
    gyro_z: Optional[float] = None
    battery_percentage: Optional[float] = None
    signal_quality: Optional[str] = None
    presence_detected: Optional[bool] = None
    transport: Optional[str] = "wifi"

    @field_validator("heart_rate", mode="before")
    @classmethod
    def validate_hr(cls, v: Any) -> Optional[float]:
        return _clamp_or_none(v, 20.0, 260.0)

    @field_validator("spo2", mode="before")
    @classmethod
    def validate_spo2(cls, v: Any) -> Optional[float]:
        return _clamp_or_none(v, 50.0, 100.0)

    @field_validator("ecg", mode="before")
    @classmethod
    def validate_ecg(cls, v: Any) -> Optional[float]:
        return _clamp_or_none(v, -10.0, 10.0)

    @field_validator("hrv_rmssd", mode="before")
    @classmethod
    def validate_hrv(cls, v: Any) -> Optional[float]:
        return _clamp_or_none(v, 1.0, 350.0)

    @field_validator("breathing_rate", mode="before")
    @classmethod
    def validate_br(cls, v: Any) -> Optional[float]:
        return _clamp_or_none(v, 3.0, 80.0)

    @field_validator("temperature", mode="before")
    @classmethod
    def validate_temp(cls, v: Any) -> Optional[float]:
        return _clamp_or_none(v, -20.0, 85.0)

    @field_validator("pressure", mode="before")
    @classmethod
    def validate_pressure(cls, v: Any) -> Optional[float]:
        return _clamp_or_none(v, 300.0, 1200.0)

    @field_validator("accel_x", "accel_y", "accel_z", mode="before")
    @classmethod
    def validate_accel(cls, v: Any) -> Optional[float]:
        return _clamp_or_none(v, -160.0, 160.0)

    @field_validator("gyro_x", "gyro_y", "gyro_z", mode="before")
    @classmethod
    def validate_gyro(cls, v: Any) -> Optional[float]:
        return _clamp_or_none(v, -2500.0, 2500.0)

    @field_validator("battery_percentage", mode="before")
    @classmethod
    def validate_battery(cls, v: Any) -> Optional[float]:
        return _clamp_or_none(v, 0.0, 100.0)

    @field_validator("signal_quality", mode="before")
    @classmethod
    def validate_signal_quality(cls, v: Any) -> Optional[str]:
        if v is None:
            return None
        s = str(v).strip().lower()
        return s[:30] if s else None


class AthleteCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    age: Optional[int] = Field(None, ge=5, le=120)
    sport: Optional[str] = Field(None, max_length=80)
    gender: Optional[str] = Field(None, max_length=40)
    height_cm: Optional[float] = Field(None, ge=50, le=260)
    weight_kg: Optional[float] = Field(None, ge=15, le=300)
    experience_level: Optional[str] = Field(None, max_length=40)
    notes: Optional[str] = None
    baseline_resting_hr: Optional[float] = Field(None, ge=30, le=140)
    baseline_hrv_rmssd: Optional[float] = Field(None, ge=5, le=250)
    baseline_breathing_rate: Optional[float] = Field(None, ge=5, le=45)
    baseline_spo2: Optional[float] = Field(None, ge=80, le=100)
    baseline_movement_intensity: Optional[float] = Field(None, ge=0, le=100)


class AthleteUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=120)
    age: Optional[int] = Field(None, ge=5, le=120)
    sport: Optional[str] = Field(None, max_length=80)
    gender: Optional[str] = Field(None, max_length=40)
    height_cm: Optional[float] = Field(None, ge=50, le=260)
    weight_kg: Optional[float] = Field(None, ge=15, le=300)
    experience_level: Optional[str] = Field(None, max_length=40)
    notes: Optional[str] = None
    is_active: Optional[bool] = None
    baseline_resting_hr: Optional[float] = Field(None, ge=30, le=140)
    baseline_hrv_rmssd: Optional[float] = Field(None, ge=5, le=250)
    baseline_breathing_rate: Optional[float] = Field(None, ge=5, le=45)
    baseline_spo2: Optional[float] = Field(None, ge=80, le=100)
    baseline_movement_intensity: Optional[float] = Field(None, ge=0, le=100)


class AthleteOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    age: Optional[int]
    sport: Optional[str]
    gender: Optional[str]
    height_cm: Optional[float]
    weight_kg: Optional[float]
    experience_level: Optional[str]
    notes: Optional[str]
    is_active: bool
    created_at: datetime
    baseline_resting_hr: Optional[float]
    baseline_hrv_rmssd: Optional[float]
    baseline_breathing_rate: Optional[float]
    baseline_spo2: Optional[float]
    baseline_movement_intensity: Optional[float]
    baseline_sessions_count: int
    baseline_updated_at: Optional[datetime]


class BaselineCalibrateRequest(BaseModel):
    session_ids: list[int] = Field(default_factory=list)


class SessionStartRequest(BaseModel):
    athlete_id: int
    title: Optional[str] = "Training Session"
    notes: Optional[str] = None


class SessionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    athlete_id: int
    title: str
    source_mode: str
    status: str
    device_id: Optional[str]
    started_at: datetime
    paused_at: Optional[datetime]
    ended_at: Optional[datetime]
    total_paused_seconds: float
    duration_seconds: float
    sample_count: int
    avg_heart_rate: Optional[float]
    max_heart_rate: Optional[float]
    min_heart_rate: Optional[float]
    resting_heart_rate_est: Optional[float]
    avg_spo2: Optional[float]
    min_spo2: Optional[float]
    avg_breathing_rate: Optional[float]
    avg_hrv_rmssd: Optional[float]
    avg_movement_intensity: Optional[float]
    max_movement_intensity: Optional[float]
    avg_temperature: Optional[float]
    avg_pressure: Optional[float]
    performance_score: Optional[float]
    performance_breakdown: Optional[dict[str, Any]]
    fatigue_index: Optional[float]
    fatigue_label: Optional[str]
    recovery_index: Optional[float]
    data_quality_summary: Optional[str]
    good_quality_ratio: Optional[float]
    notes: Optional[str]


class AlertOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    athlete_id: Optional[int]
    session_id: Optional[int]
    category: str
    severity: str
    title: str
    message: str
    metric_name: Optional[str]
    metric_value: Optional[float]
    threshold_value: Optional[float]
    source_mode: str
    acknowledged: bool
    created_at: datetime


class DeviceConfigUpdate(BaseModel):
    device_name: Optional[str] = None
    operating_mode: Optional[Literal["hardware", "demo"]] = None
    wifi_enabled: Optional[bool] = None
    wifi_protocol: Optional[Literal["http_push", "http_pull", "ws_client"]] = None
    esp32_ip: Optional[str] = None
    esp32_port: Optional[int] = Field(None, ge=1, le=65535)
    esp32_data_path: Optional[str] = None
    esp32_ws_url: Optional[str] = None
    auto_reconnect: Optional[bool] = None
    poll_interval_ms: Optional[int] = Field(None, ge=200, le=30000)
    api_endpoint: Optional[str] = None
    connection_timeout_seconds: Optional[int] = Field(None, ge=3, le=120)
    ble_service_uuid: Optional[str] = None
    ble_characteristic_uuid: Optional[str] = None
    sensors_enabled: Optional[dict[str, bool]] = None
    export_include_raw: Optional[bool] = None
    export_include_disclaimer: Optional[bool] = None


class DeviceConfigOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    device_name: str
    operating_mode: str
    wifi_enabled: bool
    wifi_protocol: str
    esp32_ip: Optional[str]
    esp32_port: int
    esp32_data_path: str
    esp32_ws_url: Optional[str]
    auto_reconnect: bool
    poll_interval_ms: int
    api_endpoint: str
    connection_timeout_seconds: int
    ble_service_uuid: str
    ble_characteristic_uuid: str
    sensors_enabled: dict[str, bool]
    export_include_raw: bool
    export_include_disclaimer: bool
    updated_at: datetime


class AlertThresholdUpdate(BaseModel):
    max_heart_rate: Optional[float] = Field(None, ge=80, le=240)
    min_heart_rate: Optional[float] = Field(None, ge=25, le=120)
    min_spo2: Optional[float] = Field(None, ge=70, le=99)
    max_breathing_rate: Optional[float] = Field(None, ge=12, le=70)
    min_breathing_rate: Optional[float] = Field(None, ge=4, le=25)
    low_battery_pct: Optional[float] = Field(None, ge=5, le=60)
    max_temperature_c: Optional[float] = Field(None, ge=25, le=65)
    alert_on_disconnect: Optional[bool] = None
    alert_on_poor_signal: Optional[bool] = None
    browser_notifications_enabled: Optional[bool] = None
    cooldown_seconds: Optional[int] = Field(None, ge=5, le=300)


class AlertThresholdOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    max_heart_rate: float
    min_heart_rate: float
    min_spo2: float
    max_breathing_rate: float
    min_breathing_rate: float
    low_battery_pct: float
    max_temperature_c: float
    alert_on_disconnect: bool
    alert_on_poor_signal: bool
    browser_notifications_enabled: bool
    cooldown_seconds: int
    updated_at: datetime


class PerformanceWeightsUpdate(BaseModel):
    heart_rate_weight: float = Field(..., ge=0.0, le=1.0)
    movement_weight: float = Field(..., ge=0.0, le=1.0)
    breathing_weight: float = Field(..., ge=0.0, le=1.0)
    hrv_weight: float = Field(..., ge=0.0, le=1.0)
    duration_weight: float = Field(..., ge=0.0, le=1.0)


class PerformanceWeightsOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    heart_rate_weight: float
    movement_weight: float
    breathing_weight: float
    hrv_weight: float
    duration_weight: float
    updated_at: datetime


class WifiConnectRequest(BaseModel):
    protocol: Literal["http_push", "http_pull", "ws_client"] = "http_pull"
    esp32_ip: Optional[str] = None
    esp32_port: int = Field(80, ge=1, le=65535)
    esp32_data_path: str = "/data"
    esp32_ws_url: Optional[str] = None
    poll_interval_ms: int = Field(1000, ge=250, le=15000)
    auto_reconnect: bool = True


class WifiToggleRequest(BaseModel):
    enabled: bool


class WifiScanRequest(BaseModel):
    subnet_prefix: Optional[str] = None
    port: int = Field(80, ge=1, le=65535)
    path: str = "/data"
    start_host: int = Field(1, ge=1, le=254)
    end_host: int = Field(60, ge=1, le=254)


class ModeSwitchRequest(BaseModel):
    mode: Literal["hardware", "demo"]


class ActiveAthleteRequest(BaseModel):
    athlete_id: int
