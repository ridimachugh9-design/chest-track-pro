import math
import random
from datetime import datetime, timezone
from typing import Any


class DemoSimulator:
    """
    Generates clearly labeled SIMULATED sensor packets ONLY when operating_mode == 'demo'.
    Never invoked in Hardware Mode.
    """

    def __init__(self) -> None:
        self._tick = 0
        self._phase = 0.0
        self._battery = 88.0

    def next_packet(self) -> dict[str, Any]:
        self._tick += 1
        t = self._tick * 0.25
        self._phase += 0.35

        # Simulate a realistic training interval wave (warm-up -> tempo -> recovery)
        effort = 0.5 + 0.45 * math.sin(t / 14.0)  # ~0.05 to 0.95
        # Strictly clamp heart rate within 65-155 BPM
        heart_rate = round(min(155.0, max(65.0, 68.0 + effort * 84.0 + random.uniform(-1.5, 1.5))), 1)
        spo2 = round(min(99.5, max(95.2, 98.9 - effort * 2.4 + random.uniform(-0.2, 0.2))), 1)
        breathing_rate = round(min(26.5, max(12.0, 12.5 + effort * 12.5 + random.uniform(-0.4, 0.4))), 1)
        hrv_rmssd = round(min(78.0, max(30.0, 66.0 - effort * 30.0 + random.uniform(-1.5, 1.5))), 1)

        # Realistic-looking periodic ECG-like pulse waveform (simulated)
        beat_phase = (self._phase * (heart_rate / 72.0)) % (2 * math.pi)
        ecg = (
            0.12 * math.exp(-((beat_phase - 1.2) ** 2) / 0.04)  # P
            - 0.18 * math.exp(-((beat_phase - 2.05) ** 2) / 0.008)  # Q
            + 1.12 * math.exp(-((beat_phase - 2.2) ** 2) / 0.006)  # R spike
            - 0.28 * math.exp(-((beat_phase - 2.35) ** 2) / 0.01)  # S
            + 0.26 * math.exp(-((beat_phase - 3.6) ** 2) / 0.12)  # T
            + random.uniform(-0.02, 0.02)
        )

        # Simulated IMU motion
        stride = math.sin(t * 2.4 * (0.6 + effort))
        accel_x = round(0.10 + effort * 1.9 * stride + random.uniform(-0.1, 0.1), 2)
        accel_y = round(0.15 + effort * 1.5 * math.cos(t * 2.4) + random.uniform(-0.1, 0.1), 2)
        accel_z = round(9.81 + effort * 2.4 * abs(stride) + random.uniform(-0.15, 0.15), 2)
        gyro_x = round(effort * 0.75 * math.sin(t * 2.1) + random.uniform(-0.04, 0.04), 3)
        gyro_y = round(effort * 0.55 * math.cos(t * 1.8) + random.uniform(-0.04, 0.04), 3)
        gyro_z = round(effort * 0.35 * math.sin(t * 1.4) + random.uniform(-0.04, 0.04), 3)

        self._battery = max(25.0, self._battery - 0.002)

        return {
            "device_id": "DEMO_SIM_ESP32",
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "heart_rate": heart_rate,
            "spo2": spo2,
            "ecg": round(ecg, 4),
            "hrv_rmssd": hrv_rmssd,
            "breathing_rate": breathing_rate,
            "temperature": round(26.4 + effort * 2.1 + random.uniform(-0.1, 0.1), 1),
            "pressure": round(1012.6 + 0.5 * math.sin(t / 40.0), 1),
            "accel_x": accel_x,
            "accel_y": accel_y,
            "accel_z": accel_z,
            "gyro_x": gyro_x,
            "gyro_y": gyro_y,
            "gyro_z": gyro_z,
            "battery_percentage": round(self._battery, 1),
            "signal_quality": "good" if random.random() > 0.06 else "fair",
            "presence_detected": True,
            "transport": "demo",
            "simulated": True,
        }


demo_simulator = DemoSimulator()
