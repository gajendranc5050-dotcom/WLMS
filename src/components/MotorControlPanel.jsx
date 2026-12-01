import React from 'react';
import {
  Power,
  AlertOctagon,
  RotateCcw,
  Hand,
  ShieldCheck,
  Activity,
  FlaskConical,
} from 'lucide-react';

function StatusLed({ active, color = 'green', pulse = false, label, sublabel }) {
  const palette = {
    green: active
      ? 'bg-emerald-400 shadow-[0_0_12px_#10b981] border-emerald-300'
      : 'bg-slate-800 border-slate-700',
    red: active
      ? 'bg-red-500 shadow-[0_0_14px_#ef4444] border-red-300'
      : 'bg-slate-800 border-slate-700',
    yellow: active
      ? 'bg-amber-400 shadow-[0_0_12px_#f59e0b] border-amber-200'
      : 'bg-slate-800 border-slate-700',
  };

  return (
    <div className="flex items-center gap-2.5 rounded-lg border border-slate-800 bg-[#070d18] px-3 py-2.5">
      <span
        className={`h-3.5 w-3.5 shrink-0 rounded-full border transition-all ${palette[color]} ${
          active && pulse ? 'animate-pulse' : ''
        }`}
      />
      <div className="min-w-0">
        <div className="truncate text-xs font-semibold text-slate-200">{label}</div>
        <div className="truncate font-mono text-[10px] text-slate-400">{sublabel}</div>
      </div>
    </div>
  );
}

