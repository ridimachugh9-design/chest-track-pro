import React from 'react';
import {
  Activity,
  BarChart3,
  Bluetooth,
  FileText,
  Gauge,
  HeartPulse,
  History,
  LayoutDashboard,
  Settings,
  User,
  Wifi,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { NavSection } from '../types';

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: React.ReactNode; badge?: string }> = [
  { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
  { id: 'live', label: 'Live Monitoring', icon: <Activity className="w-4 h-4" /> },
  { id: 'wifi', label: 'Wi-Fi & ESP32 Link', icon: <Wifi className="w-4 h-4" />, badge: 'LIVE' },
  { id: 'performance', label: 'Athlete Performance', icon: <Gauge className="w-4 h-4" /> },
  { id: 'fatigue', label: 'Fatigue Analysis', icon: <BarChart3 className="w-4 h-4" /> },
  { id: 'recovery', label: 'Recovery Monitoring', icon: <HeartPulse className="w-4 h-4" /> },
  { id: 'history', label: 'Workout History', icon: <History className="w-4 h-4" /> },
  { id: 'reports', label: 'Reports', icon: <FileText className="w-4 h-4" /> },
  { id: 'profile', label: 'Athlete Profile', icon: <User className="w-4 h-4" /> },
  { id: 'settings', label: 'Device Settings', icon: <Settings className="w-4 h-4" /> },
];

export const Sidebar: React.FC<{ mobileOpen: boolean; onClose: () => void }> = ({
  mobileOpen,
  onClose,
}) => {
  const { nav, setNav, status, ble } = useApp();
  const isDemo = status?.operating_mode === 'demo';
  const wifiConnected = Boolean(status?.wifi.enabled && status?.wifi.connected);
  const wifiEnabled = Boolean(status?.wifi.enabled);

  const handleSelect = (id: NavSection) => {
    setNav(id);
    onClose();
  };

  const inner = (
    <div className="flex flex-col h-full bg-[#071026] border-r border-sky-400/15 w-64 shrink-0 select-none">
      {/* Brand header */}
      <div className="px-5 py-5 border-b border-sky-400/12 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-400 to-blue-600 flex items-center justify-center shadow-lg shadow-cyan-500/25">
            <Activity className="w-5 h-5 text-slate-950 stroke-[2.5]" />
          </div>
          <div>
            <div className="font-display font-bold text-[15px] tracking-wide text-white leading-none">
              CHEST-TRACK <span className="text-cyan-400">PRO</span>
            </div>
            <div className="text-[10px] text-slate-400 tracking-widest uppercase mt-1">
              Multi-Sensor IoT
            </div>
          </div>
        </div>
        <button
          onClick={onClose}
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/5"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Navigation links */}
      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {NAV_ITEMS.map((item) => {
          const active = nav === item.id;
          return (
            <button
              key={item.id}
              onClick={() => handleSelect(item.id)}
              className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all cursor-pointer ${
                active
                  ? 'ctp-nav-active bg-gradient-to-r from-cyan-500/20 to-blue-600/10 text-cyan-300 border border-cyan-400/35 shadow-sm'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-white/5 border border-transparent'
              }`}
            >
              <span className="flex items-center gap-3">
                <span className={`ctp-nav-icon ${active ? 'text-cyan-300' : 'text-slate-500'}`}>{item.icon}</span>
                <span>{item.label}</span>
              </span>
              {item.id === 'wifi' && (
                <span
                  className={`w-2 h-2 rounded-full ${
                    wifiConnected
                      ? 'bg-emerald-400 shadow-[0_0_8px_#34d399]'
                      : wifiEnabled
                        ? 'bg-amber-400'
                        : 'bg-rose-500'
                  }`}
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Bottom hardware status card */}
      <div className="p-3.5 border-t border-sky-400/12 space-y-2.5">
        <button
          onClick={() => handleSelect('wifi')}
          className="w-full text-left rounded-xl p-3 bg-[#0B1733] border border-sky-400/15 hover:border-cyan-400/40 transition-colors"
        >
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="flex items-center gap-1.5 font-medium text-slate-300">
              <Wifi className="w-3.5 h-3.5 text-cyan-400" /> Wi-Fi Link
            </span>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${
                wifiConnected
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : wifiEnabled
                    ? 'bg-amber-500/15 text-amber-300'
                    : 'bg-rose-500/15 text-rose-300'
              }`}
            >
              {wifiConnected ? 'Connected' : wifiEnabled ? 'Waiting' : 'Disabled'}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-medium text-slate-300">
              <Bluetooth className="w-3.5 h-3.5 text-blue-400" /> BLE GATT
            </span>
            <span className="text-[11px] text-slate-400">
              {ble.status === 'connected' ? 'Connected' : status?.ble.connected ? 'Streaming' : 'Idle'}
            </span>
          </div>
        </button>

        <div
          className={`px-3 py-2 rounded-lg text-[11px] font-medium text-center border ${
            isDemo
              ? 'bg-amber-500/10 border-amber-400/30 text-amber-300'
              : 'bg-cyan-500/10 border-cyan-400/25 text-cyan-300'
          }`}
        >
          {isDemo ? 'MODE: DEMO (SIMULATED)' : 'MODE: HARDWARE (REAL ESP32)'}
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:flex h-screen sticky top-0">{inner}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
          <div className="relative z-10 h-full">{inner}</div>
        </div>
      )}
    </>
  );
};
