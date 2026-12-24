import React from 'react';
import { AlertTriangle, CheckCheck, Info, ShieldAlert, Trash2, X } from 'lucide-react';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';

export const NotificationDrawer: React.FC = () => {
  const { alerts, alertsDrawerOpen, setAlertsDrawerOpen, refreshAlerts, showToast } = useApp();

  if (!alertsDrawerOpen) return null;

  const handleAck = async (id: number) => {
    await api.ackAlert(id);
    await refreshAlerts();
  };

  const handleAckAll = async () => {
    await api.ackAllAlerts();
    await refreshAlerts();
    showToast('All alerts acknowledged.', 'success');
  };

  const handleClear = async () => {
    await api.clearAlerts();
    await refreshAlerts();
    showToast('Alert history cleared.', 'info');
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/60 backdrop-blur-sm"
        onClick={() => setAlertsDrawerOpen(false)}
      />
      <aside className="relative z-10 w-full max-w-md h-full bg-[#071026] border-l border-sky-400/20 flex flex-col shadow-2xl">
        <div className="px-5 py-4 border-b border-sky-400/15 flex items-center justify-between">
          <div>
            <h2 className="font-display font-bold text-white text-base">Live Alert Feed</h2>
            <p className="text-[11px] text-slate-400">
              Prototype threshold alerts — not medical emergency notifications.
            </p>
          </div>
          <button
            onClick={() => setAlertsDrawerOpen(false)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-4 py-2.5 border-b border-sky-400/10 flex items-center gap-2">
          <button
            onClick={handleAckAll}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-cyan-500/15 text-cyan-300 hover:bg-cyan-500/25 transition-colors"
          >
            <CheckCheck className="w-3.5 h-3.5" /> Mark all read
          </button>
          <button
            onClick={handleClear}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white/5 text-slate-300 hover:bg-rose-500/20 hover:text-rose-300 transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
          {alerts.length === 0 ? (
            <div className="text-center py-14 text-slate-500 text-sm">
              No alerts recorded yet. Threshold crossings, disconnects, or poor signal warnings appear here.
            </div>
          ) : (
            alerts.map((a) => {
              const sevStyle =
                a.severity === 'high'
                  ? 'border-rose-500/40 bg-rose-500/10'
                  : a.severity === 'warning'
                    ? 'border-amber-500/35 bg-amber-500/10'
                    : 'border-sky-400/25 bg-sky-500/10';
              const icon =
                a.severity === 'high' ? (
                  <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                ) : a.severity === 'warning' ? (
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                ) : (
                  <Info className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                );
              return (
                <div
                  key={a.id}
                  className={`rounded-xl border p-3.5 transition-opacity ${sevStyle} ${
                    a.acknowledged ? 'opacity-60' : 'opacity-100'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    {icon}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-white">{a.title}</span>
                        <span className="text-[10px] uppercase px-1.5 py-0.5 rounded bg-black/30 text-slate-300">
                          {a.source_mode}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">{a.message}</p>
                      <div className="flex items-center justify-between mt-2 text-[10px] text-slate-400">
                        <span>{new Date(a.created_at).toLocaleString()}</span>
                        {!a.acknowledged && (
                          <button
                            onClick={() => handleAck(a.id)}
                            className="text-cyan-300 hover:underline font-medium"
                          >
                            Acknowledge
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
};
