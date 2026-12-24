# CHEST-TRACK PRO — ESP32 JSON Sensor Data Protocol

All transports (**Wi-Fi HTTP Push**, **Wi-Fi HTTP Pull**, **Wi-Fi WebSocket**, and **BLE GATT**) accept the same structured JSON schema.

## Example Packet

```json
{
  "device_id": "CHESTTRACK_001",
  "timestamp": "2026-11-18T10:30:00Z",
  "heart_rate": 82,
  "spo2": 98,
  "ecg": 0.42,
  "hrv_rmssd": 45,
  "breathing_rate": 16,
  "temperature": 28.5,
  "pressure": 1012.4,
  "accel_x": 0.12,
  "accel_y": 0.24,
  "accel_z": 9.72,
  "gyro_x": 0.03,
  "gyro_y": 0.02,
  "gyro_z": 0.01,
  "battery_percentage": 85,
  "signal_quality": "good"
}
```

## Field Validation & Bounds

| Field | Type | Valid Bounds | On Invalid / Missing |
|---|---|---|---|
| `device_id` | string | any | defaults to `CHESTTRACK_001` |
| `timestamp` | ISO-8601 string | optional | backend stamps UTC arrival time |
| `heart_rate` | float (BPM) | `20 – 260` | stored as `null` |
| `spo2` | float (%) | `50 – 100` | stored as `null` |
| `ecg` | float (mV) | `-10 – 10` | stored as `null` |
| `hrv_rmssd` | float (ms) | `1 – 350` | stored as `null` |
| `breathing_rate` | float (br/min) | `3 – 80` | stored as `null` |
| `temperature` | float (°C) | `-20 – 85` | stored as `null` |
| `pressure` | float (hPa) | `300 – 1200` | stored as `null` |
| `accel_x/y/z` | float (m/s²) | `-160 – 160` | stored as `null` |
| `gyro_x/y/z` | float (rad/s or deg/s) | `-2500 – 2500` | stored as `null` |
| `battery_percentage` | float (%) | `0 – 100` | stored as `null` |
| `signal_quality` | string | `good` / `fair` / `poor` / `unknown` | defaults to `unknown` |
| `presence_detected` | bool | optional | `null` |

## Supported Endpoints

- **HTTP Push (ESP32 → PC):** `POST http://<PC_WIFI_IP>:8000/api/telemetry` (`Content-Type: application/json`)
- **HTTP Pull (PC → ESP32):** `GET http://<ESP32_IP>:<PORT>/data` (returns JSON object above)
- **WebSocket Push (ESP32 → PC):** `ws://<PC_WIFI_IP>:8000/ws/esp32`
- **WebSocket Client (PC → ESP32):** `ws://<ESP32_IP>:<PORT>/ws`
- **BLE GATT:** Notify characteristic sending UTF-8 JSON terminated with `\n`.
- **Dashboard Live Stream:** `ws://<HOST>:5173/ws/telemetry` (proxied to port 8000 in dev)

## Wi-Fi Gate Behavior

When **Wi-Fi Link** is disabled in the CHEST-TRACK PRO UI:
- `POST /api/telemetry` returns HTTP `423 Locked` (`{"accepted": false, "reason": "wifi_disabled"}`).
- HTTP Pull and WebSocket Client background loops stop immediately.
- In **Hardware Mode**, live charts render gaps (`null`) and cards display `No Data` — zero synthetic readings are substituted.
