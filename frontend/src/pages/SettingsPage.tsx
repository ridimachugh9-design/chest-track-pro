import React, { useEffect, useState } from 'react';
import { BellRing, Cpu, Save, Settings, Stethoscope } from 'lucide-react';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import type { AlertThresholds, DeviceConfig } from '../types';

const SENSOR_LABELS: Array<[string, string]> = [
  ['pulse_sensor', 'Heart Rate Pulse Sensor Module'],
  ['max30102', 'MAX30100 / MAX30102 (HR & SpO2)'],
  ['bmp280', 'BMP280 (Temp & Pressure)'],
  ['ld2410b_radar', 'HLK-LD2410B 24GHz Radar (Breathing)'],
  ['mpu6500_imu', 'MPU6500 6-Axis IMU (Motion)'],
  ['ad8232_ecg', 'AD8232 ECG Module (Waveform & HRV)'],
];

export const SettingsPage: React.FC = () => {
  const { deviceConfig, thresholds, status, refreshConfig, refreshAlerts, showToast } = useApp();
  const [cfg, setCfg] = useState<Partial<DeviceConfig>>({});
  const [th, setTh] = useState<Partial<AlertThresholds>>({});
  const [diag, setDiag] = useState<Record<string, unknown> | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (deviceConfig) setCfg(deviceConfig);
  }, [deviceConfig]);

  useEffect(() => {
    if (thresholds) setTh(thresholds);
  }, [thresholds]);

  const handleSaveDevice = async () => {
    setSaving(true);
    try {
      await api.updateDeviceConfig({
        device_name: cfg.device_name,
        esp32_ip: cfg.esp32_ip || '',
        esp32_port: Number(cfg.esp32_port) || 80,
        api_endpoint: cfg.api_endpoint || '/api/telemetry',
        poll_interval_ms: Number(cfg.poll_interval_ms) || 1000,
        connection_timeout_seconds: Number(cfg.connection_timeout_seconds) || 8,
        ble_service_uuid: cfg.ble_service_uuid,
        ble_characteristic_uuid: cfg.ble_characteristic_uuid,
        sensors_enabled: cfg.sensors_enabled,
        export_include_raw: cfg.export_include_raw,
        export_include_disclaimer: cfg.export_include_disclaimer,
      });
      await refreshConfig();
      showToast('Device settings saved & synced.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveThresholds = async () => {
    setSaving(true);
    try {
      if (th.browser_notifications_enabled && typeof Notification !== 'undefined' && Notification.permission === 'default') {
        await Notification.requestPermission();
      }
      await api.updateThresholds({
        max_heart_rate: Number(th.max_heart_rate),
        min_heart_rate: Number(th.min_heart_rate),
        min_spo2: Number(th.min_spo2),
        max_breathing_rate: Number(th.max_breathing_rate),
        min_breathing_rate: Number(th.min_breathing_rate),
        low_battery_pct: Number(th.low_battery_pct),
        alert_on_disconnect: th.alert_on_disconnect,
        alert_on_poor_signal: th.alert_on_poor_signal,
        browser_notifications_enabled: th.browser_notifications_enabled,
        cooldown_seconds: Number(th.cooldown_seconds),
      });
      await refreshAlerts();
      showToast('Alert thresholds updated.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save thresholds.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDiagnostics = async () => {
    const res = await api.getDiagnostics();
    setDiag(res);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-white flex items-center gap-2.5">
          <Settings className="w-6 h-6 text-cyan-400" /> Device Settings &amp; Alert Thresholds
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Configure ESP32 parameters, BLE UUIDs, Wi-Fi IP, sensor modules, live alert thresholds, exports, and diagnostics.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
        {/* ESP32 & Sensor Config */}
        <div className="ctp-card rounded-2xl p-5 space-y-4">
          <h2 className="font-display font-bold text-white text-base flex items-center gap-2">
            <Cpu className="w-4 h-4 text-cyan-400" /> ESP32 &amp; Sensor Configuration
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">ESP32 Device Name</label>
              <input
                value={cfg.device_name || ''}
                onChange={(e) => setCfg((p) => ({ ...p, device_name: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-[#071026] border border-sky-400/20 text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Wi-Fi ESP32 IP Address</label>
              <input
                value={cfg.esp32_ip || ''}
                onChange={(e) => setCfg((p) => ({ ...p, esp32_ip: e.target.value }))}
                placeholder="e.g. 192.168.1.45"
                className="w-full px-3 py-2 rounded-xl bg-[#071026] border border-sky-400/20 text-white font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Sampling Interval (ms)</label>
              <input
                type="number"
                value={cfg.poll_interval_ms ?? 1000}
                onChange={(e) => setCfg((p) => ({ ...p, poll_interval_ms: Number(e.target.value) }))}
                className="w-full px-3 py-2 rounded-xl bg-[#071026] border border-sky-400/20 text-white font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Disconnect Timeout (s)</label>
              <input
                type="number"
                value={cfg.connection_timeout_seconds ?? 8}
                onChange={(e) => setCfg((p) => ({ ...p, connection_timeout_seconds: Number(e.target.value) }))}
                className="w-full px-3 py-2 rounded-xl bg-[#071026] border border-sky-400/20 text-white font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] text-slate-400 mb-1">BLE Service UUID</label>
              <input
                value={cfg.ble_service_uuid || ''}
                onChange={(e) => setCfg((p) => ({ ...p, ble_service_uuid: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-[#071026] border border-sky-400/20 text-white font-mono"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] text-slate-400 mb-1">BLE Characteristic UUID</label>
              <input
                value={cfg.ble_characteristic_uuid || ''}
                onChange={(e) => setCfg((p) => ({ ...p, ble_characteristic_uuid: e.target.value }))}
                className="w-full px-3 py-2 rounded-xl bg-[#071026] border border-sky-400/20 text-white font-mono"
              />
            </div>
          </div>

          <div className="space-y-2 pt-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Active Sensor Channels
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {SENSOR_LABELS.map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#071026] border border-sky-400/12 text-xs text-slate-200 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={cfg.sensors_enabled?.[key] ?? true}
                    onChange={(e) =>
                      setCfg((p) => ({
                        ...p,
                        sensors_enabled: { ...(p.sensors_enabled || {}), [key]: e.target.checked },
                      }))
                    }
                    className="accent-cyan-400"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-4 text-xs text-slate-300 pt-1">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={cfg.export_include_raw ?? false}
                onChange={(e) => setCfg((p) => ({ ...p, export_include_raw: e.target.checked }))}
                className="accent-cyan-400"
              />
              Include raw JSON in CSV export
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={cfg.export_include_disclaimer ?? true}
                onChange={(e) => setCfg((p) => ({ ...p, export_include_disclaimer: e.target.checked }))}
                className="accent-cyan-400"
              />
              Include disclaimer in PDF reports
            </label>
          </div>

          <button
            onClick={handleSaveDevice}
            disabled={saving}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-xs font-semibold cursor-pointer"
          >
            <Save className="w-4 h-4" /> Save Device Settings
          </button>
        </div>

        {/* Alert Thresholds */}
        <div className="ctp-card rounded-2xl p-5 space-y-4">
          <h2 className="font-display font-bold text-white text-base flex items-center gap-2">
            <BellRing className="w-4 h-4 text-amber-400" /> Configurable Alert Thresholds
          </h2>
          <p className="text-[11px] text-slate-400">
            Alerts trigger when prototype sensor readings cross these bounds. They are NOT medical emergency alerts.
          </p>
          <div className="grid grid-cols-2 gap-3 text-xs">
            {[
              ['max_heart_rate', 'Max Heart Rate (BPM)'],
              ['min_heart_rate', 'Min Heart Rate (BPM)'],
              ['min_spo2', 'Min SpO2 (%)'],
              ['low_battery_pct', 'Low Battery (%)'],
              ['max_breathing_rate', 'Max Breathing (br/m)'],
              ['min_breathing_rate', 'Min Breathing (br/m)'],
              ['cooldown_seconds', 'Alert Cooldown (sec)'],
            ].map(([k, label]) => (
              <div key={k}>
                <label className="block text-[11px] text-slate-400 mb-1">{label}</label>
                <input
                  type="number"
                  value={(th as Record<string, number | undefined>)[k] ?? ''}
                  onChange={(e) => setTh((p) => ({ ...p, [k]: Number(e.target.value) }))}
                  className="w-full px-3 py-2 rounded-xl bg-[#071026] border border-sky-400/20 text-white font-mono"
                />
              </div>
            ))}
          </div>

          <div className="space-y-2 text-xs text-slate-300">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={th.alert_on_disconnect ?? true}
                onChange={(e) => setTh((p) => ({ ...p, alert_on_disconnect: e.target.checked }))}
                className="accent-cyan-400"
              />
              Alert when ESP32 disconnects
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={th.alert_on_poor_signal ?? true}
                onChange={(e) => setTh((p) => ({ ...p, alert_on_poor_signal: e.target.checked }))}
                className="accent-cyan-400"
              />
              Alert on poor signal quality
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={th.browser_notifications_enabled ?? false}
                onChange={(e) => setTh((p) => ({ ...p, browser_notifications_enabled: e.target.checked }))}
                className="accent-cyan-400"
              />
              Enable optional browser push notifications
            </label>
          </div>

          <button
            onClick={handleSaveThresholds}
            disabled={saving}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-semibold cursor-pointer"
          >
            <Save className="w-4 h-4" /> Save Alert Thresholds
          </button>
        </div>
      </div>

      {/* Diagnostics */}
      <div className="ctp-card rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-white text-base flex items-center gap-2">
            <Stethoscope className="w-4 h-4 text-emerald-400" /> Device Connection Diagnostics
          </h2>
          <button
            onClick={() => void handleDiagnostics()}
            className="px-4 py-1.5 rounded-xl bg-white/8 hover:bg-white/15 border border-sky-400/20 text-xs text-cyan-300 font-semibold cursor-pointer"
          >
            Run Diagnostics
          </button>
        </div>
        <pre className="rounded-xl bg-[#071026] border border-sky-400/15 p-4 text-[11px] font-mono text-slate-300 overflow-x-auto max-h-64">
          {JSON.stringify(diag || status || {}, null, 2)}
        </pre>
      </div>
    </div>
  );
};
