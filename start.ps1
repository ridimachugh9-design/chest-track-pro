# CHEST-TRACK PRO — One-Click Windows Launcher
# Starts FastAPI backend (port 8000, bound to 0.0.0.0 for ESP32 Wi-Fi)
# and Vite React frontend (port 5173, exposed to LAN).

$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "Starting CHEST-TRACK PRO Backend on http://0.0.0.0:8000 ..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\backend'; .\.venv\Scripts\python.exe run.py"

Start-Sleep -Seconds 2

Write-Host "Starting CHEST-TRACK PRO Frontend on http://localhost:5173 ..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\frontend'; npm run dev"
