/*
 * CHEST-TRACK PRO — ESP32 Multi-Sensor Firmware Template (Arduino IDE)
 *
 * Supports:
 *  - Wi-Fi HTTP Push  -> POST JSON to http://<PC_IP>:8000/api/telemetry
 *  - Wi-Fi HTTP Pull  -> Serves GET http://<ESP32_IP>/data & /status
 *  - BLE GATT Notify  -> Sends newline-delimited JSON notifications
 *
 * IMPORTANT:
 *  Sensor pinouts are intentionally NOT hardcoded in config.example.h.
 *  Copy config.example.h -> config.h and configure your exact ESP32 board
 *  variant and breakout pins before enabling sensor drivers.
 *
 * Required Arduino Libraries:
 *  - ArduinoJson (v7+)
 *  - Built-in ESP32 WiFi, HTTPClient, WebServer, BLEDevice
 *  - Add your specific breakout libraries (MAX30105, Adafruit_BMP280, MPU6500, LD2410)
 */

#include <Arduino.h>
#include <ArduinoJson.h>
#include <WiFi.h>
#include <HTTPClient.h>
#include <WebServer.h>
#include <time.h>

#if __has_include("config.h")
  #include "config.h"
#else
  #include "config.example.h"
#endif

#if ENABLE_BLE_GATT
  #include <BLEDevice.h>
  #include <BLEServer.h>
  #include <BLEUtils.h>
  #include <BLE2902.h>
  BLECharacteristic* g_bleChar = nullptr;
  bool g_bleConnected = false;
  class ServerCallbacks : public BLEServerCallbacks {
    void onConnect(BLEServer*) override { g_bleConnected = true; }
    void onDisconnect(BLEServer* pServer) override {
      g_bleConnected = false;
      pServer->startAdvertising();
    }
  };
#endif

#if ENABLE_WIFI_HTTP_SERVER
  WebServer g_server(80);
#endif

String g_latestJson = "{}";
unsigned long g_lastSendMs = 0;

struct SensorReading {
  bool hasHr = false;       float heartRate = 0;
  bool hasSpo2 = false;     float spo2 = 0;
  bool hasEcg = false;      float ecg = 0;
  bool hasHrv = false;      float hrvRmssd = 0;
  bool hasBr = false;       float breathingRate = 0;
  bool hasPresence = false; bool presence = false;
  bool hasTemp = false;     float temperature = 0;
  bool hasPress = false;    float pressure = 0;
  bool hasImu = false;      float ax = 0, ay = 0, az = 0, gx = 0, gy = 0, gz = 0;
  bool hasBatt = false;     float batteryPct = 0;
  String signalQuality = "unknown";
};

String getIsoTimestamp() {
  time_t now;
  time(&now);
  if (now < 1700000000) return "";
  struct tm ti;
  gmtime_r(&now, &ti);
  char buf[32];
  strftime(buf, sizeof(buf), "%Y-%m-%dT%H:%M:%SZ", &ti);
  return String(buf);
}

// Replace each block below with your verified sensor driver read once pins are set.
SensorReading readConfiguredSensors() {
  SensorReading r;
  int validCount = 0;

#if USE_AD8232
  if (PIN_AD8232_OUTPUT >= 0) {
    bool leadsOff = (PIN_AD8232_LO_PLUS >= 0 && digitalRead(PIN_AD8232_LO_PLUS) == 1) ||
                    (PIN_AD8232_LO_MIN >= 0 && digitalRead(PIN_AD8232_LO_MIN) == 1);
    if (!leadsOff) {
      int raw = analogRead(PIN_AD8232_OUTPUT);
      r.ecg = ((raw / 4095.0f) * 3.3f) - 1.65f;
      r.hasEcg = true;
      validCount++;
    } else {
      r.signalQuality = "poor";
    }
  }
#endif

#if USE_PULSE_SENSOR
  if (PIN_PULSE_ANALOG >= 0) {
    // Insert your pulse BPM peak detector here and set r.heartRate / r.hasHr = true.
  }
#endif

#if USE_MAX30102
  // Read MAX30100/MAX30102 over verified I2C pins (PIN_I2C_SDA, PIN_I2C_SCL).
  // Set r.heartRate/r.hasHr, r.spo2/r.hasSpo2 when finger/skin quality is valid.
#endif

#if USE_BMP280
  // Read ambient temperature (C) and pressure (hPa) from BMP280.
  // Set r.temperature/r.hasTemp and r.pressure/r.hasPress.
#endif

#if USE_LD2410B
  // Parse HLK-LD2410B UART frames using verified PIN_LD2410B_RX / PIN_LD2410B_TX.
  // Set r.presence/r.hasPresence and r.breathingRate/r.hasBr when signal permits.
#endif

#if USE_MPU6500
  // Read MPU6500 accel (m/s^2) and gyro (rad/s) into ax..gz, then r.hasImu = true.
#endif

#if USE_BATTERY_ADC
  if (PIN_BATTERY_ADC >= 0) {
    int raw = analogRead(PIN_BATTERY_ADC);
    float v = (raw / 4095.0f) * 3.3f * 2.0f; // adjust divider ratio to your hardware
    r.batteryPct = constrain((v - 3.3f) / (4.2f - 3.3f) * 100.0f, 0.0f, 100.0f);
    r.hasBatt = true;
  }
#endif

  if (r.signalQuality == "unknown") {
    r.signalQuality = (validCount > 0) ? "good" : "no_sensors_enabled";
  }
  return r;
}

