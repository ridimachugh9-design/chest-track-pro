import React, { useEffect, useState } from 'react';
import {
  Bluetooth,
  BluetoothConnected,
  CheckCircle2,
  Copy,
  Loader2,
  Power,
  Radar,
  RefreshCw,
  Server,
  Unplug,
  Wifi,
  WifiOff,
  AlertTriangle,
  Send,
} from 'lucide-react';
import { api } from '../api/client';
import { useApp } from '../context/AppContext';
import type { WifiProtocol } from '../types';

export const ConnectivityPage: React.FC = () => {
  const {
    status,
    rawLog,
    deviceConfig,
    ble,
    toggleWifi,
    connectBle,
    reconnectBle,
    disconnectBle,
    refreshAll,
    showToast,
  } = useApp();

  const [protocol, setProtocol] = useState<WifiProtocol>('http_pull');
  const [espIp, setEspIp] = useState('');
  const [espPort, setEspPort] = useState(80);
  const [espPath, setEspPath] = useState('/data');
  const [espWsUrl, setEspWsUrl] = useState('');
  const [pollMs, setPollMs] = useState(1000);
  const [autoReconnect, setAutoReconnect] = useState(true);

  const [subnetPrefix, setSubnetPrefix] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanResults, setScanResults] = useState<
    Array<{ ip: string; port: number; path: string; device_id: string; sample: Record<string, unknown> }>
  >([]);

  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);

  // BLE configurable UUIDs
  const [bleServiceUuid, setBleServiceUuid] = useState('4fafc201-1fb5-459e-8fcc-c5c9c331914b');
  const [bleCharUuid, setBleCharUuid] = useState('beb5483e-36e1-4688-b7f5-ea07361b26a8');

  useEffect(() => {
    if (deviceConfig) {
      setProtocol(deviceConfig.wifi_protocol || 'http_push');
      setEspIp(deviceConfig.esp32_ip || '');
      setEspPort(deviceConfig.esp32_port || 80);
      setEspPath(deviceConfig.esp32_data_path || '/data');
      setEspWsUrl(deviceConfig.esp32_ws_url || '');
      setPollMs(deviceConfig.poll_interval_ms || 1000);
      setAutoReconnect(deviceConfig.auto_reconnect);
      setBleServiceUuid(deviceConfig.ble_service_uuid);
      setBleCharUuid(deviceConfig.ble_characteristic_uuid);
    }
  }, [deviceConfig]);

  useEffect(() => {
    if (!subnetPrefix && status?.wifi.server_ips?.length) {
      const parts = status.wifi.server_ips[0].ip.split('.');
      if (parts.length === 4) setSubnetPrefix(parts.slice(0, 3).join('.'));
    }
  }, [status, subnetPrefix]);

  const wifiEnabled = Boolean(status?.wifi.enabled);
  const wifiConnected = Boolean(status?.wifi.enabled && status?.wifi.connected);

  const copyText = (val: string, label: string) => {
    void navigator.clipboard.writeText(val);
    showToast(`${label} copied to clipboard.`, 'success');
  };

  const handleTestIp = async () => {
    if (!espIp.trim()) {
      showToast('Please enter the ESP32 IP address first.', 'error');
      return;
    }
    setTesting(true);
    setTestResult(null);
    try {
      const res = await api.testEsp32Ip({
        protocol: 'http_pull',
        esp32_ip: espIp.trim(),
        esp32_port: espPort,
        esp32_data_path: espPath,
        poll_interval_ms: pollMs,
        auto_reconnect: autoReconnect,
      });
      if (res.reachable) {
        setTestResult(`REACHABLE (${res.latency_ms} ms) — Valid JSON: ${res.valid_json ? 'YES' : 'NO'} — ${res.url}`);
        showToast('ESP32 responded on Wi-Fi!', 'success');
      } else {
        setTestResult(`UNREACHABLE — ${res.error || `HTTP ${res.status_code}`} (${res.url})`);
        showToast('ESP32 did not respond at that IP.', 'error');
      }
    } catch (err) {
      setTestResult(err instanceof Error ? err.message : 'Test failed.');
    } finally {
      setTesting(false);
    }
  };

  const handleConnectWifi = async () => {
    setConnecting(true);
    try {
      const res = await api.connectWifi({
        protocol,
        esp32_ip: espIp.trim(),
        esp32_port: espPort,
        esp32_data_path: espPath,
        esp32_ws_url: espWsUrl.trim(),
        poll_interval_ms: pollMs,
        auto_reconnect: autoReconnect,
      });
      await refreshAll();
      if (protocol === 'http_push') {
        showToast('Wi-Fi HTTP Push receiver active! Send ESP32 POSTs to the PC URL below.', 'success');
      } else if (res.probe && (res.probe as { reachable?: boolean }).reachable) {
        showToast('Connected to ESP32 over Wi-Fi and receiving live data!', 'success');
      } else if (protocol === 'ws_client') {
        showToast('WebSocket client started — waiting for ESP32 handshake.', 'info');
      } else {
        showToast('Polling started, but ESP32 is not responding yet. Check IP & Wi-Fi.', 'error');
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Connection failed.', 'error');
    } finally {
      setConnecting(false);
    }
  };

  const handleDisconnectWifi = async () => {
    await api.disconnectWifi();
    await refreshAll();
    showToast('Disconnected from ESP32 Wi-Fi stream.', 'info');
  };

  const handleScan = async () => {
    setScanning(true);
    setScanResults([]);
    try {
      const res = await api.scanSubnet({
        subnet_prefix: subnetPrefix.trim() || undefined,
        port: espPort,
        path: espPath,
        start_host: 1,
        end_host: 64,
      });
      setScanResults(res.devices_found);
      showToast(
        res.devices_found.length > 0
          ? `Found ${res.devices_found.length} ESP32 device(s) on ${res.subnet_scanned}`
          : `No ESP32 JSON endpoint found on ${res.subnet_scanned} (ensure ESP32 serves ${espPath})`,
        res.devices_found.length > 0 ? 'success' : 'info'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Scan failed.', 'error');
    } finally {
      setScanning(false);
    }
  };

  const handleSaveBleUuids = async () => {
    try {
      await api.updateDeviceConfig({
        ble_service_uuid: bleServiceUuid.trim(),
        ble_characteristic_uuid: bleCharUuid.trim(),
      });
      showToast('BLE UUID configuration saved.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to save UUIDs.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-white flex items-center gap-2.5">
            <Wifi className="w-6 h-6 text-cyan-400" /> Wi-Fi &amp; ESP32 Connectivity Hub
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Primary Wi-Fi link (IP-based ESP32 data sharing) plus Web Bluetooth (BLE GATT) support.
            Without Wi-Fi/BLE enabled &amp; connected in Hardware Mode, no output is shown.
          </p>
        </div>

        {/* MASTER WI-FI ENABLE / DISABLE SWITCH */}
        <button
          onClick={() => void toggleWifi(!wifiEnabled)}
          className={`flex items-center gap-2.5 px-5 py-2.5 rounded-2xl font-semibold text-sm border transition-all cursor-pointer shrink-0 ${
            wifiEnabled
              ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200 hover:bg-emerald-500/30 shadow-lg shadow-emerald-500/15'
              : 'bg-rose-500/20 border-rose-400/50 text-rose-200 hover:bg-rose-500/30'
          }`}
        >
          <Power className="w-4 h-4" />
          {wifiEnabled ? 'Wi-Fi Enabled (Click to Disable)' : 'Wi-Fi Disabled (Click to Enable)'}
        </button>
      </div>

      {/* Live Status Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="ctp-card rounded-2xl p-4">
          <div className="text-[11px] text-slate-400 uppercase tracking-wider">Wi-Fi State</div>
          <div className={`font-display text-lg font-bold mt-1 flex items-center gap-2 ${
            wifiConnected ? 'text-emerald-300' : wifiEnabled ? 'text-amber-300' : 'text-rose-400'
          }`}>
            {wifiEnabled ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
            {wifiConnected ? 'CONNECTED' : (status?.wifi.status || 'disabled').toUpperCase()}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {status?.wifi.last_source_ip ? `Source IP: ${status.wifi.last_source_ip}` : 'No ESP32 IP linked yet'}
          </div>
        </div>

        <div className="ctp-card rounded-2xl p-4">
          <div className="text-[11px] text-slate-400 uppercase tracking-wider">Packets Received</div>
          <div className="font-mono-num text-2xl font-bold text-cyan-300 mt-1">
            {status?.device.packets_received ?? 0}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Rejected: {status?.device.packets_rejected ?? 0} &bull; Dropped (Wi-Fi Off):{' '}
            {status?.device.packets_dropped_wifi_off ?? 0}
          </div>
        </div>

        <div className="ctp-card rounded-2xl p-4">
          <div className="text-[11px] text-slate-400 uppercase tracking-wider">Last Data Received</div>
          <div className="font-mono-num text-lg font-bold text-white mt-1">
            {status?.wifi.last_packet_at
              ? new Date(status.wifi.last_packet_at).toLocaleTimeString()
              : 'Never'}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {status?.wifi.seconds_since_last_packet != null
              ? `${status.wifi.seconds_since_last_packet}s ago`
              : 'Waiting for ESP32'}
          </div>
        </div>

        <div className="ctp-card rounded-2xl p-4">
          <div className="text-[11px] text-slate-400 uppercase tracking-wider">Active Latency</div>
          <div className="font-mono-num text-2xl font-bold text-sky-300 mt-1">
            {status?.wifi.latency_ms != null ? `${status.wifi.latency_ms} ms` : '--'}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Reconnect tries: {status?.wifi.reconnect_attempts ?? 0}
          </div>
        </div>
      </div>

      {/* Main Wi-Fi Configuration + PC Server Info */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        {/* Left 2 cols: ESP32 Wi-Fi IP Connection Manager */}
        <div className="xl:col-span-2 ctp-card rounded-2xl p-5 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-display font-bold text-white text-base">
                Connect to ESP32 via Wi-Fi IP Address
              </h2>
              <p className="text-xs text-slate-400">
                Choose how your ESP32 and this computer share JSON packets over the same Wi-Fi network.
              </p>
            </div>
          </div>

          {/* Protocol Tabs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {(
              [
                {
                  id: 'http_push',
                  label: 'ESP32 HTTP Push',
                  desc: 'ESP32 POSTs JSON to this PC IP',
                },
                {
                  id: 'http_pull',
                  label: 'ESP32 HTTP Pull',
                  desc: 'System polls http://<ESP32_IP>/data',
                },
                {
                  id: 'ws_client',
                  label: 'ESP32 WebSocket',
                  desc: 'Connects to ws://<ESP32_IP>/ws',
                },
              ] as Array<{ id: WifiProtocol; label: string; desc: string }>
            ).map((opt) => (
              <button
                key={opt.id}
                onClick={() => setProtocol(opt.id)}
                className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                  protocol === opt.id
                    ? 'ctp-tab-active bg-cyan-500/15 border-cyan-400/50 text-white'
                    : 'bg-[#071026] border-sky-400/12 text-slate-400 hover:border-sky-400/30'
                }`}
              >
                <div className="text-xs font-semibold">{opt.label}</div>
                <div className="text-[11px] opacity-75 mt-0.5">{opt.desc}</div>
              </button>
            ))}
          </div>

          {protocol === 'http_push' ? (
            <div className="rounded-xl bg-[#071026] border border-cyan-400/25 p-4 space-y-3">
              <div className="text-xs font-semibold text-cyan-300 flex items-center gap-2">
                <Send className="w-4 h-4" /> Ready to Receive ESP32 Wi-Fi HTTP POST Packets
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                Point your ESP32 firmware to POST JSON sensor readings every 0.5–1s directly to this system&apos;s Wi-Fi IP address:
              </p>
              <div className="flex items-center gap-2">
                <code className="flex-1 px-3 py-2 rounded-lg bg-black/50 border border-slate-700 font-mono text-xs text-emerald-300 truncate">
                  {status?.wifi.ingest_http_url || 'http://127.0.0.1:8000/api/telemetry'}
                </code>
                <button
                  onClick={() =>
                    copyText(status?.wifi.ingest_http_url || 'http://127.0.0.1:8000/api/telemetry', 'HTTP URL')
                  }
                  className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                >
                  <Copy className="w-4 h-4" />
                </button>
              </div>
              <p className="text-[11px] text-slate-400">
                Direct ESP32 WebSocket push URL also active:{' '}
                <code className="text-cyan-300">{status?.wifi.ingest_ws_url}</code>
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-slate-400 uppercase tracking-wider mb-1">
                  ESP32 IP Address
                </label>
                <input
                  value={espIp}
                  onChange={(e) => setEspIp(e.target.value)}
                  placeholder="e.g. 192.168.1.45"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#071026] border border-sky-400/20 text-sm font-mono text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 uppercase tracking-wider mb-1">
                  Port
                </label>
                <input
                  type="number"
                  value={espPort}
                  onChange={(e) => setEspPort(Number(e.target.value) || 80)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#071026] border border-sky-400/20 text-sm font-mono text-white focus:outline-none focus:border-cyan-400"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-400 uppercase tracking-wider mb-1">
                  Endpoint Path
                </label>
                <input
                  value={espPath}
                  onChange={(e) => setEspPath(e.target.value)}
                  placeholder="/data"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#071026] border border-sky-400/20 text-sm font-mono text-white focus:outline-none focus:border-cyan-400"
                />
              </div>
              {protocol === 'ws_client' && (
                <div className="sm:col-span-4">
                  <label className="block text-[11px] text-slate-400 uppercase tracking-wider mb-1">
                    Custom WebSocket URL (optional)
                  </label>
                  <input
                    value={espWsUrl}
                    onChange={(e) => setEspWsUrl(e.target.value)}
                    placeholder={`ws://${espIp || '<ESP32_IP>'}:${espPort}/ws`}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#071026] border border-sky-400/20 text-sm font-mono text-white placeholder-slate-500 focus:outline-none focus:border-cyan-400"
                  />
                </div>
              )}
              <div className="sm:col-span-2">
                <label className="block text-[11px] text-slate-400 uppercase tracking-wider mb-1">
                  Poll Interval (ms)
                </label>
                <input
                  type="number"
                  min={250}
                  step={100}
                  value={pollMs}
                  onChange={(e) => setPollMs(Number(e.target.value) || 1000)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[#071026] border border-sky-400/20 text-sm font-mono text-white focus:outline-none focus:border-cyan-400"
                />
              </div>
              <div className="sm:col-span-2 flex items-end pb-1">
                <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoReconnect}
                    onChange={(e) => setAutoReconnect(e.target.checked)}
                    className="rounded accent-cyan-400"
                  />
                  Auto-reconnect on Wi-Fi drop
                </label>
              </div>
            </div>
          )}

          {status?.wifi.last_error && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-400/35 px-3.5 py-2.5 text-xs text-rose-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
              {status.wifi.last_error}
            </div>
          )}

          {testResult && (
            <div className="rounded-xl bg-[#071026] border border-sky-400/25 px-3.5 py-2.5 text-xs font-mono text-cyan-200">
              {testResult}
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={handleConnectWifi}
              disabled={connecting}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white text-xs font-semibold shadow-lg shadow-cyan-500/20 cursor-pointer"
            >
              {connecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wifi className="w-4 h-4" />}
              {protocol === 'http_push' ? 'Activate Wi-Fi Receiver' : 'Connect to ESP32 IP'}
            </button>
            {protocol === 'http_pull' && (
              <button
                onClick={handleTestIp}
                disabled={testing}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/8 hover:bg-white/15 border border-sky-400/25 text-slate-200 text-xs font-semibold cursor-pointer"
              >
                {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4 text-cyan-400" />}
                Ping / Test IP
              </button>
            )}
            <button
              onClick={handleDisconnectWifi}
              className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-rose-200 text-xs font-semibold cursor-pointer"
            >
              <Unplug className="w-4 h-4" /> Disconnect
            </button>
          </div>
        </div>

        {/* Right col: Host PC Wi-Fi IP & LAN Subnet Scanner */}
        <div className="ctp-card rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2 text-white font-display font-bold text-base">
            <Server className="w-4 h-4 text-cyan-400" /> This System&apos;s Wi-Fi IP
          </div>
          <div className="space-y-2">
            {status?.wifi.server_ips?.length ? (
              status.wifi.server_ips.map((entry) => (
                <div
                  key={entry.ip}
                  className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#071026] border border-sky-400/15"
                >
                  <div>
                    <div className="font-mono text-sm font-bold text-cyan-300">{entry.ip}</div>
                    <div className="text-[10px] text-slate-500 uppercase">{entry.role}</div>
                  </div>
                  <button
                    onClick={() => copyText(entry.ip, 'System IP')}
                    className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            ) : (
              <div className="text-xs text-slate-500">No LAN IPv4 interface detected.</div>
            )}
          </div>

          <hr className="border-sky-400/12" />

          <div>
            <div className="text-xs font-semibold text-white flex items-center gap-1.5 mb-2">
              <Radar className="w-4 h-4 text-cyan-400" /> Scan Local Wi-Fi for ESP32
            </div>
            <div className="flex items-center gap-2">
              <input
                value={subnetPrefix}
                onChange={(e) => setSubnetPrefix(e.target.value)}
                placeholder="e.g. 192.168.1"
                className="flex-1 px-3 py-2 rounded-xl bg-[#071026] border border-sky-400/20 text-xs font-mono text-white focus:outline-none focus:border-cyan-400"
              />
              <button
                onClick={handleScan}
                disabled={scanning}
                className="px-3.5 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-200 text-xs font-semibold cursor-pointer"
              >
                {scanning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Scan'}
              </button>
            </div>
            <p className="text-[10px] text-slate-500 mt-1.5">
              Probes hosts .1–.64 on port {espPort}{espPath} for valid sensor JSON.
            </p>

            {scanResults.length > 0 && (
              <div className="mt-3 space-y-2">
                {scanResults.map((dev) => (
                  <div
                    key={dev.ip}
                    className="flex items-center justify-between px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-400/30"
                  >
                    <div>
                      <div className="font-mono text-xs font-bold text-emerald-300">{dev.ip}</div>
                      <div className="text-[10px] text-slate-300">{dev.device_id}</div>
                    </div>
                    <button
                      onClick={() => {
                        setProtocol('http_pull');
                        setEspIp(dev.ip);
                        setEspPort(dev.port);
                        setEspPath(dev.path);
                      }}
                      className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-emerald-500 text-slate-950 cursor-pointer"
                    >
                      Use IP
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bluetooth Low Energy (Web Bluetooth GATT) Section */}
      <div className="ctp-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-bold text-white text-base flex items-center gap-2">
              {ble.status === 'connected' ? (
                <BluetoothConnected className="w-5 h-5 text-blue-400" />
              ) : (
                <Bluetooth className="w-5 h-5 text-blue-400" />
              )}
              Bluetooth Low Energy (ESP32 BLE GATT)
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Direct browser-to-ESP32 Web Bluetooth connection with configurable Service &amp; Characteristic UUIDs.
            </p>
          </div>
          <span
            className={`px-3 py-1 rounded-full text-xs font-semibold uppercase border ${
              ble.status === 'connected'
                ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                : ble.status === 'scanning' || ble.status === 'connecting'
                  ? 'bg-amber-500/15 border-amber-400/40 text-amber-300'
                  : 'bg-slate-800 border-slate-600 text-slate-300'
            }`}
          >
            {ble.status}
          </span>
        </div>

        {!ble.supported && (
          <div className="rounded-xl bg-amber-500/10 border border-amber-400/35 px-4 py-3 text-xs text-amber-200 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>
              <strong>Web Bluetooth not supported in this browser.</strong> Use Google Chrome or Microsoft Edge on
              desktop/Android over HTTPS or localhost, or use the <strong>Wi-Fi IP Hub</strong> above (works on all browsers &amp; mobile).
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] text-slate-400 uppercase tracking-wider mb-1">
              BLE Service UUID
            </label>
            <input
              value={bleServiceUuid}
              onChange={(e) => setBleServiceUuid(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[#071026] border border-sky-400/20 text-xs font-mono text-white focus:outline-none focus:border-blue-400"
            />
          </div>
          <div>
            <label className="block text-[11px] text-slate-400 uppercase tracking-wider mb-1">
              BLE Characteristic UUID (Notify)
            </label>
            <input
              value={bleCharUuid}
              onChange={(e) => setBleCharUuid(e.target.value)}
              className="w-full px-3.5 py-2 rounded-xl bg-[#071026] border border-sky-400/20 text-xs font-mono text-white focus:outline-none focus:border-blue-400"
            />
          </div>
        </div>

        {ble.error && (
          <div className="rounded-xl bg-rose-500/10 border border-rose-400/35 px-3.5 py-2 text-xs text-rose-200">
            {ble.error}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => void connectBle(bleServiceUuid, bleCharUuid)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer"
          >
            <Bluetooth className="w-4 h-4" /> Scan &amp; Connect BLE
          </button>
          <button
            onClick={() => void reconnectBle()}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/8 hover:bg-white/15 border border-slate-600 text-slate-200 text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Reconnect
          </button>
          <button
            onClick={disconnectBle}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/30 text-rose-200 text-xs font-semibold cursor-pointer"
          >
            Disconnect
          </button>
          <button
            onClick={handleSaveBleUuids}
            className="px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-cyan-300 text-xs font-medium cursor-pointer"
          >
            Save UUIDs
          </button>
          <span className="text-[11px] text-slate-400 ml-auto">
            {ble.deviceName ? `Device: ${ble.deviceName}` : 'No BLE device connected'} &bull; Packets: {ble.packetCount}
          </span>
        </div>
      </div>

      {/* Live Raw JSON Packet Inspector */}
      <div className="ctp-card rounded-2xl p-5">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="font-display font-bold text-white text-base">Live Incoming ESP32 JSON Stream</h2>
            <p className="text-xs text-slate-400">Shows only real hardware packets received over Wi-Fi or BLE.</p>
          </div>
          <span className="text-[11px] font-mono text-cyan-300">{rawLog.length} recent packets</span>
        </div>
        {rawLog.length === 0 ? (
          <div className="text-center py-8 text-xs text-slate-500 border border-dashed border-slate-700 rounded-xl">
            No real ESP32 packets received yet. Once your ESP32 connects over Wi-Fi or BLE, raw validated JSON packets appear here in real time.
          </div>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {[...rawLog].reverse().map((item, idx) => (
              <div
                key={`${item.received_at}-${idx}`}
                className="rounded-xl bg-[#071026] border border-sky-400/15 p-3 font-mono text-[11px]"
              >
                <div className="flex items-center justify-between text-slate-400 mb-1">
                  <span>
                    <span className="text-cyan-400 font-semibold uppercase">{item.transport}</span>
                    {item.source_ip ? ` • ${item.source_ip}` : ''} &bull; {item.device_id}
                  </span>
                  <span>{new Date(item.received_at).toLocaleTimeString()}</span>
                </div>
                <pre className="text-emerald-300 overflow-x-auto whitespace-pre-wrap">
                  {JSON.stringify(item.payload)}
                </pre>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
