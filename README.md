# CHEST-TRACK PRO
**Smart Multi-Sensor Athlete Performance & Fatigue Monitoring Platform**

A full-stack IoT sports-tech web application connecting an **ESP32 microcontroller** over **Wi-Fi (primary: HTTP Push / HTTP Pull / WebSocket + IP discovery)** and **Bluetooth Low Energy (Web Bluetooth GATT)** to a real-time analytics dashboard.

> **Experimental Prototype Disclaimer:** All performance scores, fatigue trend indicators, recovery comparisons, and threshold alerts are experimental training analytics derived from prototype sensors. They are **not** clinically validated and must not be used for medical diagnosis or emergency decisions.

---

## Architecture

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS v4, Recharts, Lucide React
- **Backend:** Python FastAPI, WebSockets, SQLAlchemy (SQLite by default, PostgreSQL-compatible via `DATABASE_URL`), Pydantic v2, ReportLab PDF export, CSV export
- **IoT Layer:**
  - **Wi-Fi (Primary):**
    - Master **Enable / Disable Wi-Fi Link** toggle (gates all ESP32 Wi-Fi telemetry; HTTP `423` when disabled)
    - **HTTP Push:** ESP32 sends `POST http://<PC_IP>:8000/api/telemetry`
    - **HTTP Pull:** Backend polls `GET http://<ESP32_IP>:<PORT>/data`
    - **WebSocket Client / Server:** `ws://<ESP32_IP>/ws` or `ws://<PC_IP>:8000/ws/esp32`
    - Automatic local PC IPv4 detection & lightweight Wi-Fi subnet scanner
  - **BLE GATT:** Real browser Web Bluetooth API scanner/connector with configurable Service & Characteristic UUIDs and MTU-safe newline JSON parser
- **Modes:**
  - **Hardware Mode (default):** Strictly displays **real ESP32 sensor readings only**. Missing/disconnected sensors show `--` and chart gaps (`connectNulls={false}`).
  - **Demo Mode:** Clearly labeled simulated sensor data for full platform demonstration without hardware.

---

## Quick Start (Windows PowerShell)

### Option A: One-Click Launcher
```powershell
.\start.ps1
```

### Option B: Manual Start
1. **Backend (FastAPI on `0.0.0.0:8000`):**
   ```powershell
   cd backend
   .\.venv\Scripts\python.exe run.py
   ```
   *(If setting up on a new machine: `python -m venv .venv`, then `.\.venv\Scripts\python.exe -m pip install -r requirements.txt`.)*

2. **Frontend (Vite React on `http://localhost:5173`):**
   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

3. Open **`http://localhost:5173`** in Chrome or Edge.

---

## Connecting Your ESP32 over Wi-Fi

1. Connect your **PC/laptop** and your **ESP32** to the **same 2.4 GHz Wi-Fi network** (or mobile hotspot).
2. In the web app, open **Wi-Fi & ESP32 Link** in the sidebar.
3. Ensure **Wi-Fi Enabled** is ON.
4. Choose your Wi-Fi protocol:
   - **ESP32 HTTP Push (Recommended):** Copy the displayed PC URL (e.g. `http://10.160.26.28:8000/api/telemetry`) into `SERVER_TELEMETRY_URL` in `firmware/chest_track_pro_esp32/config.h`.
   - **ESP32 HTTP Pull:** Enter your ESP32's IP address (from Arduino Serial Monitor), port (`80`), and path (`/data`), click **Ping / Test IP**, then **Connect to ESP32 IP**.
   - **ESP32 WebSocket:** Enter `ws://<ESP32_IP>/ws` and click **Connect to ESP32 IP**.
   - You can also click **Scan** to probe your local subnet for ESP32 devices serving JSON.
5. Watch live packets appear in **Live Incoming ESP32 JSON Stream** and telemetry update across the dashboard.

> **Windows Firewall Tip:** If your ESP32 cannot reach `http://<PC_IP>:8000/api/telemetry`, allow inbound TCP port `8000` in Windows Defender Firewall on Private networks.

---

## Switching to PostgreSQL

1. Start PostgreSQL (e.g., `docker compose up -d`).
2. Install driver in backend venv: `.\.venv\Scripts\python.exe -m pip install "psycopg[binary]"`.
3. Copy `backend/.env.example` to `backend/.env` and set:
   ```
   DATABASE_URL=postgresql+psycopg://chesttrack:change_me_in_production@localhost:5432/chest_track_pro
   ```

---

## ESP32 Firmware Wiring Notice

See `firmware/chest_track_pro_esp32/` and `firmware/JSON_PROTOCOL.md`.
**No hardware GPIO pin numbers are hardcoded** — all pins in `config.example.h` are set to `-1` placeholders so you don't accidentally flash incompatible wiring. Provide your exact ESP32 board variant and breakout module labels to finalize pin assignments.
