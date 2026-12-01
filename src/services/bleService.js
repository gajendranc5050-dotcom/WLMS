import { parseTelemetry } from './protocol.js';

/**
 * ESP32 Web Bluetooth Low Energy (BLE GATT) Client
 * Connects directly from compatible desktop/mobile browsers (Chrome/Edge/Android).
 */
export class BleClient {
  constructor() {
    this.device = null;
    this.server = null;
    this.telemetryChar = null;
    this.commandChar = null;
    this.callbacks = {};
    this.decoder = new TextDecoder('utf-8');
    this.encoder = new TextEncoder();
    this.handleNotification = this.handleNotification.bind(this);
    this.handleGattDisconnected = this.handleGattDisconnected.bind(this);
  }

  static isSupported() {
    return typeof navigator !== 'undefined' && 'bluetooth' in navigator;
  }

  handleNotification(event) {
    try {
      const value = event.target.value;
      const text = this.decoder.decode(value);
      const telemetry = parseTelemetry(text);
      this.callbacks.onTelemetry?.(telemetry);
    } catch (err) {
      this.callbacks.onError?.(`BLE telemetry parse error: ${err.message}`);
    }
  }

  handleGattDisconnected() {
    const name = this.device?.name || 'ESP32';
    this.cleanupRefs();
    this.callbacks.onDisconnect?.(`Bluetooth device "${name}" disconnected.`);
  }

  cleanupRefs() {
    if (this.telemetryChar) {
      try {
        this.telemetryChar.removeEventListener('characteristicvaluechanged', this.handleNotification);
      } catch {
        // ignore
      }
    }
    if (this.device) {
      try {
        this.device.removeEventListener('gattserverdisconnected', this.handleGattDisconnected);
      } catch {
        // ignore
      }
    }
    this.telemetryChar = null;
    this.commandChar = null;
    this.server = null;
  }

  async connect(bleConfig, callbacks = {}) {
    if (!BleClient.isSupported()) {
      throw new Error(
        'Web Bluetooth API is unavailable in this browser. Use Chrome or Edge on desktop/Android over HTTPS or localhost.'
      );
    }

    this.disconnect();
    this.callbacks = callbacks;

    const serviceUuid = bleConfig.serviceUuid?.trim().toLowerCase();
    const telemetryUuid = bleConfig.telemetryCharUuid?.trim().toLowerCase();
    const commandUuid = bleConfig.commandCharUuid?.trim().toLowerCase();
    const prefix = bleConfig.deviceNamePrefix?.trim();
    const timeoutMs = Number(bleConfig.timeoutMs) || 8000;

    if (!serviceUuid || !telemetryUuid || !commandUuid) {
      throw new Error('BLE Service and Characteristic UUIDs must be configured.');
    }

    const requestOptions = prefix
      ? { filters: [{ namePrefix: prefix }], optionalServices: [serviceUuid] }
      : { acceptAllDevices: true, optionalServices: [serviceUuid] };

    this.device = await navigator.bluetooth.requestDevice(requestOptions);
    this.device.addEventListener('gattserverdisconnected', this.handleGattDisconnected);

    const connectWithTimeout = Promise.race([
      this.device.gatt.connect(),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error(`BLE GATT connection timed out (${timeoutMs}ms)`)), timeoutMs)
      ),
    ]);

    this.server = await connectWithTimeout;
    const service = await this.server.getPrimaryService(serviceUuid);

    this.telemetryChar = await service.getCharacteristic(telemetryUuid);
    this.commandChar = await service.getCharacteristic(commandUuid);

    if (this.telemetryChar.properties.notify || this.telemetryChar.properties.indicate) {
      await this.telemetryChar.startNotifications();
      this.telemetryChar.addEventListener('characteristicvaluechanged', this.handleNotification);
    }

    if (this.telemetryChar.properties.read) {
      try {
        const initialVal = await this.telemetryChar.readValue();
        const text = this.decoder.decode(initialVal);
        if (text.trim()) {
          this.callbacks.onTelemetry?.(parseTelemetry(text));
        }
      } catch {
        // Initial read optional if ESP32 only pushes notifications
      }
    }

    return {
      deviceName: this.device.name || 'ESP32-BLE',
      deviceId: this.device.id,
    };
  }

  async sendCommand(commandObj) {
    if (!this.commandChar || !this.server?.connected) {
      throw new Error('ESP32 Bluetooth GATT is not connected.');
    }

    const payload = this.encoder.encode(JSON.stringify(commandObj));
    if (this.commandChar.properties.write) {
      await this.commandChar.writeValueWithResponse(payload);
    } else if (this.commandChar.properties.writeWithoutResponse) {
      await this.commandChar.writeValueWithoutResponse(payload);
    } else {
      await this.commandChar.writeValue(payload);
    }
  }

  disconnect() {
    const dev = this.device;
    this.cleanupRefs();
    if (dev?.gatt?.connected) {
      try {
        dev.gatt.disconnect();
      } catch {
        // ignore
      }
    }
    this.device = null;
  }
}