String buildTelemetryJson(const SensorReading& r) {
  JsonDocument doc;
  doc["device_id"] = DEVICE_ID;
  String ts = getIsoTimestamp();
  if (ts.length() > 0) doc["timestamp"] = ts;

  if (r.hasHr)       doc["heart_rate"] = r.heartRate; else doc["heart_rate"] = nullptr;
  if (r.hasSpo2)     doc["spo2"] = r.spo2;            else doc["spo2"] = nullptr;
  if (r.hasEcg)      doc["ecg"] = r.ecg;              else doc["ecg"] = nullptr;
  if (r.hasHrv)      doc["hrv_rmssd"] = r.hrvRmssd;   else doc["hrv_rmssd"] = nullptr;
  if (r.hasBr)       doc["breathing_rate"] = r.breathingRate; else doc["breathing_rate"] = nullptr;
  if (r.hasPresence) doc["presence_detected"] = r.presence;
  if (r.hasTemp)     doc["temperature"] = r.temperature; else doc["temperature"] = nullptr;
  if (r.hasPress)    doc["pressure"] = r.pressure;       else doc["pressure"] = nullptr;

  if (r.hasImu) {
    doc["accel_x"] = r.ax; doc["accel_y"] = r.ay; doc["accel_z"] = r.az;
    doc["gyro_x"]  = r.gx; doc["gyro_y"]  = r.gy; doc["gyro_z"]  = r.gz;
  }
  if (r.hasBatt) doc["battery_percentage"] = r.batteryPct;
  doc["signal_quality"] = r.signalQuality;

  String out;
  serializeJson(doc, out);
  return out;
}

void setupWiFi() {
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("Connecting to Wi-Fi");
  unsigned long t0 = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - t0 < 15000) {
    delay(400);
    Serial.print(".");
  }
  if (WiFi.status() == WL_CONNECTED) {
    Serial.printf("\nConnected! ESP32 IP: %s\n", WiFi.localIP().toString().c_str());
    configTime(0, 0, "pool.ntp.org");
  } else {
    Serial.println("\nWi-Fi connection failed. Will retry in loop.");
  }

#if ENABLE_WIFI_HTTP_SERVER
  g_server.on("/status", HTTP_GET, []() {
    String resp = "{\"device_id\":\"" DEVICE_ID "\",\"ip\":\"" + WiFi.localIP().toString() + "\",\"status\":\"ok\"}";
    g_server.send(200, "application/json", resp);
  });
  g_server.on("/data", HTTP_GET, []() {
    g_server.sendHeader("Access-Control-Allow-Origin", "*");
    g_server.send(200, "application/json", g_latestJson);
  });
  g_server.begin();
  Serial.println("HTTP server started on port 80 (/data, /status)");
#endif
}

void setupBLE() {
#if ENABLE_BLE_GATT
  BLEDevice::init(DEVICE_ID);
  BLEServer* server = BLEDevice::createServer();
  server->setCallbacks(new ServerCallbacks());
  BLEService* service = server->createService(BLE_SERVICE_UUID);
  g_bleChar = service->createCharacteristic(
    BLE_CHARACTERISTIC_UUID,
    BLECharacteristic::PROPERTY_READ | BLECharacteristic::PROPERTY_NOTIFY
  );
  g_bleChar->addDescriptor(new BLE2902());
  service->start();
  server->getAdvertising()->addServiceUUID(BLE_SERVICE_UUID);
  server->getAdvertising()->start();
  Serial.println("BLE GATT advertising started.");
#endif
}

void setup() {
  Serial.begin(115200);
  delay(200);
  Serial.println("CHEST-TRACK PRO ESP32 starting...");
  setupWiFi();
  setupBLE();
}

void loop() {
#if ENABLE_WIFI_HTTP_SERVER
  g_server.handleClient();
#endif

  unsigned long now = millis();
  if (now - g_lastSendMs < SEND_INTERVAL_MS) return;
  g_lastSendMs = now;

  SensorReading reading = readConfiguredSensors();
  g_latestJson = buildTelemetryJson(reading);

  // 1) Wi-Fi HTTP Push
#if ENABLE_WIFI_HTTP_PUSH
  if (WiFi.status() == WL_CONNECTED) {
    HTTPClient http;
    http.begin(SERVER_TELEMETRY_URL);
    http.addHeader("Content-Type", "application/json");
    http.setTimeout(2000);
    int code = http.POST(g_latestJson);
    if (code <= 0) {
      Serial.printf("HTTP POST error: %s\n", http.errorToString(code).c_str());
    }
    http.end();
  } else {
    WiFi.reconnect();
  }
#endif

  // 2) BLE GATT Notification (newline-delimited for MTU chunk safety)
#if ENABLE_BLE_GATT
  if (g_bleConnected && g_bleChar != nullptr) {
    String framed = g_latestJson + "\n";
    g_bleChar->setValue(framed.c_str());
    g_bleChar->notify();
  }
#endif
}
