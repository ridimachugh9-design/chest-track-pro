export type OperatingMode = 'hardware' | 'demo';
export type WifiProtocol = 'http_push' | 'http_pull' | 'ws_client';

export type NavSection =
  | 'overview'
  | 'live'
  | 'wifi'
  | 'performance'
  | 'fatigue'
  | 'recovery'
  | 'history'
  | 'reports'
  | 'profile'
  | 'settings';

export interface TelemetryPacket {
  device_id?: string | null;
  timestamp?: string | null;
  recorded_at: string;
  heart_rate?: number | null;
  spo2?: number | null;
  ecg?: number | null;
  hrv_rmssd?: number | null;
  breathing_rate?: number | null;
  temperature?: number | null;
  pressure?: number | null;
  accel_x?: number | null;
  accel_y?: number | null;
  accel_z?: number | null;
  gyro_x?: number | null;
  gyro_y?: number | null;
  gyro_z?: number | null;
  movement_intensity?: number | null;
  battery_percentage?: number | null;
  signal_quality?: string | null;
  presence_detected?: boolean | null;
  transport?: string;
  source_mode?: OperatingMode;
  simulated?: boolean;
  source_ip?: string | null;
  gap?: boolean;
}

export interface ServerIpEntry {
  ip: string;
  role: string;
}

export interface RuntimeStatus {
  operating_mode: OperatingMode;
  active_athlete_id: number | null;
  active_session_id: number | null;
  wifi: {
    enabled: boolean;
    protocol: WifiProtocol;
    status: string;
    connected: boolean;
    esp32_ip: string;
    esp32_port: number;
    esp32_data_path: string;
    esp32_ws_url: string;
    last_source_ip: string | null;
    poll_interval_ms: number;
    auto_reconnect: boolean;
    last_packet_at: string | null;
    seconds_since_last_packet: number | null;
    latency_ms: number | null;
    last_error: string | null;
    reconnect_attempts: number;
    server_ips: ServerIpEntry[];
    ingest_http_url: string;
    ingest_ws_url: string;
  };
  ble: {
    connected: boolean;
    last_packet_at: string | null;
    seconds_since_last_packet: number | null;
  };
  device: {
    connected: boolean;
    last_device_id: string | null;
    last_packet_at: string | null;
    packets_received: number;
    packets_rejected: number;
    packets_dropped_wifi_off: number;
    timeout_seconds: number;
  };
  ws_clients: number;
}

export interface RawLogEntry {
  received_at: string;
  transport: string;
  source_ip?: string | null;
  device_id?: string | null;
  payload: Record<string, unknown>;
}

export interface Athlete {
  id: number;
  name: string;
  age: number | null;
  sport: string | null;
  gender: string | null;
  height_cm: number | null;
  weight_kg: number | null;
  experience_level: string | null;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  baseline_resting_hr: number | null;
  baseline_hrv_rmssd: number | null;
  baseline_breathing_rate: number | null;
  baseline_spo2: number | null;
  baseline_movement_intensity: number | null;
  baseline_sessions_count: number;
  baseline_updated_at: string | null;
}

export interface WorkoutSession {
  id: number;
  athlete_id: number;
  title: string;
  source_mode: OperatingMode;
  status: 'active' | 'paused' | 'completed';
  device_id: string | null;
  started_at: string;
  paused_at: string | null;
  ended_at: string | null;
  total_paused_seconds: number;
  duration_seconds: number;
  sample_count: number;
  avg_heart_rate: number | null;
  max_heart_rate: number | null;
  min_heart_rate: number | null;
  resting_heart_rate_est: number | null;
  avg_spo2: number | null;
  min_spo2: number | null;
  avg_breathing_rate: number | null;
  avg_hrv_rmssd: number | null;
  avg_movement_intensity: number | null;
  max_movement_intensity: number | null;
  avg_temperature: number | null;
  avg_pressure: number | null;
  performance_score: number | null;
  performance_breakdown: Record<string, unknown> | null;
  fatigue_index: number | null;
  fatigue_label: string | null;
  recovery_index: number | null;
  data_quality_summary: string | null;
  good_quality_ratio: number | null;
  notes: string | null;
}

