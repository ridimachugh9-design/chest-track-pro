import React, { useEffect, useState } from 'react';
import {
  Bell,
  Bluetooth,
  Cpu,
  FlaskConical,
  Menu,
  Moon,
  Sun,
  User,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';

export const TopBar: React.FC<{ onOpenMenu: () => void }> = ({ onOpenMenu }) => {
  const {
    status,
    ble,
    athletes,
    activeAthlete,
    unreadAlerts,
    setAlertsDrawerOpen,
    setNav,
    switchMode,
    refreshAthletes,
    refreshAnalytics,
    showToast,
    theme,
    toggleTheme,
  } = useApp();

  const [clock, setClock] = useState(() => new Date());
  const [switching, setSwitching] = useState(false);

  useEffect(() => {
    const id = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(id);
  }, []);

  const isDemo = status?.operating_mode === 'demo';
  const wifiEnabled = Boolean(status?.wifi.enabled);
  const wifiLive = Boolean(status?.wifi.enabled && status?.wifi.connected);
  const bleLive = Boolean(ble.status === 'connected' || status?.ble.connected);

  const handleModeClick = async () => {
    setSwitching(true);
    try {
      await switchMode(isDemo ? 'hardware' : 'demo');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Mode switch failed.', 'error');
    } finally {
      setSwitching(false);
    }
  };

  const handleAthleteChange = async (e: React.ChangeEvent<HTMLSelectElement>) => {
    const id = Number(e.target.value);
    if (!id) return;
    try {
      await api.selectActiveAthlete(id);
      await Promise.all([refreshAthletes(), refreshAnalytics()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to switch athlete.', 'error');
    }
  };

  return (
    <header className="sticky top-0 z-30 h-16 px-4 lg:px-6 bg-[#071026]/90 backdrop-blur-md border-b border-sky-400/15 flex items-center justify-between gap-3">
      {/* Left: Mobile toggle + Logo title */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onOpenMenu}
          className="lg:hidden p-2 rounded-lg text-slate-300 hover:text-white hover:bg-white/5"
          aria-label="Open menu"
        >
          <Menu className="w-5 h-5" />
        </button>
        <div className="hidden sm:block truncate">
          <div className="font-display font-bold text-sm tracking-wide text-white flex items-center gap-2">
            CHEST-TRACK <span className="text-cyan-400">PRO</span>
            <span className="hidden xl:inline text-[10px] font-normal tracking-wider text-slate-400 uppercase border-l border-slate-700 pl-2">
              Smart Athlete Performance &amp; Fatigue Monitoring System
            </span>
          </div>
        </div>
      </div>

      {/* Right: Mode Toggle + Connection pills + Athlete + Alerts + Clock */}
      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        {/* Operating Mode Switch */}
        <button
          onClick={handleModeClick}
          disabled={switching}
          title="Switch between Hardware Mode (real ESP32 only) and Demo Mode (simulated data)"
          className={`flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-[11px] font-semibold border transition-all cursor-pointer ${
            isDemo
              ? 'bg-amber-500/15 border-amber-400/40 text-amber-300 hover:bg-amber-500/25'
              : 'bg-cyan-500/15 border-cyan-400/40 text-cyan-300 hover:bg-cyan-500/25'
          }`}
        >
          {isDemo ? <FlaskConical className="w-3.5 h-3.5" /> : <Cpu className="w-3.5 h-3.5" />}
          <span className="hidden sm:inline">{isDemo ? 'DEMO MODE' : 'HARDWARE MODE'}</span>
          <span className="sm:hidden">{isDemo ? 'DEMO' : 'HW'}</span>
        </button>

        {/* Wi-Fi Link Pill */}
        <button
          onClick={() => setNav('wifi')}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-semibold border transition-colors ${
            wifiLive
              ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
              : wifiEnabled
                ? 'bg-amber-500/10 border-amber-400/30 text-amber-300'
                : 'bg-rose-500/15 border-rose-400/40 text-rose-300'
          }`}
        >
          {wifiEnabled ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
          <span className="hidden md:inline">
            {wifiLive ? 'ESP32 Wi-Fi Live' : wifiEnabled ? 'Wi-Fi Ready' : 'Wi-Fi Off'}
          </span>
        </button>

        {/* BLE indicator */}
        <button
          onClick={() => setNav('wifi')}
          className={`hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-[11px] font-medium border ${
            bleLive
              ? 'bg-blue-500/15 border-blue-400/40 text-blue-300'
              : 'bg-slate-800/70 border-slate-700 text-slate-400'
          }`}
        >
          <Bluetooth className="w-3.5 h-3.5" />
          <span>{bleLive ? 'BLE Live' : 'BLE Off'}</span>
        </button>

        {/* Athlete Selector */}
        <div className="hidden sm:flex items-center gap-1.5 bg-[#0C1938] border border-sky-400/15 rounded-full px-2.5 py-1">
          <User className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <select
            value={activeAthlete?.id || ''}
            onChange={handleAthleteChange}
            className="bg-transparent text-xs text-slate-200 focus:outline-none max-w-[130px] cursor-pointer"
          >
            {athletes.map((a) => (
              <option key={a.id} value={a.id} className="bg-[#0B1733] text-slate-100">
                {a.name}
              </option>
            ))}
          </select>
        </div>

        {/* Light / Dark Mode Toggle */}
        <button
          onClick={toggleTheme}
          className="p-2 rounded-full bg-[#0C1938] border border-sky-400/15 text-slate-300 hover:text-cyan-300 hover:border-cyan-400/40 transition-colors cursor-pointer"
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
        >
          {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4 text-sky-600" />}
        </button>

        {/* Alerts Bell */}
        <button
          onClick={() => setAlertsDrawerOpen(true)}
          className="relative p-2 rounded-full bg-[#0C1938] border border-sky-400/15 text-slate-300 hover:text-cyan-300 hover:border-cyan-400/40 transition-colors cursor-pointer"
          aria-label="Open notifications"
        >
          <Bell className="w-4 h-4" />
          {unreadAlerts > 0 && (
            <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-bold flex items-center justify-center">
              {unreadAlerts > 9 ? '9+' : unreadAlerts}
            </span>
          )}
        </button>

        {/* Date / Time */}
        <div className="hidden xl:flex flex-col items-end leading-tight pl-1">
          <span className="font-mono-num text-xs font-semibold text-slate-200">
            {clock.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </span>
          <span className="text-[10px] text-slate-400">
            {clock.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}
          </span>
        </div>
      </div>
    </header>
  );
};
