/**
 * ESP32 WLMS Communication Protocol & Telemetry Schema
 * Used across Wi-Fi (HTTP REST / WebSocket) and Bluetooth Low Energy (GATT).
 */

export const CONNECTIVITY_MODES = {
  DISCONNECTED: 'DISCONNECTED',
  WIFI: 'WIFI',
  BLUETOOTH: 'BLUETOOTH',
};

export const CONNECTION_STATES = {
  DISCONNECTED: 'DISCONNECTED',
  CONNECTING: 'CONNECTING',
  CONNECTED: 'CONNECTED',
  ERROR: 'ERROR',
};

export const DEFAULT_CONNECTION_SETTINGS = {
  wifi: {
    protocol: 'http', // 'http' | 'ws'
    host: '192.168.4.1',
    port: 80,
    statusPath: '/api/status',
    controlPath: '/api/control',
    wsPath: '/ws',
    pollIntervalMs: 1500,
    timeoutMs: 4000,
  },
  ble: {
    deviceNamePrefix: 'WLMS',
    serviceUuid: '4fafc201-1fb5-459e-8fcc-c5c9c331914b',
    telemetryCharUuid: 'beb5483e-36e1-4688-b7f5-ea07361b26a8',
    commandCharUuid: 'cba1d466-344c-4be3-ab3f-189f80dd7518',
    timeoutMs: 8000,
  },
};

export const DEFAULT_THRESHOLDS = {
  overloadCurrentA: 8.5,
  minVoltageV: 195,
  maxVoltageV: 255,
  sumpDryLevelPct: 25,
  overheadLowPct: 25,
  overheadFullPct: 95,
};

export const EMPTY_TELEMETRY = {
  overheadLevel: null,
  sumpLevel: null,
  voltage: null,
  current: null,
  motorRunning: false,
  powerOn: false,
  trip: false,
  tripReason: '',
  overload: false,
  manualMode: false,
  timestamp: null,
};

export function clampPercent(val) {
  const num = Number(val);
  if (!Number.isFinite(num)) return null;
  return Math.max(0, Math.min(100, Math.round(num * 10) / 10));
}

export function toFiniteNumber(val, decimals = 1) {
  const num = Number(val);
  if (!Number.isFinite(num)) return null;
  const factor = 10 ** decimals;
  return Math.round(num * factor) / factor;
}

/**
 * Normalizes incoming JSON string or object from ESP32 Wi-Fi or BLE.
 * Throws if payload is malformed or missing core fields.
 */
export function parseTelemetry(raw) {
  let data = raw;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) throw new Error('Empty telemetry payload');
    data = JSON.parse(trimmed);
  }
  if (!data || typeof data !== 'object') {
    throw new Error('Telemetry payload must be a JSON object');
  }

  const overheadLevel = clampPercent(
    data.overheadLevel ?? data.overhead ?? data.ohLevel
  );
  const sumpLevel = clampPercent(
    data.sumpLevel ?? data.sump ?? data.ugLevel
  );
  const voltage = toFiniteNumber(data.voltage ?? data.v ?? data.acVoltage, 1);
  const current = toFiniteNumber(data.current ?? data.i ?? data.motorCurrent, 2);

  if (
    overheadLevel === null &&
    sumpLevel === null &&
    voltage === null &&
    current === null
  ) {
    throw new Error('Telemetry JSON contains no recognized sensor readings');
  }

  return {
    overheadLevel,
    sumpLevel,
    voltage,
    current,
    motorRunning: Boolean(data.motorRunning ?? data.motor ?? data.pumpRunning),
    powerOn: data.powerOn !== undefined ? Boolean(data.powerOn) : (voltage !== null ? voltage > 40 : true),
    trip: Boolean(data.trip ?? data.fault),
    tripReason: typeof data.tripReason === 'string' ? data.tripReason : (data.faultReason || ''),
    overload: Boolean(data.overload),
    manualMode: Boolean(data.manualMode ?? data.manual),
    timestamp: Number(data.timestamp) || Date.now(),
  };
}

/**
 * Builds standard ESP32 command packet.
 */
export function buildCommand(command, extra = {}) {
  return {
    command,
    ...extra,
    timestamp: Date.now(),
  };
}

/**
 * Classifies water level percentage into LOW / MEDIUM / FULL.
 */
export function getTankLevelStatus(level) {
  if (level === null || level === undefined || !Number.isFinite(level)) {
    return { label: 'OFFLINE', tone: 'muted' };
  }
  if (level < 25) {
    return { label: 'LOW', tone: 'danger' };
  }
  if (level < 85) {
    return { label: 'MEDIUM', tone: 'info' };
  }
  return { label: 'FULL', tone: 'success' };
}

/**
 * Evaluates electrical supply and overload conditions.
 */
export function getElectricalStatus(telemetry, thresholds = DEFAULT_THRESHOLDS, isActive = false) {
  if (!isActive || telemetry.voltage === null) {
    return {
      supplyLabel: 'OFFLINE',
      supplyTone: 'muted',
      voltageStatus: 'OFFLINE',
      overload: false,
    };
  }

  const { voltage, current, powerOn, overload } = telemetry;
  const isOverload = Boolean(overload) || (current !== null && current >= thresholds.overloadCurrentA);

  if (!powerOn || voltage < 40) {
    return {
      supplyLabel: 'NO SUPPLY',
      supplyTone: 'danger',
      voltageStatus: 'POWER LOSS',
      overload: isOverload,
    };
  }
  if (voltage < thresholds.minVoltageV) {
    return {
      supplyLabel: 'LOW VOLTAGE',
      supplyTone: 'warning',
      voltageStatus: 'UNDER-VOLT',
      overload: isOverload,
    };
  }
  if (voltage > thresholds.maxVoltageV) {
    return {
      supplyLabel: 'HIGH VOLTAGE',
      supplyTone: 'danger',
      voltageStatus: 'OVER-VOLT',
      overload: isOverload,
    };
  }

  return {
    supplyLabel: 'MAINS OK',
    supplyTone: 'success',
    voltageStatus: 'NOMINAL',
    overload: isOverload,
  };
}
