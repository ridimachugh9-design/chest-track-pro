import React, { useEffect, useState } from 'react';
import { Gauge, Save } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '../api/client';
import { DisclaimerBanner } from '../components/DisclaimerBanner';
import { useApp } from '../context/AppContext';
import type { PerformanceWeights } from '../types';

export const PerformancePage: React.FC = () => {
  const { analytics, refreshAnalytics, showToast } = useApp();
  const [weights, setWeights] = useState<PerformanceWeights>({
    heart_rate_weight: 0.3,
    movement_weight: 0.25,
    breathing_weight: 0.2,
    hrv_weight: 0.15,
    duration_weight: 0.1,
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (analytics?.weights) setWeights(analytics.weights);
  }, [analytics?.weights]);

  const perf = analytics?.performance;
  const components = perf ? Object.entries(perf.components) : [];
  const totalWeight =
    weights.heart_rate_weight +
    weights.movement_weight +
    weights.breathing_weight +
    weights.hrv_weight +
    weights.duration_weight;

  const handleSaveWeights = async () => {
    setSaving(true);
    try {
      await api.updateWeights(weights);
      await refreshAnalytics();
      showToast('Performance score weights updated.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save weights.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-white flex items-center gap-2.5">
          <Gauge className="w-6 h-6 text-cyan-400" /> Athlete Performance Score
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Explainable, weighted multi-sensor training score combining heart rate, movement, breathing, HRV, and duration.
        </p>
      </div>

      <DisclaimerBanner text="Experimental Training Score: This 0–100 index is calculated from prototype multi-sensor inputs using configurable weights. It is NOT a clinically validated fitness measurement." />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        {/* Overall Gauge Card */}
        <div className="ctp-card rounded-2xl p-6 flex flex-col items-center justify-center text-center bg-telemetry-grid">
          <div className="text-xs uppercase tracking-widest text-cyan-300 font-semibold">
            Overall Experimental Score
          </div>
          <div className="relative mt-4 w-44 h-44 rounded-full border-8 border-slate-800 flex items-center justify-center">
            <div
              className="absolute inset-0 rounded-full"
              style={{
                background: `conic-gradient(#06b6d4 ${(perf?.overall_score ?? 0) * 3.6}deg, rgba(15,23,42,0.5) 0deg)`,
                mask: 'radial-gradient(farthest-side, transparent calc(100% - 10px), #000 0)',
                WebkitMask: 'radial-gradient(farthest-side, transparent calc(100% - 10px), #000 0)',
              }}
            />
            <div>
              <div className="font-mono-num text-5xl font-bold text-white">
                {perf?.overall_score != null ? perf.overall_score.toFixed(0) : '--'}
              </div>
              <div className="text-xs text-slate-400 mt-1">out of 100</div>
            </div>
          </div>
          <div className="text-xs text-slate-400 mt-4">
            Athlete: <span className="text-white font-semibold">{analytics?.athlete_name || 'N/A'}</span>
          </div>
        </div>

        {/* Component Breakdown */}
        <div className="xl:col-span-2 ctp-card rounded-2xl p-5 space-y-4">
          <h2 className="font-display font-semibold text-white text-base">Component Analysis Breakdown</h2>
          {components.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500 border border-dashed border-slate-700 rounded-xl">
              No sensor metrics available yet. Connect ESP32 via Wi-Fi or run Demo Mode to compute the score.
            </div>
          ) : (
            <div className="space-y-3">
              {components.map(([key, c]) => (
                <div key={key} className="rounded-xl bg-[#071026] border border-sky-400/12 p-3.5">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-semibold text-white capitalize">
                      {key.replace('_', ' ')}{' '}
                      <span className="text-slate-500 font-normal">
                        ({c.value} {c.unit} &bull; weight {(c.weight * 100).toFixed(0)}%)
                      </span>
                    </span>
                    <span className="font-mono-num font-bold text-cyan-300">{c.score.toFixed(1)} / 100</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-blue-500"
                      style={{ width: `${Math.min(100, Math.max(0, c.score))}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1.5">{c.explanation}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Configurable Weights + Session Comparison Charts */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="ctp-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-semibold text-white text-base">Algorithm Weights</h2>
            <span className="text-[11px] font-mono text-cyan-300">Sum: {totalWeight.toFixed(2)}</span>
          </div>
          {(
            [
              ['heart_rate_weight', 'Heart Rate'],
              ['movement_weight', 'Movement (IMU)'],
              ['breathing_weight', 'Breathing Rate'],
              ['hrv_weight', 'HRV (RMSSD)'],
              ['duration_weight', 'Workout Duration'],
            ] as Array<[keyof PerformanceWeights, string]>
          ).map(([field, label]) => (
            <div key={field}>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-300">{label}</span>
                <span className="font-mono text-cyan-300">{(weights[field] * 100).toFixed(0)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={0.6}
                step={0.05}
                value={weights[field]}
                onChange={(e) => setWeights((prev) => ({ ...prev, [field]: Number(e.target.value) }))}
                className="w-full accent-cyan-400 cursor-pointer"
              />
            </div>
          ))}
          <button
            onClick={handleSaveWeights}
            disabled={saving}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-xs font-semibold cursor-pointer"
          >
            <Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save & Recalculate'}
          </button>
        </div>

        <div className="xl:col-span-2 grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="ctp-card rounded-2xl p-5">
            <h3 className="font-display font-semibold text-white text-sm mb-3">Performance Trend Across Sessions</h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={analytics?.session_trends || []}>
                  <CartesianGrid stroke="rgba(56,189,248,0.08)" strokeDasharray="3 3" />
                  <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 10 }} />
                  <YAxis domain={[0, 100]} tick={{ fill: '#64748b', fontSize: 10 }} width={32} />
                  <Tooltip contentStyle={{ background: '#071026', border: '1px solid rgba(34,211,238,0.35)', borderRadius: 10, fontSize: 12 }} />
                  <Line type="monotone" dataKey="performance_score" stroke="#22d3ee" strokeWidth={2.5} dot={{ r: 4 }} name="Score" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="ctp-card rounded-2xl p-5">
            <h3 className="font-display font-semibold text-white text-sm mb-3">Session Avg HR vs Movement</h3>
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={analytics?.session_trends || []}>
                  <CartesianGrid stroke="rgba(56,189,248,0.08)" strokeDasharray="3 3" />
                  <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 10 }} />
                  <YAxis tick={{ fill: '#64748b', fontSize: 10 }} width={32} />
                  <Tooltip contentStyle={{ background: '#071026', border: '1px solid rgba(56,189,248,0.35)', borderRadius: 10, fontSize: 12 }} />
                  <Bar dataKey="avg_heart_rate" fill="#fb7185" radius={[6, 6, 0, 0]} name="Avg HR" />
                  <Bar dataKey="avg_movement_intensity" fill="#34d399" radius={[6, 6, 0, 0]} name="Movement" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
