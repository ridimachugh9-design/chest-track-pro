import type {
  AlertEvent,
  AlertThresholds,
  AnalyticsOverview,
  Athlete,
  DeviceConfig,
  OperatingMode,
  PerformanceWeights,
  RawLogEntry,
  RuntimeStatus,
  WifiProtocol,
  WorkoutSession,
} from '../types';

const BASE = 'https://chest-track-pro.onrender.com';

async function req<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${url}`, {
    headers: { 'Content-Type': 'application/json', ...(init?.headers || {}) },
    ...init,
  });
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      msg = data.detail || data.message || msg;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export const api = {
  // Status & Wi-Fi
  getStatus: () => req<RuntimeStatus>('/api/wifi/status'),
  toggleWifi: (enabled: boolean) =>
    req<RuntimeStatus>('/api/wifi/toggle', {
      method: 'POST',
      body: JSON.stringify({ enabled }),
    }),
  connectWifi: (payload: {
    protocol: WifiProtocol;
    esp32_ip?: string;
    esp32_port: number;
    esp32_data_path: string;
    esp32_ws_url?: string;
    poll_interval_ms: number;
    auto_reconnect: boolean;
  }) =>
    req<{ status: RuntimeStatus; probe: Record<string, unknown> | null }>('/api/wifi/connect', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  disconnectWifi: () => req<RuntimeStatus>('/api/wifi/disconnect', { method: 'POST' }),
  testEsp32Ip: (payload: {
    protocol: WifiProtocol;
    esp32_ip: string;
    esp32_port: number;
    esp32_data_path: string;
    poll_interval_ms: number;
    auto_reconnect: boolean;
  }) =>
    req<{
      reachable: boolean;
      url: string;
      status_code?: number;
      latency_ms?: number;
      valid_json?: boolean;
      sample?: unknown;
      error?: string;
    }>('/api/wifi/test-ip', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  scanSubnet: (payload: {
    subnet_prefix?: string;
    port: number;
    path: string;
    start_host: number;
    end_host: number;
  }) =>
    req<{
      subnet_scanned: string;
      devices_found: Array<{
        ip: string;
        port: number;
        path: string;
        device_id: string;
        sample: Record<string, unknown>;
      }>;
    }>('/api/wifi/scan', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  switchMode: (mode: OperatingMode) =>
    req<RuntimeStatus>('/api/wifi/mode', {
      method: 'POST',
      body: JSON.stringify({ mode }),
    }),
  getRawLog: () => req<RawLogEntry[]>('/api/wifi/raw-log'),

  // Telemetry & BLE relay
  relayBlePacket: (payload: Record<string, unknown>) =>
    req<{ accepted: boolean }>('/api/telemetry/ble', {
      method: 'POST',
      body: JSON.stringify({ ...payload, transport: 'ble' }),
    }),

  // Athletes
  getAthletes: () => req<Athlete[]>('/api/athletes'),
  createAthlete: (payload: Partial<Athlete> & { name: string }) =>
    req<Athlete>('/api/athletes', { method: 'POST', body: JSON.stringify(payload) }),
  updateAthlete: (id: number, payload: Partial<Athlete>) =>
    req<Athlete>(`/api/athletes/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteAthlete: (id: number) =>
    req<{ deleted: boolean }>(`/api/athletes/${id}`, { method: 'DELETE' }),
  selectActiveAthlete: (athlete_id: number) =>
    req<{ active_athlete_id: number }>('/api/athletes/select-active', {
      method: 'POST',
      body: JSON.stringify({ athlete_id }),
    }),
  calibrateBaseline: (athleteId: number, sessionIds: number[]) =>
    req<Athlete>(`/api/athletes/${athleteId}/calibrate-baseline`, {
      method: 'POST',
      body: JSON.stringify({ session_ids: sessionIds }),
    }),

  // Sessions
  getSessions: (athleteId?: number) =>
    req<WorkoutSession[]>(athleteId ? `/api/sessions?athlete_id=${athleteId}` : '/api/sessions'),
  getActiveSession: () => req<WorkoutSession | null>('/api/sessions/active'),
  startSession: (athlete_id: number, title: string, notes?: string) =>
    req<WorkoutSession>('/api/sessions/start', {
      method: 'POST',
      body: JSON.stringify({ athlete_id, title, notes }),
    }),
  pauseSession: (id: number) =>
    req<WorkoutSession>(`/api/sessions/${id}/pause`, { method: 'POST' }),
  resumeSession: (id: number) =>
    req<WorkoutSession>(`/api/sessions/${id}/resume`, { method: 'POST' }),
  endSession: (id: number) =>
    req<WorkoutSession>(`/api/sessions/${id}/end`, { method: 'POST' }),
  deleteSession: (id: number) =>
    req<{ deleted: boolean }>(`/api/sessions/${id}`, { method: 'DELETE' }),
  getSessionSamples: (id: number) => req<Array<Record<string, unknown>>>(`/api/sessions/${id}/samples`),
  csvExportUrl: (id: number) => `/api/sessions/${id}/export/csv`,
  pdfExportUrl: (id: number) => `/api/sessions/${id}/export/pdf`,

  // Analytics
  getAnalyticsOverview: (athleteId?: number) =>
    req<AnalyticsOverview>(
      athleteId ? `/api/analytics/overview?athlete_id=${athleteId}` : '/api/analytics/overview'
    ),
  updateWeights: (payload: PerformanceWeights) =>
    req<PerformanceWeights>('/api/analytics/weights', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  // Alerts
  getAlerts: () => req<AlertEvent[]>('/api/alerts'),
  ackAlert: (id: number) => req<AlertEvent>(`/api/alerts/${id}/ack`, { method: 'POST' }),
  ackAllAlerts: () => req<{ acknowledged_all: boolean }>('/api/alerts/ack-all', { method: 'POST' }),
  clearAlerts: () => req<{ cleared: boolean }>('/api/alerts', { method: 'DELETE' }),
  getThresholds: () => req<AlertThresholds>('/api/alerts/thresholds'),
  updateThresholds: (payload: Partial<AlertThresholds>) =>
    req<AlertThresholds>('/api/alerts/thresholds', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  // Settings & diagnostics
  getDeviceConfig: () => req<DeviceConfig>('/api/settings/device'),
  updateDeviceConfig: (payload: Partial<DeviceConfig>) =>
    req<DeviceConfig>('/api/settings/device', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  getDiagnostics: () => req<Record<string, unknown>>('/api/settings/diagnostics'),
};

export function getDashboardWsUrl(): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws/telemetry`;
}
