import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { api, getDashboardWsUrl } from '../api/client';
import { Esp32BleService, isWebBluetoothSupported } from '../services/bleService';
import type {
  AlertEvent,
  AlertThresholds,
  AnalyticsOverview,
  Athlete,
  BleClientState,
  DeviceConfig,
  NavSection,
  OperatingMode,
  RawLogEntry,
  RuntimeStatus,
  TelemetryPacket,
  WorkoutSession,
} from '../types';

interface AppContextValue {
  nav: NavSection;
  setNav: (s: NavSection) => void;
  wsConnected: boolean;
  status: RuntimeStatus | null;
  latest: TelemetryPacket | null;
  history: TelemetryPacket[];
  rawLog: RawLogEntry[];
  athletes: Athlete[];
  activeAthlete: Athlete | null;
  sessions: WorkoutSession[];
  activeSession: WorkoutSession | null;
  alerts: AlertEvent[];
  unreadAlerts: number;
  thresholds: AlertThresholds | null;
  deviceConfig: DeviceConfig | null;
  analytics: AnalyticsOverview | null;
  ble: BleClientState;
  alertsDrawerOpen: boolean;
  setAlertsDrawerOpen: (v: boolean) => void;
  toast: { message: string; kind: 'info' | 'success' | 'error' } | null;
  showToast: (message: string, kind?: 'info' | 'success' | 'error') => void;
  theme: 'dark' | 'light';
  toggleTheme: () => void;
  /** True only when Demo Mode is active OR real ESP32 Wi-Fi/BLE data is actively flowing */
  hasLiveOutput: boolean;
  /** True when Hardware Mode is active and Wi-Fi is disabled or no ESP32 stream is live */
  wifiGated: boolean;
  switchMode: (mode: OperatingMode) => Promise<void>;
  toggleWifi: (enabled: boolean) => Promise<void>;
  refreshAll: () => Promise<void>;
  refreshSessions: () => Promise<void>;
  refreshAnalytics: () => Promise<void>;
  refreshAthletes: () => Promise<void>;
  refreshAlerts: () => Promise<void>;
  refreshConfig: () => Promise<void>;
  switchAthlete: (id: number) => Promise<void>;
  connectBle: (serviceUuid?: string, charUuid?: string) => Promise<void>;
  reconnectBle: () => Promise<void>;
  disconnectBle: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [nav, setNav] = useState<NavSection>('overview');
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    try {
      return localStorage.getItem('ctp-theme') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });
  const [wsConnected, setWsConnected] = useState(false);
  const [status, setStatus] = useState<RuntimeStatus | null>(null);
  const [latest, setLatest] = useState<TelemetryPacket | null>(null);
  const [history, setHistory] = useState<TelemetryPacket[]>([]);
  const [rawLog, setRawLog] = useState<RawLogEntry[]>([]);
  const [athletes, setAthletes] = useState<Athlete[]>([]);
  const [sessions, setSessions] = useState<WorkoutSession[]>([]);
  const [activeSession, setActiveSession] = useState<WorkoutSession | null>(null);
  const [alerts, setAlerts] = useState<AlertEvent[]>([]);
  const [thresholds, setThresholds] = useState<AlertThresholds | null>(null);
  const [deviceConfig, setDeviceConfig] = useState<DeviceConfig | null>(null);
  const [analytics, setAnalytics] = useState<AnalyticsOverview | null>(null);
  const [alertsDrawerOpen, setAlertsDrawerOpen] = useState(false);
  const [toast, setToast] = useState<{ message: string; kind: 'info' | 'success' | 'error' } | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('light', theme === 'light');
    root.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('ctp-theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const [ble, setBle] = useState<BleClientState>({
    supported: isWebBluetoothSupported(),
    status: 'disconnected',
    deviceName: null,
    deviceId: null,
    error: null,
    lastReceivedAt: null,
    packetCount: 0,
    lastPayload: null,
  });

  const bleServiceRef = useRef<Esp32BleService | null>(null);
  const thresholdsRef = useRef<AlertThresholds | null>(null);
  thresholdsRef.current = thresholds;

  const showToast = useCallback((message: string, kind: 'info' | 'success' | 'error' = 'info') => {
    setToast({ message, kind });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4000);
  }, []);

  const refreshAthletes = useCallback(async () => {
    const data = await api.getAthletes();
    setAthletes(data);
  }, []);

  const refreshSessions = useCallback(async () => {
    const [list, active] = await Promise.all([api.getSessions(), api.getActiveSession()]);
    setSessions(list);
    setActiveSession(active);
  }, []);

  const refreshAlerts = useCallback(async () => {
    const [ev, th] = await Promise.all([api.getAlerts(), api.getThresholds()]);
    setAlerts(ev);
    setThresholds(th);
  }, []);

  const refreshConfig = useCallback(async () => {
    const cfg = await api.getDeviceConfig();
    setDeviceConfig(cfg);
  }, []);

  const refreshAnalytics = useCallback(async () => {
    const data = await api.getAnalyticsOverview();
    setAnalytics(data);
  }, []);

  const refreshAll = useCallback(async () => {
    try {
      const [st] = await Promise.all([
        api.getStatus(),
        refreshAthletes(),
        refreshSessions(),
        refreshAlerts(),
        refreshConfig(),
        refreshAnalytics(),
      ]);
      setStatus(st);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Backend connection error.', 'error');
    }
  }, [refreshAthletes, refreshSessions, refreshAlerts, refreshConfig, refreshAnalytics, showToast]);

  // Initial load + periodic analytics/session duration sync
  useEffect(() => {
    void refreshAll();
    const timer = setInterval(() => {
      void refreshAnalytics().catch(() => {});
      if (status?.active_session_id) {
        void api.getActiveSession().then((s) => setActiveSession(s)).catch(() => {});
      }
    }, 4000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Browser notification helper
  const maybeBrowserNotify = useCallback((ev: AlertEvent) => {
    if (!thresholdsRef.current?.browser_notifications_enabled) return;
    if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
      new Notification(`CHEST-TRACK PRO: ${ev.title}`, { body: ev.message });
    }
  }, []);

  // WebSocket live connection with automatic reconnect
  useEffect(() => {
    let ws: WebSocket | null = null;
    let closed = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      if (closed) return;
      ws = new WebSocket(getDashboardWsUrl());
      ws.onopen = () => {
        setWsConnected(true);
      };
      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'snapshot') {
            if (msg.status) setStatus(msg.status);
            setLatest(msg.latest || null);
            setHistory(Array.isArray(msg.history) ? msg.history : []);
            if (Array.isArray(msg.raw_log)) setRawLog(msg.raw_log);
          } else if (msg.type === 'telemetry') {
            if (msg.status) setStatus(msg.status);
            if (msg.data) {
              setLatest(msg.data);
              setHistory((prev) => [...prev.slice(-119), msg.data]);
            }
            if (msg.raw_entry) {
              setRawLog((prev) => [...prev.slice(-24), msg.raw_entry]);
            }
            if (Array.isArray(msg.alerts) && msg.alerts.length > 0) {
              setAlerts((prev) => [...msg.alerts, ...prev].slice(0, 100));
              msg.alerts.forEach((a: AlertEvent) => maybeBrowserNotify(a));
            }
          } else if (msg.type === 'gap') {
            if (msg.status) setStatus(msg.status);
            setLatest(null);
            if (msg.data) {
              setHistory((prev) => [...prev.slice(-119), msg.data]);
            }
            if (Array.isArray(msg.alerts) && msg.alerts.length > 0) {
              setAlerts((prev) => [...msg.alerts, ...prev].slice(0, 100));
            }
          } else if (msg.type === 'status') {
            if (msg.status) setStatus(msg.status);
          }
        } catch {
          // Ignore malformed WS frame
        }
      };
      ws.onclose = () => {
        setWsConnected(false);
        if (!closed) {
          retryTimer = setTimeout(connect, 2000);
        }
      };
      ws.onerror = () => {
        ws?.close();
      };
    };

    connect();
    return () => {
      closed = true;
      if (retryTimer) clearTimeout(retryTimer);
      ws?.close();
    };
  }, [maybeBrowserNotify]);

  // Initialize Web Bluetooth service instance once
  useEffect(() => {
    bleServiceRef.current = new Esp32BleService(
      (patch) => setBle((prev) => ({ ...prev, ...patch })),
      (pkt) => {
        void api.relayBlePacket(pkt).catch(() => {});
      }
    );
    return () => {
      bleServiceRef.current?.disconnect();
    };
  }, []);

  const switchMode = useCallback(
    async (mode: OperatingMode) => {
      const st = await api.switchMode(mode);
      setStatus(st);
      if (mode === 'hardware' && !st.device.connected) {
        setLatest(null);
        setHistory([]);
      }
      await Promise.all([refreshConfig(), refreshAnalytics()]);
      showToast(
        mode === 'demo'
          ? 'Demo Mode enabled — displaying clearly labeled simulated readings.'
          : 'Hardware Mode enabled — displaying ONLY real ESP32 Wi-Fi/BLE data.',
        'info'
      );
    },
    [refreshConfig, refreshAnalytics, showToast]
  );

  const toggleWifi = useCallback(
    async (enabled: boolean) => {
      const st = await api.toggleWifi(enabled);
      setStatus(st);
      if (!enabled && st.operating_mode === 'hardware' && !st.ble.connected) {
        setLatest(null);
        setHistory([]);
      }
      await refreshConfig();
      showToast(
        enabled
          ? 'Wi-Fi link ENABLED — ready to communicate with ESP32 IP.'
          : 'Wi-Fi link DISABLED — hardware Wi-Fi telemetry blocked until enabled.',
        enabled ? 'success' : 'info'
      );
    },
    [refreshConfig, showToast]
  );

  const connectBle = useCallback(
    async (serviceUuid?: string, charUuid?: string) => {
      const sUuid = serviceUuid || deviceConfig?.ble_service_uuid || '4fafc201-1fb5-459e-8fcc-c5c9c331914b';
      const cUuid = charUuid || deviceConfig?.ble_characteristic_uuid || 'beb5483e-36e1-4688-b7f5-ea07361b26a8';
      await bleServiceRef.current?.connect(sUuid, cUuid, true);
    },
    [deviceConfig]
  );

  const reconnectBle = useCallback(async () => {
    await bleServiceRef.current?.reconnect();
  }, []);

  const disconnectBle = useCallback(() => {
    bleServiceRef.current?.disconnect();
  }, []);

  const switchAthlete = useCallback(async (id: number) => {
    setStatus((prev) => (prev ? { ...prev, active_athlete_id: id } : prev));
    await api.selectActiveAthlete(id);
    void refreshAnalytics().catch(() => {});
  }, [refreshAnalytics]);

  const activeAthlete =
    athletes.find((a) => a.id === status?.active_athlete_id) || null;
  const unreadAlerts = alerts.filter((a) => !a.acknowledged).length;

  const isDemo = status?.operating_mode === 'demo';
  const wifiLive = Boolean(status?.wifi.enabled && status?.wifi.connected);
  const bleLive = Boolean(status?.ble.connected || ble.status === 'connected');
  const hasLiveOutput = isDemo ? latest !== null : (wifiLive || bleLive) && latest !== null;
  const wifiGated = !isDemo && (!status?.wifi.enabled || (!wifiLive && !bleLive));

  return (
    <AppContext.Provider
      value={{
        nav,
        setNav,
        wsConnected,
        status,
        latest,
        history,
        rawLog,
        athletes,
        activeAthlete,
        sessions,
        activeSession,
        alerts,
        unreadAlerts,
        thresholds,
        deviceConfig,
        analytics,
        ble,
        alertsDrawerOpen,
        setAlertsDrawerOpen,
        toast,
        showToast,
        theme,
        toggleTheme,
        hasLiveOutput,
        wifiGated,
        switchMode,
        toggleWifi,
        refreshAll,
        refreshSessions,
        refreshAnalytics,
        refreshAthletes,
        refreshAlerts,
        refreshConfig,
        switchAthlete,
        connectBle,
        reconnectBle,
        disconnectBle,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
