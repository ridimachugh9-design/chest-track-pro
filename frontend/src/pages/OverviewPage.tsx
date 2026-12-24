import React, { useEffect, useState } from 'react';
import {
  Activity,
  BatteryCharging,
  Droplets,
  Gauge,
  Heart,
  Pause,
  Play,
  Square,
  Thermometer,
  Timer,
  Waves,
  Wifi,
  WifiOff,
  Wind,
  Zap,
  FlaskConical,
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
import { api } from '../api/client';
import { MetricCard } from '../components/MetricCard';
import { useApp } from '../context/AppContext';

function formatTimer(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

export const OverviewPage: React.FC = () => {
  const {
    status,
    latest,
    history,
    analytics,
    activeAthlete,
    activeSession,
    hasLiveOutput,
    wifiGated,
    setNav,
    switchMode,
    toggleWifi,
    refreshSessions,
    refreshAnalytics,
    showToast,
  } = useApp();

  const [sessionTitle, setSessionTitle] = useState('Training Session');
  const [elapsed, setElapsed] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!activeSession) {
      setElapsed(0);
      return;
    }
    setElapsed(activeSession.duration_seconds);
    if (activeSession.status !== 'active') return;
    const t = setInterval(() => setElapsed((prev) => prev + 1), 1000);
    return () => clearInterval(t);
  }, [activeSession]);

  const isDemo = status?.operating_mode === 'demo';
  const wifiEnabled = Boolean(status?.wifi.enabled);

  const chartData = history.slice(-50).map((p) => ({
    t: new Date(p.recorded_at).toLocaleTimeString([], { minute: '2-digit', second: '2-digit' }),
    hr: p.heart_rate ?? null,
    spo2: p.spo2 ?? null,
    ecg: p.ecg ?? null,
    br: p.breathing_rate ?? null,
    mov: p.movement_intensity ?? null,
  }));

  const handleStart = async () => {
    if (!activeAthlete) return;
    setBusy(true);
    try {
      await api.startSession(activeAthlete.id, sessionTitle.trim() || 'Training Session');
      await refreshSessions();
      showToast('Workout session started and recording.', 'success');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed to start session', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handlePauseResume = async () => {
    if (!activeSession) return;
    setBusy(true);
    try {
      if (activeSession.status === 'active') {
        await api.pauseSession(activeSession.id);
        showToast('Workout paused.', 'info');
      } else {
        await api.resumeSession(activeSession.id);
        showToast('Workout resumed.', 'success');
      }
      await refreshSessions();
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Action failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleEnd = async () => {
    if (!activeSession) return;
    setBusy(true);
    try {
      await api.endSession(activeSession.id);
      await Promise.all([refreshSessions(), refreshAnalytics()]);
      showToast('Workout saved to database and summarized!', 'success');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed to end session', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Mode / Wi-Fi Gate Banner */}
      {isDemo ? (
        <div className="rounded-2xl border border-amber-400/35 bg-gradient-to-r from-amber-500/15 via-amber-500/8 to-transparent px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center text-amber-300">
              <FlaskConical className="w-4.5 h-4.5" />
            </div>
            <div>
              <div className="text-sm font-semibold text-amber-200">
                DEMO MODE ACTIVE — Simulated Sensor Readings
              </div>
              <div className="text-xs text-amber-100/75">
                Showing realistic simulated telemetry for demonstration without physical ESP32 hardware.
              </div>
            </div>
          </div>
          <button
            onClick={() => void switchMode('hardware')}
            className="px-3.5 py-1.5 rounded-xl bg-slate-950/60 border border-amber-400/40 text-amber-200 text-xs font-semibold hover:bg-slate-900 transition-colors cursor-pointer"
          >
            Switch to Hardware Mode
          </button>
        </div>
      ) : wifiGated ? (
        <div className="rounded-2xl border border-cyan-400/35 bg-telemetry-grid bg-gradient-to-r from-[#0B1D42] via-[#091633] to-[#0B1733] p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className={`w-11 h-11 rounded-2xl flex items-center justify-center border shrink-0 ${
              wifiEnabled
                ? 'bg-amber-500/15 border-amber-400/40 text-amber-300'
                : 'bg-rose-500/15 border-rose-400/40 text-rose-300'
            }`}>
              {wifiEnabled ? <Wifi className="w-5 h-5" /> : <WifiOff className="w-5 h-5" />}
            </div>
            <div>
              <div className="text-base font-display font-bold text-white">
                {wifiEnabled
                  ? 'Wi-Fi Enabled — Waiting for ESP32 IP Connection'
                  : 'Wi-Fi Connectivity Disabled — No Output Available'}
              </div>
              <p className="text-xs text-slate-300 mt-1 max-w-2xl leading-relaxed">
                Hardware Mode strictly displays <strong className="text-cyan-300">real ESP32 sensor readings only</strong>.
                No simulated values are substituted. Connect your ESP32 over Wi-Fi using its IP address
                {status?.wifi.ingest_http_url ? (
                  <>
                    {' '}or push JSON to{' '}
                    <code className="px-1.5 py-0.5 rounded bg-black/40 text-cyan-300 font-mono text-[11px]">
                      {status.wifi.ingest_http_url}
                    </code>
                  </>
                ) : null}
                .
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {!wifiEnabled && (
              <button
                onClick={() => void toggleWifi(true)}
                className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-xs transition-colors cursor-pointer"
              >
                Enable Wi-Fi
              </button>
            )}
            <button
              onClick={() => setNav('wifi')}
              className="px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-semibold text-xs shadow-lg shadow-cyan-500/20 transition-all cursor-pointer"
            >
              Open Wi-Fi &amp; ESP32 Link
            </button>
            <button
              onClick={() => void switchMode('demo')}
              className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-slate-600/50 text-slate-200 font-medium text-xs transition-colors cursor-pointer"
            >
              Try Demo Mode
            </button>
          </div>
        </div>
      ) : null}

      {/* Top Row: Hero Summary & Quick Workout Controls */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 ctp-card rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-telemetry-grid">
          <div>
            <div className="flex items-center gap-2 text-xs text-cyan-300 font-semibold uppercase tracking-widest">
              <span className="relative flex h-2.5 w-2.5">
                {hasLiveOutput && (
                  <span className="animate-pulse-ring absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                )}
                <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${hasLiveOutput ? 'bg-emerald-400' : 'bg-slate-600'}`} />
              </span>
              {hasLiveOutput
                ? isDemo
                  ? 'Simulated Telemetry Stream Active'
                  : `Live ESP32 Stream (${latest?.transport?.toUpperCase() || 'WIFI'})`
                : 'Awaiting Real Hardware Telemetry'}
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white mt-2">
              {activeAthlete ? activeAthlete.name : 'Select Athlete'}
            </h1>
            <p className="text-xs text-slate-400 mt-1">
              {activeAthlete?.sport || 'Multi-Sensor Athlete'} &bull; Device:{' '}
              <span className="text-slate-200 font-mono">
                {latest?.device_id || status?.device.last_device_id || 'Disconnected'}
              </span>{' '}
              &bull; Signal:{' '}
              <span className={`font-semibold uppercase ${
                latest?.signal_quality === 'good'
                  ? 'text-emerald-300'
                  : latest?.signal_quality === 'fair'
                    ? 'text-amber-300'
                    : 'text-slate-400'
              }`}>
                {hasLiveOutput ? latest?.signal_quality || 'unknown' : 'offline'}
              </span>
            </p>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div className="text-center px-4 py-2.5 rounded-2xl bg-[#071026]/80 border border-cyan-400/20">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Exp. Score</div>
              <div className="font-mono-num text-2xl font-bold text-cyan-300">
                {analytics?.performance.overall_score !== null && analytics?.performance.overall_score !== undefined
                  ? analytics.performance.overall_score.toFixed(0)
                  : '--'}
              </div>
              <div className="text-[10px] text-slate-500">/ 100</div>
            </div>
            <div className="text-center px-4 py-2.5 rounded-2xl bg-[#071026]/80 border border-sky-400/20">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Battery</div>
              <div className="font-mono-num text-2xl font-bold text-emerald-300 flex items-center gap-1">
                <BatteryCharging className="w-4 h-4" />
                {hasLiveOutput && latest?.battery_percentage != null
                  ? `${latest.battery_percentage.toFixed(0)}%`
                  : '--'}
              </div>
              <div className="text-[10px] text-slate-500">ESP32</div>
            </div>
          </div>
        </div>

        {/* Quick Workout Control Card */}
        <div className="ctp-card rounded-2xl p-5 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Workout Session Recorder
            </span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
              activeSession?.status === 'active'
                ? 'bg-emerald-500/15 text-emerald-300'
                : activeSession?.status === 'paused'
                  ? 'bg-amber-500/15 text-amber-300'
                  : 'bg-slate-700/60 text-slate-400'
            }`}>
              {activeSession ? activeSession.status : 'Idle'}
            </span>
          </div>

          {!activeSession ? (
            <input
              value={sessionTitle}
              onChange={(e) => setSessionTitle(e.target.value)}
              placeholder="Session title (e.g. Morning Track)"
              className="w-full px-3 py-2 rounded-xl bg-[#071026] border border-sky-400/15 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400/50"
            />
          ) : (
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-white truncate">{activeSession.title}</span>
              <span className="font-mono-num text-xl font-bold text-cyan-300">{formatTimer(elapsed)}</span>
            </div>
          )}

          <div className="flex items-center gap-2">
            {!activeSession ? (
              <button
                onClick={handleStart}
                disabled={busy}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-xs font-semibold transition-all cursor-pointer"
              >
                <Play className="w-3.5 h-3.5 fill-current" /> Start Workout
              </button>
            ) : (
              <>
                <button
                  onClick={handlePauseResume}
                  disabled={busy}
                  className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/35 text-amber-200 text-xs font-semibold cursor-pointer"
                >
                  {activeSession.status === 'active' ? (
                    <>
                      <Pause className="w-3.5 h-3.5" /> Pause
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" /> Resume
                    </>
                  )}
                </button>
                <button
                  onClick={handleEnd}
                  disabled={busy}
                  className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/35 text-rose-200 text-xs font-semibold cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5 fill-current" /> End &amp; Save
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* 8 Required Dashboard Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricCard
          title="Heart Rate"
          value={hasLiveOutput ? latest?.heart_rate : null}
          unit="BPM"
          accent="rose"
          icon={<Heart className="w-4 h-4" />}
          subtitle={isDemo ? 'Simulated Pulse/ECG' : 'Pulse / MAX30102 / ECG'}
          sparkData={chartData.map((d) => ({ v: d.hr }))}
          decimals={0}
          offlineText="Connect Wi-Fi / ESP32"
        />
        <MetricCard
          title="SpO2"
          value={hasLiveOutput ? latest?.spo2 : null}
          unit="%"
          accent="cyan"
          icon={<Droplets className="w-4 h-4" />}
          subtitle="MAX30100 / MAX30102"
          sparkData={chartData.map((d) => ({ v: d.spo2 }))}
          decimals={1}
          offlineText="Connect Wi-Fi / ESP32"
        />
        <MetricCard
          title="Breathing Rate"
          value={hasLiveOutput ? latest?.breathing_rate : null}
          unit="br/min"
          accent="blue"
          icon={<Wind className="w-4 h-4" />}
          subtitle="HLK-LD2410B 24GHz Radar"
          sparkData={chartData.map((d) => ({ v: d.br }))}
          decimals={1}
          offlineText="Connect Wi-Fi / ESP32"
        />
        <MetricCard
          title="HRV (RMSSD)"
          value={hasLiveOutput ? latest?.hrv_rmssd : null}
          unit="ms"
          accent="violet"
          icon={<Waves className="w-4 h-4" />}
          subtitle="AD8232 valid R-R intervals"
          decimals={1}
          offlineText="Connect Wi-Fi / ESP32"
        />
        <MetricCard
          title="Movement Intensity"
          value={hasLiveOutput ? latest?.movement_intensity : null}
          unit="/ 100"
          accent="emerald"
          icon={<Zap className="w-4 h-4" />}
          subtitle="MPU6500 6-Axis IMU"
          sparkData={chartData.map((d) => ({ v: d.mov }))}
          decimals={1}
          offlineText="Connect Wi-Fi / ESP32"
        />
        <MetricCard
          title="Ambient Temp"
          value={hasLiveOutput ? latest?.temperature : null}
          unit="°C"
          accent="amber"
          icon={<Thermometer className="w-4 h-4" />}
          subtitle="BMP280 sensor"
          decimals={1}
          offlineText="Connect Wi-Fi / ESP32"
        />
        <MetricCard
          title="Pressure"
          value={hasLiveOutput ? latest?.pressure : null}
          unit="hPa"
          accent="blue"
          icon={<Gauge className="w-4 h-4" />}
          subtitle="BMP280 atmospheric"
          decimals={1}
          offlineText="Connect Wi-Fi / ESP32"
        />
        <MetricCard
          title="Workout Duration"
          value={activeSession ? formatTimer(elapsed) : '00:00:00'}
          accent="cyan"
          icon={<Timer className="w-4 h-4" />}
          subtitle={activeSession ? `Status: ${activeSession.status}` : 'Ready to record'}
        />
      </div>

      {/* Live Charts Row */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        {/* Live ECG Waveform */}
        <div className="ctp-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display font-semibold text-white text-sm flex items-center gap-2">
                <Activity className="w-4 h-4 text-cyan-400" /> Live ECG Waveform
              </h2>
              <p className="text-[11px] text-slate-400">AD8232 module stream &bull; gaps shown when disconnected</p>
            </div>
            <button
              onClick={() => setNav('live')}
              className="text-xs text-cyan-300 hover:underline font-medium cursor-pointer"
            >
              Full screen &rarr;
            </button>
          </div>
          <div className="h-56">
            {chartData.length > 1 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData}>
                  <CartesianGrid stroke="rgba(56,189,248,0.08)" strokeDasharray="3 3" />
                  <XAxis dataKey="t" tick={{ fill: '#64748b', fontSize: 10 }} minTickGap={24} />
                  <YAxis tick={{ fill: '#64748b', fontSize: 10 }} width={34} />
                  <Tooltip
                    contentStyle={{ background: '#071026', border: '1px solid rgba(56,189,248,0.3)', borderRadius: 10, fontSize: 12 }}
                  />
                  <Line
                    type="monotone"
                    dataKey="ecg"
                    stroke="#22d3ee"
                    strokeWidth={2}
                    dot={false}
                    isAnimationActive={false}
                    connectNulls={false}
                    name="ECG (mV)"
                  />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-500 border border-dashed border-slate-700/70 rounded-xl">
                No live ECG samples yet. Connect ESP32 via Wi-Fi or switch to Demo Mode.
              </div>
            )}
          </div>
        </div>

        {/* Heart Rate & Movement Trend */}
        <div className="ctp-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display font-semibold text-white text-sm">
                Heart Rate &amp; Movement Trend
              </h2>
              <p className="text-[11px] text-slate-400">Real-time BPM and IMU intensity correlation</p>
            </div>
          </div>
          <div className="h-56">
            {chartData.length > 1 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData}>
                  <defs>
                    <linearGradient id="hrFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#fb7185" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#fb7185" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="movFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#34d399" stopOpacity={0.28} />
                      <stop offset="95%" stopColor="#34d399" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke="rgba(56,189,248,0.08)" strokeDasharray="3 3" />
                  <XAxis dataKey="t" tick={{ fill: '#64748b', fontSize: 10 }} minTickGap={24} />
                  <YAxis tick={{ fill: '#64748b', fontSize: 10 }} width={34} />
                  <Tooltip
                    contentStyle={{ background: '#071026', border: '1px solid rgba(56,189,248,0.3)', borderRadius: 10, fontSize: 12 }}
                  />
                  <Area type="monotone" dataKey="hr" stroke="#fb7185" fill="url(#hrFill)" strokeWidth={2} isAnimationActive={false} connectNulls={false} name="Heart Rate (BPM)" />
                  <Area type="monotone" dataKey="mov" stroke="#34d399" fill="url(#movFill)" strokeWidth={2} isAnimationActive={false} connectNulls={false} name="Movement (0-100)" />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-500 border border-dashed border-slate-700/70 rounded-xl">
                Awaiting live Wi-Fi / BLE data stream.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Experimental Snapshots */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          onClick={() => setNav('performance')}
          className="ctp-card ctp-card-interactive rounded-2xl p-5 text-left cursor-pointer"
        >
          <div className="text-[11px] uppercase tracking-wider text-cyan-400 font-semibold">
            Experimental Performance Score
          </div>
          <div className="font-mono-num text-3xl font-bold text-white mt-2">
            {analytics?.performance.overall_score != null ? analytics.performance.overall_score.toFixed(1) : '--'}
            <span className="text-sm text-slate-500 font-normal"> / 100</span>
          </div>
          <p className="text-xs text-slate-400 mt-2">
            Combined HR, movement, breathing, HRV &amp; duration model. Not clinically validated.
          </p>
        </button>

        <button
          onClick={() => setNav('fatigue')}
          className="ctp-card ctp-card-interactive rounded-2xl p-5 text-left cursor-pointer"
        >
          <div className="text-[11px] uppercase tracking-wider text-amber-400 font-semibold">
            Fatigue Trend Indicator
          </div>
          <div className="text-xl font-display font-bold text-white mt-2">
            {analytics?.fatigue.label || 'Insufficient Data'}
          </div>
          <p className="text-xs text-slate-400 mt-2">
            Personal baseline comparison. Informational only — does not diagnose fatigue.
          </p>
        </button>

        <button
          onClick={() => setNav('recovery')}
          className="ctp-card ctp-card-interactive rounded-2xl p-5 text-left cursor-pointer"
        >
          <div className="text-[11px] uppercase tracking-wider text-emerald-400 font-semibold">
            Recovery Monitoring
          </div>
          <div className="text-xl font-display font-bold text-white mt-2">
            {analytics?.recovery.trend_status || 'Awaiting Session Data'}
          </div>
          <p className="text-xs text-slate-400 mt-2">
            Resting HR &amp; HRV (RMSSD) trends across recorded sessions.
          </p>
        </button>
      </div>
    </div>
  );
};
