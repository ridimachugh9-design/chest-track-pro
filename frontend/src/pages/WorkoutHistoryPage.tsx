import React, { useEffect, useState } from 'react';
import {
  FileDown,
  FileSpreadsheet,
  History,
  Pause,
  Play,
  Square,
  Trash2,
} from 'lucide-react';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';

function fmtDur(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export const WorkoutHistoryPage: React.FC = () => {
  const {
    sessions,
    activeSession,
    activeAthlete,
    athletes,
    refreshSessions,
    refreshAnalytics,
    showToast,
  } = useApp();

  const [title, setTitle] = useState('Track Workout');
  const [notes, setNotes] = useState('');
  const [compareIds, setCompareIds] = useState<number[]>([]);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!activeSession) {
      setElapsed(0);
      return;
    }
    setElapsed(activeSession.duration_seconds);
    if (activeSession.status !== 'active') return;
    const t = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(t);
  }, [activeSession]);

  const athleteName = (id: number) => athletes.find((a) => a.id === id)?.name || `Athlete #${id}`;

  const handleStart = async () => {
    if (!activeAthlete) return;
    await api.startSession(activeAthlete.id, title || 'Workout Session', notes || undefined);
    await refreshSessions();
    setNotes('');
    showToast('Workout started!', 'success');
  };

  const handlePause = async () => {
    if (!activeSession) return;
    await api.pauseSession(activeSession.id);
    await refreshSessions();
  };

  const handleResume = async () => {
    if (!activeSession) return;
    await api.resumeSession(activeSession.id);
    await refreshSessions();
  };

  const handleEnd = async () => {
    if (!activeSession) return;
    await api.endSession(activeSession.id);
    await Promise.all([refreshSessions(), refreshAnalytics()]);
    showToast('Workout saved to database.', 'success');
  };

  const handleDelete = async (id: number) => {
    await api.deleteSession(id);
    setCompareIds((p) => p.filter((x) => x !== id));
    await Promise.all([refreshSessions(), refreshAnalytics()]);
    showToast('Session deleted.', 'info');
  };

  const toggleCompare = (id: number) => {
    setCompareIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 2 ? [...prev, id] : [prev[1], id]
    );
  };

  const compared = sessions.filter((s) => compareIds.includes(s.id));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-2xl font-bold text-white flex items-center gap-2.5">
          <History className="w-6 h-6 text-cyan-400" /> Workout Session Manager &amp; History
        </h1>
        <p className="text-xs text-slate-400 mt-1">
          Record training sessions automatically, compare two sessions side-by-side, and export PDF/CSV reports.
        </p>
      </div>

      {/* Live Session Controller */}
      <div className="ctp-card rounded-2xl p-5 flex flex-col lg:flex-row lg:items-center gap-4">
        <div className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            value={title}
            disabled={Boolean(activeSession)}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Session Title"
            className="px-3.5 py-2.5 rounded-xl bg-[#071026] border border-sky-400/20 text-xs text-white placeholder-slate-500 disabled:opacity-50"
          />
          <input
            value={notes}
            disabled={Boolean(activeSession)}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Optional notes"
            className="px-3.5 py-2.5 rounded-xl bg-[#071026] border border-sky-400/20 text-xs text-white placeholder-slate-500 disabled:opacity-50"
          />
        </div>

        <div className="flex items-center gap-3">
          <div className="font-mono-num text-2xl font-bold text-cyan-300 px-3">
            {fmtDur(activeSession ? elapsed : 0)}
          </div>
          {!activeSession ? (
            <button
              onClick={handleStart}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-xs font-semibold cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 fill-current" /> Start Workout
            </button>
          ) : (
            <>
              {activeSession.status === 'active' ? (
                <button
                  onClick={handlePause}
                  className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-semibold cursor-pointer"
                >
                  <Pause className="w-3.5 h-3.5" /> Pause
                </button>
              ) : (
                <button
                  onClick={handleResume}
                  className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-xs font-semibold cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" /> Resume
                </button>
              )}
              <button
                onClick={handleEnd}
                className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-200 text-xs font-semibold cursor-pointer"
              >
                <Square className="w-3.5 h-3.5 fill-current" /> End &amp; Save
              </button>
            </>
          )}
        </div>
      </div>

      {/* Side-by-Side Comparison */}
      {compared.length === 2 && (
        <div className="ctp-card rounded-2xl p-5 space-y-3 border-cyan-400/35">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-white text-sm">Side-by-Side Session Comparison</h2>
            <button onClick={() => setCompareIds([])} className="text-xs text-slate-400 hover:text-white cursor-pointer">
              Clear comparison
            </button>
          </div>
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="text-slate-400 font-semibold">Metric</div>
            <div className="text-cyan-300 font-semibold truncate">{compared[0].title}</div>
            <div className="text-emerald-300 font-semibold truncate">{compared[1].title}</div>
            {[
              ['Duration', fmtDur(compared[0].duration_seconds), fmtDur(compared[1].duration_seconds)],
              ['Avg HR (BPM)', compared[0].avg_heart_rate ?? '--', compared[1].avg_heart_rate ?? '--'],
              ['Max HR (BPM)', compared[0].max_heart_rate ?? '--', compared[1].max_heart_rate ?? '--'],
              ['Avg SpO2 (%)', compared[0].avg_spo2 ?? '--', compared[1].avg_spo2 ?? '--'],
              ['Avg Breathing', compared[0].avg_breathing_rate ?? '--', compared[1].avg_breathing_rate ?? '--'],
              ['HRV RMSSD (ms)', compared[0].avg_hrv_rmssd ?? '--', compared[1].avg_hrv_rmssd ?? '--'],
              ['Exp. Performance Score', compared[0].performance_score ?? '--', compared[1].performance_score ?? '--'],
              ['Fatigue Trend', compared[0].fatigue_label ?? '--', compared[1].fatigue_label ?? '--'],
            ].map(([label, a, b]) => (
              <React.Fragment key={String(label)}>
                <div className="py-1.5 border-t border-sky-400/10 text-slate-400">{label}</div>
                <div className="py-1.5 border-t border-sky-400/10 font-mono text-white">{a}</div>
                <div className="py-1.5 border-t border-sky-400/10 font-mono text-white">{b}</div>
              </React.Fragment>
            ))}
          </div>
        </div>
      )}

      {/* Sessions Table */}
      <div className="ctp-card rounded-2xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-[#071026] text-slate-400 uppercase tracking-wider text-[10px]">
              <tr>
                <th className="px-4 py-3">Cmp</th>
                <th className="px-4 py-3">Session</th>
                <th className="px-4 py-3">Athlete</th>
                <th className="px-4 py-3">Mode</th>
                <th className="px-4 py-3">Duration</th>
                <th className="px-4 py-3">Avg HR</th>
                <th className="px-4 py-3">SpO2</th>
                <th className="px-4 py-3">Score</th>
                <th className="px-4 py-3">Quality</th>
                <th className="px-4 py-3 text-right">Exports</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-sky-400/10">
              {sessions.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-slate-500">
                    No workout sessions recorded yet.
                  </td>
                </tr>
              ) : (
                sessions.map((s) => (
                  <tr
                    key={s.id}
                    className={`hover:bg-white/[0.02] transition-colors ${
                      compareIds.includes(s.id) ? 'ctp-row-selected' : ''
                    }`}
                  >
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={compareIds.includes(s.id)}
                        onChange={() => toggleCompare(s.id)}
                        className="accent-cyan-400 cursor-pointer"
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-white">{s.title}</div>
                      <div className="text-[10px] text-slate-500">{new Date(s.started_at).toLocaleString()}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-300">{athleteName(s.athlete_id)}</td>
                    <td className="px-4 py-3">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] uppercase font-semibold ${
                        s.source_mode === 'demo' ? 'bg-amber-500/15 text-amber-300' : 'bg-cyan-500/15 text-cyan-300'
                      }`}>
                        {s.source_mode}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-slate-200">{fmtDur(s.duration_seconds)}</td>
                    <td className="px-4 py-3 font-mono text-rose-300">{s.avg_heart_rate ?? '--'}</td>
                    <td className="px-4 py-3 font-mono text-cyan-300">{s.avg_spo2 != null ? `${s.avg_spo2}%` : '--'}</td>
                    <td className="px-4 py-3 font-mono text-white font-semibold">{s.performance_score ?? '--'}</td>
                    <td className="px-4 py-3 uppercase text-[10px] text-slate-400">{s.data_quality_summary || s.status}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <a
                          href={api.pdfExportUrl(s.id)}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded-lg bg-cyan-500/15 text-cyan-300 hover:bg-cyan-500/25"
                          title="Export PDF"
                        >
                          <FileDown className="w-3.5 h-3.5" />
                        </a>
                        <a
                          href={api.csvExportUrl(s.id)}
                          target="_blank"
                          rel="noreferrer"
                          className="p-1.5 rounded-lg bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25"
                          title="Export CSV"
                        >
                          <FileSpreadsheet className="w-3.5 h-3.5" />
                        </a>
                        <button
                          onClick={() => void handleDelete(s.id)}
                          className="p-1.5 rounded-lg bg-white/5 text-slate-400 hover:text-rose-300 hover:bg-rose-500/15 cursor-pointer"
                          title="Delete"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
