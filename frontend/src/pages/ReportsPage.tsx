import React, { useState } from 'react';
import { Code2, FileDown, FileSpreadsheet, FileText } from 'lucide-react';
import { api } from '../api/client';
import { DisclaimerBanner } from '../components/DisclaimerBanner';
import { useApp } from '../context/AppContext';

const EXAMPLE_JSON = `{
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
}`;

function fmtDur(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export const ReportsPage: React.FC = () => {
  const { sessions, athletes } = useApp();
  const [selectedId, setSelectedId] = useState<number | null>(sessions[0]?.id ?? null);

  const selected = sessions.find((s) => s.id === selectedId) || sessions[0] || null;
  const athlete = selected ? athletes.find((a) => a.id === selected.athlete_id) : null;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-white flex items-center gap-2.5">
          <FileText className="w-6 h-6 text-cyan-400" /> Workout Session Reports &amp; Protocol
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Preview complete session summaries and export PDF reports or raw CSV telemetry files.
        </p>
      </div>

      <DisclaimerBanner text="Reports contain prototype multi-sensor readings and experimental trend indicators. Not clinically validated for medical diagnosis." />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        {/* Session selector list */}
        <div className="ctp-card rounded-2xl p-4 space-y-2 max-h-[540px] overflow-y-auto">
          <div className="text-xs font-semibold uppercase tracking-wider text-slate-400 px-1 mb-1">
            Select Session ({sessions.length})
          </div>
          {sessions.length === 0 ? (
            <div className="text-xs text-slate-500 text-center py-8">No saved sessions yet.</div>
          ) : (
            sessions.map((s) => (
              <button
                key={s.id}
                onClick={() => setSelectedId(s.id)}
                className={`w-full text-left p-3 rounded-xl border transition-all cursor-pointer ${
                  selected?.id === s.id
                    ? 'ctp-session-active bg-cyan-500/15 border-cyan-400/45 text-white'
                    : 'bg-[#071026] border-sky-400/12 text-slate-300 hover:border-sky-400/30'
                }`}
              >
                <div className="text-xs font-semibold truncate">{s.title}</div>
                <div className="ctp-session-meta flex items-center justify-between text-[10px] text-slate-400 mt-1">
                  <span>{new Date(s.started_at).toLocaleDateString()}</span>
                  <span className="uppercase">{s.source_mode}</span>
                </div>
              </button>
            ))
          )}
        </div>

        {/* Report Preview Card */}
        <div className="xl:col-span-2 ctp-card rounded-2xl p-6 space-y-5">
          {!selected ? (
            <div className="py-16 text-center text-sm text-slate-500">
              Select or record a workout session to preview and export its report.
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-sky-400/15 pb-4">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-widest text-cyan-400">
                    CHEST-TRACK PRO &bull; SESSION REPORT #{selected.id}
                  </div>
                  <h2 className="font-display text-xl font-bold text-white mt-1">{selected.title}</h2>
                  <div className="text-xs text-slate-400 mt-1">
                    Athlete: <span className="text-slate-200">{athlete?.name || `#${selected.athlete_id}`}</span> &bull;{' '}
                    Date: {new Date(selected.started_at).toLocaleString()} &bull; Mode:{' '}
                    <span className="uppercase text-cyan-300">{selected.source_mode}</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={api.pdfExportUrl(selected.id)}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-xs font-semibold"
                  >
                    <FileDown className="w-4 h-4" /> Export PDF
                  </a>
                  <a
                    href={api.csvExportUrl(selected.id)}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-xs font-semibold"
                  >
                    <FileSpreadsheet className="w-4 h-4" /> Export CSV
                  </a>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  ['Duration', fmtDur(selected.duration_seconds)],
                  ['Avg HR', selected.avg_heart_rate != null ? `${selected.avg_heart_rate} BPM` : 'N/A'],
                  ['Max HR', selected.max_heart_rate != null ? `${selected.max_heart_rate} BPM` : 'N/A'],
                  ['Min HR', selected.min_heart_rate != null ? `${selected.min_heart_rate} BPM` : 'N/A'],
                  ['Avg SpO2', selected.avg_spo2 != null ? `${selected.avg_spo2}%` : 'N/A'],
                  ['Avg Breathing', selected.avg_breathing_rate != null ? `${selected.avg_breathing_rate} br/m` : 'N/A'],
                  ['HRV RMSSD', selected.avg_hrv_rmssd != null ? `${selected.avg_hrv_rmssd} ms` : 'N/A'],
                  ['Movement Avg', selected.avg_movement_intensity != null ? `${selected.avg_movement_intensity}/100` : 'N/A'],
                  ['Exp. Score', selected.performance_score != null ? `${selected.performance_score}/100` : 'N/A'],
                  ['Fatigue Trend', selected.fatigue_label || 'N/A'],
                  ['Data Quality', (selected.data_quality_summary || 'unknown').toUpperCase()],
                  ['Samples', String(selected.sample_count)],
                ].map(([label, val]) => (
                  <div key={label} className="rounded-xl bg-[#071026] border border-sky-400/12 p-3">
                    <div className="text-[10px] uppercase text-slate-400">{label}</div>
                    <div className="font-mono text-sm font-bold text-white mt-1 truncate">{val}</div>
                  </div>
                ))}
              </div>

              {selected.notes && (
                <div className="rounded-xl bg-[#071026] border border-sky-400/12 p-3.5 text-xs text-slate-300">
                  <span className="font-semibold text-cyan-300">Notes:</span> {selected.notes}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* ESP32 JSON Protocol Reference */}
      <div className="ctp-card rounded-2xl p-5 space-y-3">
        <div className="flex items-center gap-2 font-display font-bold text-white text-sm">
          <Code2 className="w-4 h-4 text-cyan-400" /> ESP32 JSON Sensor Data Protocol Reference
        </div>
        <p className="text-xs text-slate-400">
          All Wi-Fi (HTTP POST / HTTP Pull / WebSocket) and BLE notifications parse this structured JSON format. Missing or invalid values safely default to <code className="text-cyan-300">null</code> without crashing.
        </p>
        <pre className="rounded-xl bg-[#071026] border border-sky-400/15 p-4 text-[11px] font-mono text-emerald-300 overflow-x-auto">
          {EXAMPLE_JSON}
        </pre>
      </div>
    </div>
  );
};
