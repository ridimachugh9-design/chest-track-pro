import React, { useRef } from 'react';
import {
  Activity,
  Maximize2,
  Thermometer,
  Gauge,
  Wifi,
  WifiOff,
  Compass,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useApp } from '../context/AppContext';

export const LiveMonitoringPage: React.FC = () => {
  const { history, latest, status, hasLiveOutput, wifiGated, setNav } = useApp();
  const containerRef = useRef<HTMLDivElement | null>(null);

  const isDemo = status?.operating_mode === 'demo';
  const rows = history.slice(-80).map((p) => ({
    t: new Date(p.recorded_at).toLocaleTimeString([], { minute: '2-digit', second: '2-digit' }),
    ecg: p.ecg ?? null,
    hr: p.heart_rate ?? null,
    spo2: p.spo2 ?? null,
    br: p.breathing_rate ?? null,
    mov: p.movement_intensity ?? null,
  }));

  const handleFullscreen = () => {
    if (!document.fullscreenElement) {
      void containerRef.current?.requestFullscreen?.();
    } else {
      void document.exitFullscreen?.();
    }
  };

  return (
    <div ref={containerRef} className="space-y-4 bg-[#050a18] rounded-2xl">
      {/* Header Bar */}
      <div className="ctp-card rounded-2xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Activity className="w-5 h-5 text-cyan-400" />
          <div>
            <h1 className="font-display font-bold text-lg text-white leading-tight">
              Live Multi-Sensor Monitoring Console
            </h1>
            <p className="text-[11px] text-slate-400">
              {isDemo
                ? 'DEMO MODE — displaying simulated sensor waveforms'
                : 'HARDWARE MODE — updates strictly as real ESP32 packets arrive; gaps indicate missing data'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2.5">
          <span className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border ${
            hasLiveOutput
              ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
              : 'bg-rose-500/15 border-rose-400/40 text-rose-300'
          }`}>
            {hasLiveOutput ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            {hasLiveOutput ? (isDemo ? 'SIMULATED LIVE' : 'ESP32 CONNECTED') : 'NO SIGNAL'}
          </span>
          <button
            onClick={handleFullscreen}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-sky-400/20 text-xs text-slate-200 cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" /> Fullscreen
          </button>
        </div>
      </div>

      {wifiGated && (
        <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-4 py-3 text-xs text-amber-200 flex items-center justify-between gap-3">
          <span>
            Hardware Mode: Wi-Fi is disconnected or disabled. Charts will remain blank (no artificial readings) until your ESP32 streams data.
          </span>
          <button
            onClick={() => setNav('wifi')}
            className="px-3 py-1.5 rounded-lg bg-cyan-500 text-slate-950 font-semibold text-xs shrink-0 cursor-pointer"
          >
            Connect Wi-Fi
          </button>
        </div>
      )}

      {/* Primary ECG Waveform */}
      <div className="ctp-card rounded-2xl p-5">
        <div className="flex items-center justify-between mb-3">
          <div className="text-sm font-display font-semibold text-white">
            ECG Waveform <span className="text-xs font-normal text-slate-400">(AD8232)</span>
          </div>
          <div className="font-mono-num text-sm text-cyan-300">
            HRV RMSSD: {hasLiveOutput && latest?.hrv_rmssd != null ? `${latest.hrv_rmssd.toFixed(1)} ms` : '--'}
          </div>
        </div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={rows}>
              <CartesianGrid stroke="rgba(34,211,238,0.09)" strokeDasharray="2 4" />
              <XAxis dataKey="t" tick={{ fill: '#64748b', fontSize: 10 }} minTickGap={24} />
              <YAxis tick={{ fill: '#64748b', fontSize: 10 }} width={40} />
              <Tooltip contentStyle={{ background: '#071026', border: '1px solid rgba(34,211,238,0.35)', borderRadius: 10, fontSize: 12 }} />
              <Line type="monotone" dataKey="ecg" stroke="#22d3ee" strokeWidth={2.2} dot={false} isAnimationActive={false} connectNulls={false} name="ECG" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 2x2 Charts: HR, SpO2, Breathing Rate, Movement */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="ctp-card rounded-2xl p-4">
          <div className="flex justify-between items-center mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-rose-300">Heart Rate (BPM)</span>
            <span className="font-mono-num text-lg font-bold text-white">
              {hasLiveOutput && latest?.heart_rate != null ? `${latest.heart_rate.toFixed(0)} BPM` : '--'}
            </span>
          </div>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={rows}>
                <CartesianGrid stroke="rgba(56,189,248,0.07)" strokeDasharray="3 3" />
                <XAxis dataKey="t" tick={{ fill: '#64748b', fontSize: 10 }} minTickGap={28} />
                <YAxis tick={{ fill: '#64748b', fontSize: 10 }} width={32} />
                <Tooltip contentStyle={{ background: '#071026', border: '1px solid rgba(251,113,133,0.4)', borderRadius: 8, fontSize: 11 }} />
                <Area type="monotone" dataKey="hr" stroke="#fb7185" fill="rgba(251,113,133,0.16)" strokeWidth={2} isAnimationActive={false} connectNulls={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="ctp-card rounded-2xl p-4">
          <div className="flex justify-between items-center mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-cyan-300">SpO2 (%)</span>
            <span className="font-mono-num text-lg font-bold text-white">
              {hasLiveOutput && latest?.spo2 != null ? `${latest.spo2.toFixed(1)}%` : '--'}
            </span>
          </div>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={rows}>
                <CartesianGrid stroke="rgba(56,189,248,0.07)" strokeDasharray="3 3" />
                <XAxis dataKey="t" tick={{ fill: '#64748b', fontSize: 10 }} minTickGap={28} />
                <YAxis domain={[88, 100]} tick={{ fill: '#64748b', fontSize: 10 }} width={32} />
                <Tooltip contentStyle={{ background: '#071026', border: '1px solid rgba(34,211,238,0.4)', borderRadius: 8, fontSize: 11 }} />
                <Area type="monotone" dataKey="spo2" stroke="#22d3ee" fill="rgba(34,211,238,0.15)" strokeWidth={2} isAnimationActive={false} connectNulls={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="ctp-card rounded-2xl p-4">
          <div className="flex justify-between items-center mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-sky-300">Breathing Rate (br/min)</span>
            <span className="font-mono-num text-lg font-bold text-white">
              {hasLiveOutput && latest?.breathing_rate != null ? `${latest.breathing_rate.toFixed(1)}` : '--'}
            </span>
          </div>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={rows}>
                <CartesianGrid stroke="rgba(56,189,248,0.07)" strokeDasharray="3 3" />
                <XAxis dataKey="t" tick={{ fill: '#64748b', fontSize: 10 }} minTickGap={28} />
                <YAxis tick={{ fill: '#64748b', fontSize: 10 }} width={32} />
                <Tooltip contentStyle={{ background: '#071026', border: '1px solid rgba(56,189,248,0.4)', borderRadius: 8, fontSize: 11 }} />
                <Line type="monotone" dataKey="br" stroke="#38bdf8" strokeWidth={2} dot={false} isAnimationActive={false} connectNulls={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="ctp-card rounded-2xl p-4">
          <div className="flex justify-between items-center mb-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-300">Movement Intensity</span>
            <span className="font-mono-num text-lg font-bold text-white">
              {hasLiveOutput && latest?.movement_intensity != null ? `${latest.movement_intensity.toFixed(1)} / 100` : '--'}
            </span>
          </div>
          <div className="h-44">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={rows}>
                <CartesianGrid stroke="rgba(56,189,248,0.07)" strokeDasharray="3 3" />
                <XAxis dataKey="t" tick={{ fill: '#64748b', fontSize: 10 }} minTickGap={28} />
                <YAxis domain={[0, 100]} tick={{ fill: '#64748b', fontSize: 10 }} width={32} />
                <Tooltip contentStyle={{ background: '#071026', border: '1px solid rgba(52,211,153,0.4)', borderRadius: 8, fontSize: 11 }} />
                <Area type="monotone" dataKey="mov" stroke="#34d399" fill="rgba(52,211,153,0.16)" strokeWidth={2} isAnimationActive={false} connectNulls={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Environment & 6-Axis IMU Vector Readout */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="ctp-card rounded-2xl p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/30 text-amber-300 flex items-center justify-center">
            <Thermometer className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] uppercase text-slate-400">Ambient Temperature</div>
            <div className="font-mono-num text-xl font-bold text-white">
              {hasLiveOutput && latest?.temperature != null ? `${latest.temperature.toFixed(1)} °C` : '--'}
            </div>
          </div>
        </div>
        <div className="ctp-card rounded-2xl p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-400/30 text-sky-300 flex items-center justify-center">
            <Gauge className="w-5 h-5" />
          </div>
          <div>
            <div className="text-[11px] uppercase text-slate-400">Atmospheric Pressure</div>
            <div className="font-mono-num text-xl font-bold text-white">
              {hasLiveOutput && latest?.pressure != null ? `${latest.pressure.toFixed(1)} hPa` : '--'}
            </div>
          </div>
        </div>
        <div className="ctp-card rounded-2xl p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/30 text-emerald-300 flex items-center justify-center">
            <Compass className="w-5 h-5" />
          </div>
          <div className="text-[11px] font-mono text-slate-300 leading-relaxed">
            <div>
              ACC:{' '}
              <span className="text-cyan-300">
                {hasLiveOutput && latest?.accel_x != null
                  ? `${latest.accel_x.toFixed(2)}, ${latest.accel_y?.toFixed(2)}, ${latest.accel_z?.toFixed(2)}`
                  : '--'}
              </span>
            </div>
            <div>
              GYR:{' '}
              <span className="text-emerald-300">
                {hasLiveOutput && latest?.gyro_x != null
                  ? `${latest.gyro_x.toFixed(2)}, ${latest.gyro_y?.toFixed(2)}, ${latest.gyro_z?.toFixed(2)}`
                  : '--'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
