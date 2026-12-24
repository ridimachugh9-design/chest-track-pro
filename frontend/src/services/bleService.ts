import type { BleClientState } from '../types';

/* Minimal Web Bluetooth type shims so TS builds strictly on all environments */
interface BluetoothRemoteGATTCharacteristicLike {
  startNotifications(): Promise<BluetoothRemoteGATTCharacteristicLike>;
  addEventListener(type: 'characteristicvaluechanged', listener: (ev: Event) => void): void;
  value?: DataView;
}
interface BluetoothRemoteGATTServiceLike {
  getCharacteristic(uuid: string): Promise<BluetoothRemoteGATTCharacteristicLike>;
}
interface BluetoothRemoteGATTServerLike {
  connected: boolean;
  connect(): Promise<BluetoothRemoteGATTServerLike>;
  disconnect(): void;
  getPrimaryService(uuid: string): Promise<BluetoothRemoteGATTServiceLike>;
}
interface BluetoothDeviceLike {
  id: string;
  name?: string;
  gatt?: BluetoothRemoteGATTServerLike;
  addEventListener(type: 'gattserverdisconnected', listener: () => void): void;
}
interface NavigatorWithBluetooth extends Navigator {
  bluetooth?: {
    requestDevice(options: {
      acceptAllDevices?: boolean;
      filters?: Array<{ services?: string[]; namePrefix?: string }>;
      optionalServices?: string[];
    }): Promise<BluetoothDeviceLike>;
  };
}

export function isWebBluetoothSupported(): boolean {
  return typeof navigator !== 'undefined' && 'bluetooth' in navigator && !!(navigator as NavigatorWithBluetooth).bluetooth;
}

export class Esp32BleService {
  private device: BluetoothDeviceLike | null = null;
  private char: BluetoothRemoteGATTCharacteristicLike | null = null;
  private decoder = new TextDecoder('utf-8');
  private rxBuffer = '';
  private shouldReconnect = false;
  private serviceUuid = '';
  private charUuid = '';
  private onState: (s: Partial<BleClientState>) => void;
  private onPacket: (pkt: Record<string, unknown>) => void;
  private packetCount = 0;

  constructor(
    onState: (s: Partial<BleClientState>) => void,
    onPacket: (pkt: Record<string, unknown>) => void
  ) {
    this.onState = onState;
    this.onPacket = onPacket;
  }

  async connect(serviceUuid: string, charUuid: string, autoReconnect = true): Promise<void> {
    if (!isWebBluetoothSupported()) {
      this.onState({
        supported: false,
        status: 'error',
        error:
          'Web Bluetooth is not supported in this browser. Use Google Chrome or Microsoft Edge over HTTPS/localhost, or use Wi-Fi mode.',
      });
      return;
    }

    this.serviceUuid = serviceUuid.trim().toLowerCase();
    this.charUuid = charUuid.trim().toLowerCase();
    this.shouldReconnect = autoReconnect;
    this.rxBuffer = '';

    try {
      this.onState({ status: 'scanning', error: null });
      const nav = navigator as NavigatorWithBluetooth;
      const device = await nav.bluetooth!.requestDevice({
        acceptAllDevices: true,
        optionalServices: [this.serviceUuid],
      });
      this.device = device;
      device.addEventListener('gattserverdisconnected', this.handleDisconnect);
      await this.attachGatt();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'BLE connection cancelled or failed.';
      this.onState({ status: 'error', error: msg });
    }
  }

  private async attachGatt(): Promise<void> {
    if (!this.device?.gatt) {
      throw new Error('Selected BLE device does not expose a GATT server.');
    }
    this.onState({ status: 'connecting', deviceName: this.device.name || 'Unnamed BLE Device', deviceId: this.device.id, error: null });
    const server = await this.device.gatt.connect();
    const service = await server.getPrimaryService(this.serviceUuid);
    const char = await service.getCharacteristic(this.charUuid);
    this.char = char;

    char.addEventListener('characteristicvaluechanged', this.handleValueChanged);
    await char.startNotifications();

    this.onState({
      status: 'connected',
      deviceName: this.device.name || 'ESP32 BLE',
      deviceId: this.device.id,
      error: null,
    });
  }

  private handleValueChanged = (event: Event) => {
    const target = event.target as unknown as BluetoothRemoteGATTCharacteristicLike;
    if (!target.value) return;
    const chunk = this.decoder.decode(target.value, { stream: true });
    this.rxBuffer += chunk;

    // Parse complete JSON object(s) whether delivered whole, newline-delimited, or chunked across BLE MTU
    if (this.rxBuffer.includes('\n')) {
      const parts = this.rxBuffer.split('\n');
      this.rxBuffer = parts.pop() || '';
      for (const p of parts) {
        this.tryParseJson(p.trim());
      }
    } else if (this.rxBuffer.trim().startsWith('{') && this.rxBuffer.trim().endsWith('}')) {
      const candidate = this.rxBuffer.trim();
      if (this.tryParseJson(candidate)) {
        this.rxBuffer = '';
      }
    }

    if (this.rxBuffer.length > 4096) {
      this.rxBuffer = '';
    }
  };

  private tryParseJson(text: string): boolean {
    if (!text) return false;
    try {
      const obj = JSON.parse(text);
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        this.packetCount += 1;
        this.onState({
          lastReceivedAt: new Date().toISOString(),
          packetCount: this.packetCount,
          lastPayload: obj as Record<string, unknown>,
        });
        this.onPacket(obj as Record<string, unknown>);
        return true;
      }
    } catch {
      return false;
    }
    return false;
  }

  private handleDisconnect = async () => {
    this.onState({ status: 'disconnected' });
    if (this.shouldReconnect && this.device?.gatt) {
      await new Promise((r) => setTimeout(r, 2000));
      if (!this.shouldReconnect || !this.device) return;
      try {
        await this.attachGatt();
      } catch (err) {
        this.onState({
          status: 'disconnected',
          error: err instanceof Error ? `Reconnect failed: ${err.message}` : 'Reconnect failed.',
        });
      }
    }
  };

  async reconnect(): Promise<void> {
    if (!this.device) {
      await this.connect(this.serviceUuid, this.charUuid, this.shouldReconnect);
      return;
    }
    try {
      await this.attachGatt();
    } catch (err) {
      this.onState({ status: 'error', error: err instanceof Error ? err.message : 'Reconnect failed.' });
    }
  }

  disconnect(): void {
    this.shouldReconnect = false;
    if (this.device?.gatt?.connected) {
      this.device.gatt.disconnect();
    }
    this.char = null;
    this.onState({ status: 'disconnected', error: null });
  }
}
