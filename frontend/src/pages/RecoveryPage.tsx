import React from 'react';
import { CheckCircle2, HeartPulse } from 'lucide-react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DisclaimerBanner } from '../components/DisclaimerBanner';
import { useApp } from '../context/AppContext';

export const RecoveryPage: React.FC = () => {
  const { analytics } = useApp();
  const rec = analytics?.recovery;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-white flex items-center gap-2.5">
          <HeartPulse className="w-6 h-6 text-emerald-400" /> Recovery Monitoring
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Tracks resting heart rate, HRV (RMSSD), and session-to-session trend alignment across workouts.
        </p>
      </div>

      <DisclaimerBanner text="Informational Monitoring Only: CHEST-TRACK PRO displays resting HR and HRV trends derived from prototype sensors. It does NOT provide medical recovery recommendations." />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="ctp-card rounded-2xl p-5">
          <div className="text-[11px] uppercase tracking-wider text-emerald-300 font-semibold">Recovery Index</div>
          <div className="font-mono-num text-3xl font-bold text-white mt-2">
            {rec?.recovery_index != null ? rec.recovery_index.toFixed(1) : '--'}
          </div>
          <div className="text-xs text-slate-400 mt-1">{rec?.trend_status || 'Awaiting data'}</div>
        </div>
        <div className="ctp-card rounded-2xl p-5">
          <div className="text-[11px] uppercase tracking-wider text-rose-300 font-semibold">Latest Resting HR</div>
          <div className="font-mono-num text-3xl font-bold text-white mt-2">
            {rec?.latest_resting_hr != null ? `${rec.latest_resting_hr}` : '--'}
            <span className="text-xs text-slate-400 font-normal"> BPM</span>
          </div>
          <div className="text-xs text-slate-400 mt-1">
            Baseline: {rec?.baseline_resting_hr ?? '--'} BPM
          </div>
        </div>
        <div className="ctp-card rounded-2xl p-5">
          <div className="text-[11px] uppercase tracking-wider text-violet-300 font-semibold">Latest HRV (RMSSD)</div>
          <div className="font-mono-num text-3xl font-bold text-white mt-2">
            {rec?.latest_hrv_rmssd != null ? `${rec.latest_hrv_rmssd}` : '--'}
            <span className="text-xs text-slate-400 font-normal"> ms</span>
          </div>
          <div className="text-xs text-slate-400 mt-1">
            Baseline: {rec?.baseline_hrv_rmssd ?? '--'} ms
          </div>
        </div>
        <div className="ctp-card rounded-2xl p-5">
          <div className="text-[11px] uppercase tracking-wider text-cyan-300 font-semibold">Recorded Sessions</div>
          <div className="font-mono-num text-3xl font-bold text-white mt-2">
            {rec?.history?.length ?? 0}
          </div>
          <div className="text-xs text-slate-400 mt-1">Used for trend comparisons</div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <div className="ctp-card rounded-2xl p-5">
          <h2 className="font-display font-semibold text-white text-sm mb-3">Resting Heart Rate History (BPM)</h2>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={analytics?.session_trends || []}>
                <CartesianGrid stroke="rgba(56,189,248,0.08)" strokeDasharray="3 3" />
                <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 10 }} />
                <YAxis tick={{ fill: '#64748b', fontSize: 10 }} width={32} />
                <Tooltip contentStyle={{ background: '#071026', border: '1px solid rgba(251,113,133,0.4)', borderRadius: 10, fontSize: 12 }} />
                <Line type="monotone" dataKey="resting_hr" stroke="#fb7185" strokeWidth={2.5} dot={{ r: 4 }} name="Resting HR" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="ctp-card rounded-2xl p-5">
          <h2 className="font-display font-semibold text-white text-sm mb-3">HRV (RMSSD) History (ms)</h2>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={analytics?.session_trends || []}>
                <CartesianGrid stroke="rgba(56,189,248,0.08)" strokeDasharray="3 3" />
                <XAxis dataKey="date" tick={{ fill: '#64748b', fontSize: 10 }} />
                <YAxis tick={{ fill: '#64748b', fontSize: 10 }} width={32} />
                <Tooltip contentStyle={{ background: '#071026', border: '1px solid rgba(167,139,250,0.4)', borderRadius: 10, fontSize: 12 }} />
                <Line type="monotone" dataKey="avg_hrv_rmssd" stroke="#a78bfa" strokeWidth={2.5} dot={{ r: 4 }} name="HRV RMSSD" />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Personalized non-medical observations */}
      <div className="ctp-card rounded-2xl p-5 space-y-2.5">
        <h2 className="font-display font-semibold text-white text-base">Session-to-Session Observations</h2>
        {rec?.observations?.map((obs, idx) => (
          <div key={idx} className="flex items-start gap-2.5 text-xs text-slate-300">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>{obs}</span>
          </div>
        ))}
      </div>
    </div>
  );
};
