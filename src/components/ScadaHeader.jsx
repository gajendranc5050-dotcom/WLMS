import React from 'react';
import {
  Wifi,
  Bluetooth,
  PowerOff,
  Clock,
  FlaskConical,
  Radio,
} from 'lucide-react';
import { CONNECTIVITY_MODES, CONNECTION_STATES } from '../services/protocol.js';

function formatDateTime(date) {
  const dateStr = date.toLocaleDateString(undefined, {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
  const timeStr = date.toLocaleTimeString(undefined, {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  return { dateStr, timeStr };
}

export default function ScadaHeader({
  now,
  mode,
  connectionState,
  demoMode,
  lastCommTime,
  bleDeviceName,
  wifiHost,
  onSelectMode,
  onToggleDemo,
}) {
  const { dateStr, timeStr } = formatDateTime(now);

  const statusMeta = (() => {
    if (demoMode) {
      return {
        label: 'DEMO SIMULATION',
        dotClass: 'bg-amber-400 shadow-[0_0_8px_#f59e0b]',
        pillClass: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
      };
    }
    if (mode === CONNECTIVITY_MODES.DISCONNECTED || connectionState === CONNECTION_STATES.DISCONNECTED) {
      return {
        label: 'HARDWARE OFFLINE',
        dotClass: 'bg-slate-500',
        pillClass: 'border-slate-700 bg-slate-800/70 text-slate-300',
      };
    }
    if (connectionState === CONNECTION_STATES.CONNECTING) {
      return {
        label: mode === CONNECTIVITY_MODES.WIFI ? 'WI-FI CONNECTING...' : 'BLE PAIRING...',
        dotClass: 'bg-amber-400 animate-ping',
        pillClass: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
      };
    }
    if (connectionState === CONNECTION_STATES.ERROR) {
      return {
        label: mode === CONNECTIVITY_MODES.WIFI ? 'WI-FI FAULT' : 'BLE FAULT',
        dotClass: 'bg-red-500 shadow-[0_0_8px_#ef4444]',
        pillClass: 'border-red-500/40 bg-red-500/10 text-red-300',
      };
    }
    return {
      label:
        mode === CONNECTIVITY_MODES.WIFI
          ? `WI-FI LIVE (${wifiHost})`
          : `BLE LIVE (${bleDeviceName || 'ESP32'})`,
      dotClass: 'bg-emerald-400 shadow-[0_0_10px_#10b981]',
      pillClass: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
    };
  })();

  const modeButtons = [
    {
      id: CONNECTIVITY_MODES.WIFI,
      label: 'Wi-Fi Mode',
      short: 'Wi-Fi',
      icon: Wifi,
    },
    {
      id: CONNECTIVITY_MODES.BLUETOOTH,
      label: 'Bluetooth Mode',
      short: 'BLE',
      icon: Bluetooth,
    },
    {
      id: CONNECTIVITY_MODES.DISCONNECTED,
      label: 'Disconnected',
      short: 'Offline',
      icon: PowerOff,
    },
  ];

  return (
    <header className="border-b border-slate-800/90 bg-[#080e1a]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 px-4 py-2.5">
        {/* Brand & Logo */}
        <div className="flex items-center gap-3">
          <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-sky-500/30 bg-gradient-to-br from-sky-950/90 to-slate-900 shadow-inner">
            <svg viewBox="0 0 36 36" className="h-7 w-7" aria-hidden="true">
              <path
                d="M18 4C18 4 9 14.2 9 20.5C9 25.47 13.03 29.5 18 29.5C22.97 29.5 27 25.47 27 20.5C27 14.2 18 4 18 4Z"
                fill="rgba(14, 165, 233, 0.2)"
                stroke="#38bdf8"
                strokeWidth="2"
              />
              <path
                d="M11.5 21.5C13.5 19.8 15.8 19.8 18 21.5C20.2 23.2 22.5 23.2 24.5 21.5"
                fill="none"
                stroke="#22c55e"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <circle cx="18" cy="14" r="2" fill="#38bdf8" />
            </svg>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold tracking-wider text-white sm:text-lg">
                WLMS
              </h1>
              <span className="rounded border border-sky-500/30 bg-sky-500/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-300">
                v1.0 SCADA
              </span>
            </div>
            <p className="text-[11px] text-slate-400 sm:text-xs">
              Smart Water Level Monitoring &amp; Motor Control System
            </p>
          </div>
        </div>

        {/* Connectivity Mode Selector & Demo Toggle */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex items-center rounded-lg border border-slate-800 bg-[#060a12] p-1"
            role="group"
            aria-label="Connectivity mode selector"
          >
            {modeButtons.map((btn) => {
              const Icon = btn.icon;
              const isActive = mode === btn.id;
              return (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => onSelectMode(btn.id)}
                  className={`flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-all ${
                    isActive
                      ? btn.id === CONNECTIVITY_MODES.DISCONNECTED
                        ? 'bg-slate-700/80 text-white shadow-sm'
                        : 'bg-sky-600 text-white shadow-[0_0_12px_rgba(2,132,199,0.4)]'
                      : 'text-slate-400 hover:bg-slate-800/70 hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">{btn.label}</span>
                  <span className="md:hidden">{btn.short}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onToggleDemo}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-all ${
              demoMode
                ? 'border-amber-500/60 bg-amber-500/15 text-amber-300 shadow-[0_0_12px_rgba(245,158,11,0.25)]'
                : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-amber-500/40 hover:text-amber-300'
            }`}
            title="Toggle Demo Simulation Mode"
          >
            <FlaskConical className="h-3.5 w-3.5" />
            <span>Demo Mode: {demoMode ? 'ON' : 'OFF'}</span>
          </button>
        </div>

        {/* Live Status, Last Comm & Date/Time */}
        <div className="flex flex-wrap items-center gap-3">
          <div
            className={`flex items-center gap-2 rounded-full border px-3 py-1 font-mono text-[11px] font-semibold ${statusMeta.pillClass}`}
          >
            <span className={`h-2 w-2 rounded-full ${statusMeta.dotClass}`} />
            <span>{statusMeta.label}</span>
          </div>

          <div className="hidden items-center gap-1.5 rounded-md border border-slate-800 bg-slate-900/70 px-2.5 py-1 font-mono text-[11px] text-slate-400 xl:flex">
            <Radio className="h-3.5 w-3.5 text-sky-400" />
            <span>
              LAST RX:{' '}
              <strong className="text-slate-200">
                {lastCommTime ? new Date(lastCommTime).toLocaleTimeString([], { hour12: false }) : '--:--:--'}
              </strong>
            </span>
          </div>

          <div className="flex items-center gap-2 rounded-md border border-slate-800 bg-[#060a12] px-3 py-1 font-mono">
            <Clock className="h-3.5 w-3.5 text-sky-400" />
            <div className="text-right leading-tight">
              <div className="text-xs font-semibold tabular-nums text-slate-100">{timeStr}</div>
              <div className="text-[10px] text-slate-400">{dateStr}</div>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}