export interface AlertEvent {
  id: number;
  athlete_id: number | null;
  session_id: number | null;
  category: string;
  severity: 'info' | 'warning' | 'high';
  title: string;
  message: string;
  metric_name: string | null;
  metric_value: number | null;
  threshold_value: number | null;
  source_mode: OperatingMode;
  acknowledged: boolean;
  created_at: string;
}

export interface DeviceConfig {
  id: number;
  device_name: string;
  operating_mode: OperatingMode;
  wifi_enabled: boolean;
  wifi_protocol: WifiProtocol;
  esp32_ip: string | null;
  esp32_port: number;
  esp32_data_path: string;
  esp32_ws_url: string | null;
  auto_reconnect: boolean;
  poll_interval_ms: number;
  api_endpoint: string;
  connection_timeout_seconds: number;
  ble_service_uuid: string;
  ble_characteristic_uuid: string;
  sensors_enabled: Record<string, boolean>;
  export_include_raw: boolean;
  export_include_disclaimer: boolean;
  updated_at: string;
}

export interface AlertThresholds {
  id: number;
  max_heart_rate: number;
  min_heart_rate: number;
  min_spo2: number;
  max_breathing_rate: number;
  min_breathing_rate: number;
  low_battery_pct: number;
  max_temperature_c: number;
  alert_on_disconnect: boolean;
  alert_on_poor_signal: boolean;
  browser_notifications_enabled: boolean;
  cooldown_seconds: number;
  updated_at: string;
}

export interface PerformanceWeights {
  heart_rate_weight: number;
  movement_weight: number;
  breathing_weight: number;
  hrv_weight: number;
  duration_weight: number;
}

export interface AnalyticsOverview {
  mode: OperatingMode;
  athlete_id: number | null;
  athlete_name: string | null;
  performance: {
    overall_score: number | null;
    components: Record<
      string,
      { score: number; weight: number; value: number; unit: string; explanation: string }
    >;
    active_weight_sum: number;
    experimental_notice: string;
  };
  fatigue: {
    fatigue_index: number | null;
    label: string;
    has_baseline: boolean;
    deviations: Array<{ metric: string; current: number; baseline: number; delta_pct: number; unit: string }>;
    observations: string[];
    warnings: string[];
    disclaimer: string;
  };
  recovery: {
    recovery_index: number | null;
    trend_status: string;
    baseline_resting_hr: number | null;
    baseline_hrv_rmssd: number | null;
    latest_resting_hr: number | null;
    latest_hrv_rmssd: number | null;
    history: Array<{
      session_id: number;
      title: string;
      date: string;
      source_mode: string;
      resting_hr: number | null;
      avg_hr: number | null;
      hrv_rmssd: number | null;
      movement_intensity: number | null;
      performance_score: number | null;
      fatigue_index: number | null;
      recovery_index: number | null;
    }>;
    observations: string[];
    disclaimer: string;
  };
  weights: PerformanceWeights;
  session_trends: Array<{
    id: number;
    title: string;
    date: string;
    source_mode: string;
    performance_score: number | null;
    fatigue_index: number | null;
    recovery_index: number | null;
    avg_heart_rate: number | null;
    avg_hrv_rmssd: number | null;
    resting_hr: number | null;
    avg_movement_intensity: number | null;
    avg_breathing_rate: number | null;
  }>;
}

export interface BleClientState {
  supported: boolean;
  status: 'disconnected' | 'scanning' | 'connecting' | 'connected' | 'error';
  deviceName: string | null;
  deviceId: string | null;
  error: string | null;
  lastReceivedAt: string | null;
  packetCount: number;
  lastPayload: Record<string, unknown> | null;
}
