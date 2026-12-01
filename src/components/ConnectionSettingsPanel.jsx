import React, { useState } from 'react';
import {
  Settings,
  Wifi,
  Bluetooth,
  Sliders,
  Code2,
  RefreshCw,
  Plug,
  Unplug,
  AlertCircle,
} from 'lucide-react';
import { CONNECTIVITY_MODES, CONNECTION_STATES } from '../services/protocol.js';
import { BleClient } from '../services/bleService.js';

export default function ConnectionSettingsPanel({
  mode,
  connectionState,
  connectionError,
  lastCommTime,
  settings,
  thresholds,
  onUpdateSettings,
  onUpdateThresholds,
  onConnectWifi,
  onConnectBle,
  onDisconnect,
  onOpenProtocolModal,
}) {
  const [activeTab, setActiveTab] = useState(
    mode === CONNECTIVITY_MODES.BLUETOOTH ? 'ble' : 'wifi'
  );

  const bleSupported = BleClient.isSupported();
  const isConnected = connectionState === CONNECTION_STATES.CONNECTED;
  const isConnecting = connectionState === CONNECTION_STATES.CONNECTING;

  const updateWifi = (patch) => {
    onUpdateSettings({
      ...settings,
      wifi: { ...settings.wifi, ...patch },
    });
  };

  const updateBle = (patch) => {
    onUpdateSettings({
      ...settings,
      ble: { ...settings.ble, ...patch },
    });
  };

  return (
    <section className="flex flex-col rounded-xl border border-slate-800/90 bg-[#0b1220] p-4 shadow-lg">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Settings className="h-4 w-4 text-sky-400" />
          <h2 className="text-sm font-semibold tracking-wide text-slate-100 uppercase">
            Connection Settings &amp; ESP32 Link
          </h2>
        </div>

        <button
          type="button"
          onClick={onOpenProtocolModal}
          className="flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 font-mono text-[11px] text-sky-300 transition hover:border-sky-500/50 hover:bg-slate-800"
        >
          <Code2 className="h-3.5 w-3.5" />
          ESP32 Spec
        </button>
      </div>

      {/* Last Comm + Error Banner */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#070d18] px-3 py-2 font-mono text-[11px]">
        <span className="text-slate-400">
          LAST COMM:{' '}
          <strong className="text-slate-200">
            {lastCommTime ? new Date(lastCommTime).toLocaleString() : 'No hardware packet received'}
          </strong>
        </span>
        <span className="text-slate-400">
          STATE:{' '}
          <strong
            className={
              isConnected
                ? 'text-emerald-400'
                : connectionState === CONNECTION_STATES.ERROR
                  ? 'text-red-400'
                  : isConnecting
                    ? 'text-amber-300'
                    : 'text-slate-400'
            }
          >
            {connectionState}
          </strong>
        </span>
      </div>

      {connectionError && (
        <div className="mt-2 flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-950/30 px-3 py-2 text-xs text-red-200">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
          <span>{connectionError}</span>
        </div>
      )}

      {/* Settings Sub-tabs */}
      <div className="mt-3 flex gap-1 rounded-lg border border-slate-800 bg-[#060a12] p-1">
        {[
          { id: 'wifi', label: 'Wi-Fi (HTTP / WS)', icon: Wifi },
          { id: 'ble', label: 'Bluetooth (BLE)', icon: Bluetooth },
          { id: 'thresholds', label: 'Thresholds', icon: Sliders },
        ].map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition ${
                activeTab === tab.id
                  ? 'bg-slate-800 text-sky-300'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div className="mt-3 flex-1">
        {activeTab === 'wifi' && (
          <div className="space-y-2.5 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="text-[11px] text-slate-400">Transport Protocol</span>
                <select
                  value={settings.wifi.protocol}
                  onChange={(e) => updateWifi({ protocol: e.target.value })}
                  className="mt-1 w-full rounded-md border border-slate-700 bg-[#070d18] px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
                >
                  <option value="http">HTTP REST API</option>
                  <option value="ws">WebSocket (ws://)</option>
                </select>
              </label>

              <label className="block">
                <span className="text-[11px] text-slate-400">ESP32 IP / Hostname</span>
                <input
                  type="text"
                  value={settings.wifi.host}
                  onChange={(e) => updateWifi({ host: e.target.value })}
                  placeholder="192.168.4.1"
                  className="mt-1 w-full rounded-md border border-slate-700 bg-[#070d18] px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
                />
              </label>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <label className="block">
                <span className="text-[11px] text-slate-400">Port</span>
                <input
                  type="number"
                  value={settings.wifi.port}
                  onChange={(e) => updateWifi({ port: Number(e.target.value) || 80 })}
                  className="mt-1 w-full rounded-md border border-slate-700 bg-[#070d18] px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-[11px] text-slate-400">Poll (ms)</span>
                <input
                  type="number"
                  min="500"
                  step="250"
                  value={settings.wifi.pollIntervalMs}
                  onChange={(e) =>
                    updateWifi({ pollIntervalMs: Math.max(500, Number(e.target.value) || 1500) })
                  }
                  disabled={settings.wifi.protocol === 'ws'}
                  className="mt-1 w-full rounded-md border border-slate-700 bg-[#070d18] px-2.5 py-1.5 font-mono text-xs text-slate-100 disabled:opacity-40 focus:border-sky-500 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-[11px] text-slate-400">Timeout (ms)</span>
                <input
                  type="number"
                  min="1000"
                  step="500"
                  value={settings.wifi.timeoutMs}
                  onChange={(e) =>
                    updateWifi({ timeoutMs: Math.max(1000, Number(e.target.value) || 4000) })
                  }
                  className="mt-1 w-full rounded-md border border-slate-700 bg-[#070d18] px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
                />
              </label>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={onConnectWifi}
                disabled={isConnecting}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-sky-600 py-2 text-xs font-semibold text-white transition hover:bg-sky-500 disabled:opacity-50"
              >
                {isConnecting ? (
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Plug className="h-3.5 w-3.5" />
                )}
                {isConnected && mode === CONNECTIVITY_MODES.WIFI
                  ? 'Reconnect Wi-Fi'
                  : 'Connect Wi-Fi ESP32'}
              </button>
              {mode !== CONNECTIVITY_MODES.DISCONNECTED && (
                <button
                  type="button"
                  onClick={onDisconnect}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                >
                  <Unplug className="h-3.5 w-3.5" />
                  Disconnect
                </button>
              )}
            </div>
          </div>
        )}

        {activeTab === 'ble' && (
          <div className="space-y-2.5 text-xs">
            {!bleSupported && (
              <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-2 text-[11px] text-amber-200">
                Web Bluetooth API is not supported in this browser. Open in Chrome or Edge on
                desktop/Android (HTTPS or localhost) to pair with ESP32 BLE.
              </div>
            )}

            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="text-[11px] text-slate-400">Device Name Prefix</span>
                <input
                  type="text"
                  value={settings.ble.deviceNamePrefix}
                  onChange={(e) => updateBle({ deviceNamePrefix: e.target.value })}
                  placeholder="WLMS"
                  className="mt-1 w-full rounded-md border border-slate-700 bg-[#070d18] px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-[11px] text-slate-400">GATT Timeout (ms)</span>
                <input
                  type="number"
                  min="2000"
                  step="1000"
                  value={settings.ble.timeoutMs}
                  onChange={(e) => updateBle({ timeoutMs: Number(e.target.value) || 8000 })}
                  className="mt-1 w-full rounded-md border border-slate-700 bg-[#070d18] px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
                />
              </label>
            </div>

            <label className="block">
              <span className="text-[11px] text-slate-400">BLE Service UUID</span>
              <input
                type="text"
                value={settings.ble.serviceUuid}
                onChange={(e) => updateBle({ serviceUuid: e.target.value })}
                className="mt-1 w-full rounded-md border border-slate-700 bg-[#070d18] px-2.5 py-1.5 font-mono text-[11px] text-slate-100 focus:border-sky-500 focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <label className="block">
                <span className="text-[11px] text-slate-400">Telemetry Char UUID</span>
                <input
                  type="text"
                  value={settings.ble.telemetryCharUuid}
                  onChange={(e) => updateBle({ telemetryCharUuid: e.target.value })}
                  className="mt-1 w-full rounded-md border border-slate-700 bg-[#070d18] px-2.5 py-1.5 font-mono text-[11px] text-slate-100 focus:border-sky-500 focus:outline-none"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-slate-400">Command Char UUID</span>
                <input
                  type="text"
                  value={settings.ble.commandCharUuid}
                  onChange={(e) => updateBle({ commandCharUuid: e.target.value })}
                  className="mt-1 w-full rounded-md border border-slate-700 bg-[#070d18] px-2.5 py-1.5 font-mono text-[11px] text-slate-100 focus:border-sky-500 focus:outline-none"
                />
              </label>
            </div>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={onConnectBle}
                disabled={!bleSupported || isConnecting}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-sky-600 py-2 text-xs font-semibold text-white transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Bluetooth className="h-3.5 w-3.5" />
                {isConnected && mode === CONNECTIVITY_MODES.BLUETOOTH
                  ? 'Re-pair BLE Device'
                  : 'Scan & Pair ESP32 BLE'}
              </button>
              {mode !== CONNECTIVITY_MODES.DISCONNECTED && (
                <button
                  type="button"
                  onClick={onDisconnect}
                  className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                >
                  <Unplug className="h-3.5 w-3.5" />
                  Disconnect
                </button>
              )}
            </div>
          </div>
        )}

        {activeTab === 'thresholds' && (
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <label className="block">
              <span className="text-[11px] text-slate-400">Overload Limit (A)</span>
              <input
                type="number"
                step="0.5"
                value={thresholds.overloadCurrentA}
                onChange={(e) =>
                  onUpdateThresholds({ ...thresholds, overloadCurrentA: Number(e.target.value) || 8.5 })
                }
                className="mt-1 w-full rounded-md border border-slate-700 bg-[#070d18] px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-[11px] text-slate-400">Sump Dry-Run (%)</span>
              <input
                type="number"
                min="0"
                max="50"
                value={thresholds.sumpDryLevelPct}
                onChange={(e) =>
                  onUpdateThresholds({ ...thresholds, sumpDryLevelPct: Number(e.target.value) || 15 })
                }
                className="mt-1 w-full rounded-md border border-slate-700 bg-[#070d18] px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-[11px] text-slate-400">Min AC Voltage (V)</span>
              <input
                type="number"
                value={thresholds.minVoltageV}
                onChange={(e) =>
                  onUpdateThresholds({ ...thresholds, minVoltageV: Number(e.target.value) || 195 })
                }
                className="mt-1 w-full rounded-md border border-slate-700 bg-[#070d18] px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-[11px] text-slate-400">Max AC Voltage (V)</span>
              <input
                type="number"
                value={thresholds.maxVoltageV}
                onChange={(e) =>
                  onUpdateThresholds({ ...thresholds, maxVoltageV: Number(e.target.value) || 255 })
                }
                className="mt-1 w-full rounded-md border border-slate-700 bg-[#070d18] px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-[11px] text-slate-400">Overhead Auto-Start (%)</span>
              <input
                type="number"
                min="5"
                max="60"
                value={thresholds.overheadLowPct ?? 25}
                onChange={(e) =>
                  onUpdateThresholds({ ...thresholds, overheadLowPct: Number(e.target.value) || 25 })
                }
                className="mt-1 w-full rounded-md border border-slate-700 bg-[#070d18] px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-[11px] text-slate-400">Overhead Auto-Stop (%)</span>
              <input
                type="number"
                min="65"
                max="100"
                value={thresholds.overheadFullPct}
                onChange={(e) =>
                  onUpdateThresholds({ ...thresholds, overheadFullPct: Number(e.target.value) || 95 })
                }
                className="mt-1 w-full rounded-md border border-slate-700 bg-[#070d18] px-2.5 py-1.5 font-mono text-xs text-slate-100 focus:border-sky-500 focus:outline-none"
              />
            </label>
          </div>
        )}
      </div>
    </section>
  );
}
