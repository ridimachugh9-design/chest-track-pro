import React, { useState } from 'react';
import { AlertTriangle, BarChart3, CheckCircle2, Target } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../api/client';
import { DisclaimerBanner } from '../components/DisclaimerBanner';
import { useApp } from '../context/AppContext';

export const FatiguePage: React.FC = () => {
  const { analytics, activeAthlete, sessions, refreshAthletes, refreshAnalytics, showToast } = useApp();
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [calibrating, setCalibrating] = useState(false);

  const fatigue = analytics?.fatigue;
  const completedSessions = sessions.filter(
    (s) => s.status === 'completed' && (!activeAthlete || s.athlete_id === activeAthlete.id)
  );

  const toggleId = (id: number) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const handleCalibrate = async () => {
    if (!activeAthlete) return;
    setCalibrating(true);
    try {
      await api.calibrateBaseline(activeAthlete.id, selectedIds);
      await Promise.all([refreshAthletes(), refreshAnalytics()]);
      showToast('Personal baseline updated from recorded sessions.', 'success');
      setSelectedIds([]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Baseline calibration failed.', 'error');
    } finally {
      setCalibrating(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-white flex items-center gap-2.5">
          <BarChart3 className="w-6 h-6 text-amber-400" /> Fatigue Trend Indicator
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Compares current multi-sensor readings against the athlete&apos;s personal baseline established from recorded sessions.
        </p>
      </div>

      <DisclaimerBanner text="Experimental Trend Indicator: This module highlights directional differences relative to a personal baseline using prototype sensors. It does NOT diagnose fatigue or make medical conclusions." />

      {/* Warnings if signal poor or baseline missing */}
      {fatigue?.warnings?.map((w, i) => (
        <div
          key={i}
          className="rounded-xl bg-rose-500/10 border border-rose-400/35 px-4 py-2.5 text-xs text-rose-200 flex items-center gap-2"
        >
          <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
          {w}
        </div>
      ))}

      {/* Top Row: Indicator + Baseline Deviations */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="ctp-card rounded-2xl p-6 flex flex-col justify-between bg-telemetry-grid">
          <div className="text-xs uppercase tracking-widest text-amber-300 font-semibold">
            Current Trend Status
          </div>
          <div className="my-4">
            <div className="font-mono-num text-5xl font-bold text-white">
              {fatigue?.fatigue_index != null ? fatigue.fatigue_index.toFixed(1) : '--'}
            </div>
            <div className="text-sm font-display font-semibold text-amber-300 mt-1">
              {fatigue?.label || 'Insufficient Data'}
            </div>
          </div>
          <div className="text-[11px] text-slate-400">
            Baseline sessions: {activeAthlete?.baseline_sessions_count ?? 0} &bull;{' '}
            {activeAthlete?.baseline_updated_at
              ? `Updated ${new Date(activeAthlete.baseline_updated_at).toLocaleDateString()}`
              : 'Not calibrated'}
          </div>
        </div>

        <div className="lg:col-span-2 ctp-card rounded-2xl p-5 space-y-3">
          <h2 className="font-display font-semibold text-white text-base">Personal Baseline Comparison</h2>
          {fatigue?.deviations?.length ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {fatigue.deviations.map((d) => (
                <div key={d.metric} className="rounded-xl bg-[#071026] border border-sky-400/15 p-3.5">
                  <div className="text-[11px] text-slate-400">{d.metric}</div>
                  <div className="font-mono-num text-2xl font-bold text-white mt-1">
                    {d.current} <span className="text-xs text-slate-400 font-normal">{d.unit}</span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] mt-1.5">
                    <span className="text-slate-500">Base: {d.baseline}</span>
                    <span className={`font-mono font-semibold ${d.delta_pct > 10 ? 'text-amber-300' : 'text-emerald-300'}`}>
                      {d.delta_pct > 0 ? `+${d.delta_pct}%` : `${d.delta_pct}%`}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="py-8 text-center text-xs text-slate-500 border border-dashed border-slate-700 rounded-xl">
              Connect live ESP32 data or switch to Demo Mode to compare current readings against personal baseline.
            </div>
          )}

          <div className="space-y-1.5 pt-2">
            {fatigue?.observations?.map((obs, i) => (
              <div key={i} className="text-xs text-slate-300 flex items-start gap-2">
                <CheckCircle2 className="w-3.5 h-3.5 text-cyan-400 shrink-0 mt-0.5" />
                <span>{obs}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Historical Fatigue Trend + Baseline Calibration */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="xl:col-span-2 ctp-card rounded-2xl p-5">
          <h2 className="font-display font-semibold text-white text-base mb-3">
            Historical Fatigue Strain Trend
          </h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={analytics?.session_trends || []}>
                <defs>
                  <linearGradient id="fatFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#fbbf24" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#fbbf24" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(56,189,248,0.08)" strokeDasharray="3 3" />
                <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 10 }} />
                <YAxis domain={[0, 100]} tick={{ fill: '#64748b', fontSize: 10 }} width={32} />
                <Tooltip contentStyle={{ background: '#071026', border: '1px solid rgba(251,191,36,0.4)', borderRadius: 10, fontSize: 12 }} />
                <Area type="monotone" dataKey="fatigue_index" stroke="#fbbf24" fill="url(#fatFill)" strokeWidth={2.5} name="Fatigue Trend Index" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="ctp-card rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2 text-white font-display font-semibold text-base">
            <Target className="w-4 h-4 text-cyan-400" /> Calibrate Personal Baseline
          </div>
          <p className="text-[11px] text-slate-400">
            Select recorded sessions (or leave empty to use all completed sessions for {activeAthlete?.name}).
          </p>
          <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
            {completedSessions.length === 0 ? (
              <div className="text-xs text-slate-500 py-4 text-center">No completed sessions yet.</div>
            ) : (
              completedSessions.map((s) => (
                <label
                  key={s.id}
                  className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-[#071026] border border-sky-400/12 text-xs cursor-pointer hover:border-cyan-400/35 ${
                    selectedIds.includes(s.id) ? 'ctp-row-selected' : ''
                  }`}
                >
                  <span className="flex items-center gap-2 truncate">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(s.id)}
                      onChange={() => toggleId(s.id)}
                      className="accent-cyan-400"
                    />
                    <span className="text-slate-200 truncate">{s.title}</span>
                  </span>
                  <span className="text-[10px] text-slate-500 shrink-0">
                    {new Date(s.started_at).toLocaleDateString()}
                  </span>
                </label>
              ))
            )}
          </div>
          <button
            onClick={handleCalibrate}
            disabled={calibrating || completedSessions.length === 0}
            className="w-full py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
          >
            {calibrating
              ? 'Calibrating...'
              : selectedIds.length > 0
                ? `Calibrate from ${selectedIds.length} Selected`
                : 'Calibrate from All Completed Sessions'}
          </button>
        </div>
      </div>
    </div>
  );
};
