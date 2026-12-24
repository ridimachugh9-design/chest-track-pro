from contextlib import asynccontextmanager
from datetime import datetime, timedelta, timezone
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.config import settings
from app.database import Base, SessionLocal, engine
from app.models import (
    AlertThresholdConfig,
    Athlete,
    DeviceConfig,
    PerformanceWeightConfig,
    WorkoutSession,
)
from app.routers import alerts, analytics, athletes, sessions, settings as settings_router, telemetry, wifi_device
from app.services.runtime import runtime


def seed_initial_data() -> None:
    db = SessionLocal()
    try:
        if not db.query(DeviceConfig).first():
            db.add(DeviceConfig(operating_mode=settings.DEFAULT_MODE))
        if not db.query(AlertThresholdConfig).first():
            db.add(AlertThresholdConfig())
        if not db.query(PerformanceWeightConfig).first():
            db.add(PerformanceWeightConfig())
        if not db.query(Athlete).first():
            primary = Athlete(
                name="Aarav Sharma",
                age=22,
                sport="Distance Running",
                gender="Male",
                height_cm=178.0,
                weight_kg=69.0,
                experience_level="intermediate",
                notes="Primary athlete profile. Sample baseline values are tagged as demo-seeded until recalibrated from hardware sessions.",
                baseline_resting_hr=68.0,
                baseline_hrv_rmssd=54.0,
                baseline_breathing_rate=14.5,
                baseline_spo2=98.2,
                baseline_movement_intensity=44.0,
                baseline_sessions_count=3,
                baseline_updated_at=datetime.now(timezone.utc) - timedelta(days=1),
            )
            secondary = Athlete(
                name="Maya Patel",
                age=21,
                sport="Cycling / Endurance",
                gender="Female",
                height_cm=166.0,
                weight_kg=58.0,
                experience_level="advanced",
                notes="Secondary athlete profile for multi-athlete comparison.",
                baseline_resting_hr=66.0,
                baseline_hrv_rmssd=61.0,
                baseline_breathing_rate=13.8,
                baseline_spo2=98.5,
                baseline_movement_intensity=48.0,
                baseline_sessions_count=2,
                baseline_updated_at=datetime.now(timezone.utc) - timedelta(days=2),
            )
            db.add_all([primary, secondary])
            db.flush()

            # Seed clearly labeled DEMO historical sessions so analytics/recovery/reports work immediately on first demo launch
            now = datetime.now(timezone.utc)
            demo_sessions = [
                WorkoutSession(
                    athlete_id=primary.id,
                    title="DEMO — Aerobic Base Run",
                    source_mode="demo",
                    status="completed",
                    device_id="DEMO_SIM_ESP32",
                    started_at=now - timedelta(days=5, hours=2),
                    ended_at=now - timedelta(days=5, hours=1, minutes=20),
                    duration_seconds=2400,
                    sample_count=120,
                    avg_heart_rate=118.4,
                    max_heart_rate=142.0,
                    min_heart_rate=68.0,
                    resting_heart_rate_est=69.0,
                    avg_spo2=98.0,
                    min_spo2=96.5,
                    avg_breathing_rate=19.2,
                    avg_hrv_rmssd=52.4,
                    avg_movement_intensity=52.0,
                    max_movement_intensity=74.0,
                    avg_temperature=27.6,
                    avg_pressure=1012.8,
                    performance_score=78.4,
                    fatigue_index=32.0,
                    fatigue_label="Moderate Strain Trend",
                    recovery_index=75.0,
                    data_quality_summary="good",
                    good_quality_ratio=94.0,
                    notes="Seeded simulated session for platform demonstration.",
                ),
                WorkoutSession(
                    athlete_id=primary.id,
                    title="DEMO — Threshold Intervals",
                    source_mode="demo",
                    status="completed",
                    device_id="DEMO_SIM_ESP32",
                    started_at=now - timedelta(days=3, hours=1),
                    ended_at=now - timedelta(days=3, minutes=25),
                    duration_seconds=2100,
                    sample_count=105,
                    avg_heart_rate=134.8,
                    max_heart_rate=153.0,
                    min_heart_rate=74.0,
                    resting_heart_rate_est=72.0,
                    avg_spo2=97.1,
                    min_spo2=95.6,
                    avg_breathing_rate=23.8,
                    avg_hrv_rmssd=41.5,
                    avg_movement_intensity=66.5,
                    max_movement_intensity=88.0,
                    avg_temperature=28.5,
                    avg_pressure=1011.9,
                    performance_score=84.1,
                    fatigue_index=54.5,
                    fatigue_label="Moderate Strain Trend",
                    recovery_index=66.2,
                    data_quality_summary="good",
                    good_quality_ratio=91.5,
                    notes="Seeded high-intensity simulated session.",
                ),
                WorkoutSession(
                    athlete_id=primary.id,
                    title="DEMO — Recovery Jog",
                    source_mode="demo",
                    status="completed",
                    device_id="DEMO_SIM_ESP32",
                    started_at=now - timedelta(days=1, hours=3),
                    ended_at=now - timedelta(days=1, hours=2, minutes=30),
                    duration_seconds=1800,
                    sample_count=90,
                    avg_heart_rate=104.2,
                    max_heart_rate=128.0,
                    min_heart_rate=66.0,
                    resting_heart_rate_est=67.0,
                    avg_spo2=98.6,
                    min_spo2=97.4,
                    avg_breathing_rate=16.5,
                    avg_hrv_rmssd=58.8,
                    avg_movement_intensity=38.2,
                    max_movement_intensity=54.0,
                    avg_temperature=26.9,
                    avg_pressure=1013.4,
                    performance_score=76.2,
                    fatigue_index=20.4,
                    fatigue_label="Low Strain Trend",
                    recovery_index=84.6,
                    data_quality_summary="good",
                    good_quality_ratio=96.8,
                    notes="Seeded recovery simulated session.",
                ),
            ]
            db.add_all(demo_sessions)
        db.commit()
    finally:
        db.close()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    Base.metadata.create_all(bind=engine)
    seed_initial_data()
    await runtime.start()
    yield
    await runtime.stop()


app = FastAPI(
    title=settings.APP_NAME,
    version=settings.APP_VERSION,
    description="Smart Multi-Sensor Athlete Performance & Fatigue Monitoring Platform API",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Allows local LAN / mobile browser / ESP32 testing cleanly
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(telemetry.router)
app.include_router(wifi_device.router)
app.include_router(athletes.router)
app.include_router(sessions.router)
app.include_router(analytics.router)
app.include_router(alerts.router)
app.include_router(settings_router.router)


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "app": settings.APP_NAME,
        "version": settings.APP_VERSION,
        "mode": runtime.operating_mode,
        "wifi_enabled": runtime.wifi_enabled,
        "wifi_connected": runtime.get_status()["wifi"]["connected"],
    }