export default function MotorControlPanel({
  telemetry,
  isConnected,
  isSimulated,
  commandBusy,
  onMotorToggle,
  onResetTrip,
  onToggleManualMode,
  onInjectFault,
  onSetSimLevels,
}) {
  const { motorRunning, powerOn, trip, tripReason, manualMode, overheadLevel, sumpLevel } =
    telemetry;

  const operatingStatus = !isConnected
    ? { text: 'OFFLINE', badge: 'border-slate-700 bg-slate-800 text-slate-400' }
    : trip
      ? { text: 'TRIPPED / FAULT', badge: 'border-red-500/50 bg-red-500/15 text-red-300' }
      : motorRunning
        ? { text: 'RUNNING', badge: 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300' }
        : powerOn
          ? { text: 'STOPPED (STANDBY)', badge: 'border-sky-500/40 bg-sky-500/10 text-sky-300' }
          : { text: 'NO AC POWER', badge: 'border-amber-500/40 bg-amber-500/10 text-amber-300' };

  const canStart = isConnected && !trip && powerOn && !commandBusy;
  const canStop = isConnected && !commandBusy;

  return (
    <section className="flex flex-col justify-between rounded-xl border border-slate-800/90 bg-[#0b1220] p-4 shadow-lg">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-emerald-400" />
          <h2 className="text-sm font-semibold tracking-wide text-slate-100 uppercase">
            Motor Control &amp; Status
          </h2>
        </div>
        <div className="flex items-center gap-2">
          {isSimulated && (
            <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-amber-300">
              DEMO
            </span>
          )}
          <span
            className={`rounded border px-2.5 py-0.5 font-mono text-[11px] font-bold ${operatingStatus.badge}`}
          >
            {operatingStatus.text}
          </span>
        </div>
      </div>

      {/* Indicator LEDs */}
      <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
        <StatusLed
          active={isConnected && motorRunning}
          color="green"
          pulse={motorRunning}
          label="MOTOR"
          sublabel={!isConnected ? 'OFFLINE' : motorRunning ? 'RUNNING' : 'STOPPED'}
        />
        <StatusLed
          active={isConnected && powerOn}
          color={isConnected && !powerOn ? 'red' : 'green'}
          label="POWER"
          sublabel={!isConnected ? 'OFFLINE' : powerOn ? 'AC MAINS ON' : 'NO SUPPLY'}
        />
        <StatusLed
          active={isConnected && trip}
          color="red"
          pulse={trip}
          label="TRIP / FAULT"
          sublabel={!isConnected ? 'OFFLINE' : trip ? 'FAULT ACTIVE' : 'NORMAL'}
        />
      </div>

      {/* Active Trip Banner */}
      {isConnected && trip && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-500/50 bg-red-950/40 px-3 py-2">
          <div className="flex items-center gap-2 text-xs text-red-200">
            <AlertOctagon className="h-4 w-4 shrink-0 text-red-400" />
            <div>
              <div className="font-semibold">MOTOR TRIP ACTIVE</div>
              <div className="font-mono text-[11px] text-red-300">
                {tripReason || 'Hardware safety trip triggered'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onResetTrip}
            disabled={commandBusy}
            className="flex items-center gap-1.5 rounded-md border border-red-400/50 bg-red-500/20 px-3 py-1 text-xs font-semibold text-red-100 transition hover:bg-red-500/35 disabled:opacity-50"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Trip
          </button>
        </div>
      )}

      {/* Main Pump ON/OFF Switch & Buttons */}
      <div className="mt-3 rounded-lg border border-slate-800 bg-[#070d18] p-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold text-slate-200 uppercase">
              Pump Motor Switch
            </div>
            <div className="text-[11px] text-slate-400">
              {!isConnected
                ? 'Connect ESP32 or enable Demo Mode to control pump'
                : trip
                  ? 'Clear trip condition before starting motor'
                  : motorRunning
                    ? 'Pump active — transferring water from Sump to Overhead'
                    : 'Pump idle — ready for start command'}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Industrial Toggle Switch */}
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(isConnected && motorRunning)}
              disabled={motorRunning ? !canStop : !canStart}
              onClick={() => onMotorToggle(!motorRunning)}
              className={`relative inline-flex h-9 w-20 shrink-0 items-center rounded-full border-2 p-1 transition-all disabled:cursor-not-allowed disabled:opacity-40 ${
                isConnected && motorRunning
                  ? 'border-emerald-400/70 bg-emerald-600/30'
                  : 'border-slate-700 bg-slate-900'
              }`}
              title={motorRunning ? 'Turn Motor OFF' : 'Turn Motor ON'}
            >
              <span
                className={`flex h-6 w-6 items-center justify-center rounded-full transition-transform ${
                  isConnected && motorRunning
                    ? 'translate-x-11 bg-emerald-400 text-slate-950 shadow-[0_0_10px_#10b981]'
                    : 'translate-x-0 bg-slate-500 text-slate-950'
                }`}
              >
                <Power className="h-3.5 w-3.5" />
              </span>
              <span
                className={`pointer-events-none absolute font-mono text-[10px] font-bold ${
                  isConnected && motorRunning
                    ? 'left-2.5 text-emerald-300'
                    : 'right-2.5 text-slate-400'
                }`}
              >
                {isConnected && motorRunning ? 'ON' : 'OFF'}
              </span>
            </button>
          </div>
        </div>

        {/* Dedicated Start / Stop Action Buttons */}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={!canStart || motorRunning}
            onClick={() => onMotorToggle(true)}
            className="flex items-center justify-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-600/20 py-2 text-xs font-bold tracking-wide text-emerald-300 transition hover:bg-emerald-600/35 disabled:cursor-not-allowed disabled:border-slate-800 disabled:bg-slate-900 disabled:text-slate-600"
          >
            <Power className="h-3.5 w-3.5" />
            START MOTOR
          </button>
          <button
            type="button"
            disabled={!canStop || !motorRunning}
            onClick={() => onMotorToggle(false)}
            className="flex items-center justify-center gap-2 rounded-lg border border-red-500/40 bg-red-600/20 py-2 text-xs font-bold tracking-wide text-red-300 transition hover:bg-red-600/35 disabled:cursor-not-allowed disabled:border-slate-800 disabled:bg-slate-900 disabled:text-slate-600"
          >
            <Power className="h-3.5 w-3.5" />
            STOP MOTOR
          </button>
        </div>
      </div>

      {/* Manual Control Section */}
      <div className="mt-3 rounded-lg border border-slate-800 bg-[#070d18] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {manualMode ? (
              <Hand className="h-4 w-4 text-amber-400" />
            ) : (
              <ShieldCheck className="h-4 w-4 text-sky-400" />
            )}
            <div>
              <div className="text-xs font-semibold text-slate-200">
                Manual Control: {isConnected ? (manualMode ? 'MANUAL OVERRIDE' : 'AUTO INTERLOCK') : 'OFFLINE'}
              </div>
              <div className="text-[11px] text-slate-400">
                {manualMode
                  ? 'Overhead auto start/stop bypassed (Sump Dry-Run & Electrical Trips active)'
                  : 'Auto-starts when Overhead is Low and auto-stops at Full / Sump Low'}
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={!isConnected || commandBusy}
            onClick={() => onToggleManualMode(!manualMode)}
            className={`rounded-md border px-3 py-1.5 font-mono text-[11px] font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
              manualMode
                ? 'border-amber-500/50 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25'
                : 'border-slate-700 bg-slate-800/80 text-slate-200 hover:border-sky-500/50'
            }`}
          >
            {manualMode ? 'Switch to Auto' : 'Enable Manual'}
          </button>
        </div>
      </div>

      {/* Demo Mode Fault & Level Controls */}
      {isSimulated && (
        <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-950/15 p-3">
          <div className="mb-2 flex items-center justify-between">
            <span className="flex items-center gap-1.5 font-mono text-[11px] font-bold text-amber-300">
              <FlaskConical className="h-3.5 w-3.5" />
              DEMO SIMULATION CONTROLS
            </span>
            <button
              type="button"
              onClick={onResetTrip}
              className="rounded border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300 hover:bg-emerald-500/20"
            >
              Clear Faults
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3 text-[11px]">
            <label className="block">
              <span className="flex justify-between text-slate-300">
                <span>Overhead</span>
                <span className="font-mono text-sky-300">{Math.round(overheadLevel ?? 0)}%</span>
              </span>
              <input
                type="range"
                min="0"
                max="100"
                value={Math.round(overheadLevel ?? 0)}
                onChange={(e) => onSetSimLevels({ overheadLevel: Number(e.target.value) })}
                className="mt-1 w-full accent-sky-400"
              />
            </label>
            <label className="block">
              <span className="flex justify-between text-slate-300">
                <span>Sump</span>
                <span className="font-mono text-sky-300">{Math.round(sumpLevel ?? 0)}%</span>
              </span>
              <input
                type="range"
                min="0"
                max="100"
                value={Math.round(sumpLevel ?? 0)}
                onChange={(e) => onSetSimLevels({ sumpLevel: Number(e.target.value) })}
                className="mt-1 w-full accent-sky-400"
              />
            </label>
          </div>

          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {[
              { id: 'OVERLOAD', label: 'Sim Overload' },
              { id: 'DRY_RUN', label: 'Sim Dry-Run' },
              { id: 'LOW_VOLTAGE', label: 'Sim Low Volt' },
              { id: 'HIGH_VOLTAGE', label: 'Sim High Volt' },
              { id: 'POWER_LOSS', label: 'Sim Power Loss' },
            ].map((fault) => (
              <button
                key={fault.id}
                type="button"
                onClick={() => onInjectFault(fault.id)}
                className="rounded border border-amber-500/30 bg-slate-900/80 px-2 py-1 font-mono text-[10px] font-medium text-amber-200 transition hover:border-red-500/50 hover:bg-red-500/15 hover:text-red-200"
              >
                {fault.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
