#pragma once

// =============================================================================
// CHEST-TRACK PRO — ESP32 Firmware Configuration Example
// Copy this file to config.h and fill in YOUR Wi-Fi, server IP, UUIDs, and
// exact verified GPIO pin numbers for your ESP32 board & sensor breakouts.
// =============================================================================

#define DEVICE_ID "CHESTTRACK_001"

// --- Transport Selection ---
// Enable one or both transports:
#define ENABLE_WIFI_HTTP_PUSH   1   // ESP32 POSTs JSON to PC backend /api/telemetry
#define ENABLE_WIFI_HTTP_SERVER 1   // ESP32 also serves GET /data on port 80 for IP Pull mode
#define ENABLE_BLE_GATT         1   // ESP32 advertises BLE GATT JSON notifications

// --- Wi-Fi Credentials (2.4 GHz network shared with the PC/mobile) ---
#define WIFI_SSID     "YOUR_WIFI_SSID"
#define WIFI_PASSWORD "YOUR_WIFI_PASSWORD"

// PC backend HTTP ingest endpoint (check Wi-Fi & ESP32 Link page for exact PC IP)
#define SERVER_TELEMETRY_URL "http://192.168.1.100:8000/api/telemetry"
#define SEND_INTERVAL_MS     1000

// --- BLE GATT UUIDs (must match Device Settings in web app) ---
#define BLE_SERVICE_UUID        "4fafc201-1fb5-459e-8fcc-c5c9c331914b"
#define BLE_CHARACTERISTIC_UUID "beb5483e-36e1-4688-b7f5-ea07361b26a8"

// --- Sensor Enable Flags (set to 1 only once sensor wiring is verified) ---
#define USE_PULSE_SENSOR 0
#define USE_MAX30102     0
#define USE_BMP280       0
#define USE_LD2410B      0
#define USE_MPU6500      0
#define USE_AD8232       0
#define USE_BATTERY_ADC  0

// --- GPIO Pinout Placeholders ---
// IMPORTANT: Do NOT flash with -1. Enter the exact pins for YOUR ESP32 board
// variant (e.g., DevKit V1 / S3 / C3) and sensor breakout boards.
#define PIN_I2C_SDA        -1
#define PIN_I2C_SCL        -1
#define PIN_PULSE_ANALOG   -1
#define PIN_AD8232_OUTPUT  -1
#define PIN_AD8232_LO_PLUS -1
#define PIN_AD8232_LO_MIN  -1
#define PIN_LD2410B_RX     -1
#define PIN_LD2410B_TX     -1
#define PIN_BATTERY_ADC    -1
