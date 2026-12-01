import React from 'react';
import { Zap, Gauge, AlertTriangle, ShieldAlert, PlugZap } from 'lucide-react';
import { getElectricalStatus } from '../services/protocol.js';

export default function ElectricalMonitorPanel({
  telemetry,
  thresholds,
  isConnected,
  isSimulated,
}) {
  const { voltage, current, trip } = telemetry;
  const elec = getElectricalStatus(telemetry, thresholds, isConnected);

  const hasVoltage = isConnected && voltage !== null && voltage !== undefined;
  const hasCurrent = isConnected && current !== null && current !== undefined;

  // Gauge percentages
  const voltagePct = hasVoltage ? Math.max(0, Math.min(100, (voltage / 300) * 100)) : 0;
  const currentMaxScale = Math.max(12, thresholds.overloadCurrentA * 1.4);
  const currentPct = hasCurrent ? Math.max(0, Math.min(100, (current / currentMaxScale) * 100)) : 0;
  const overloadMarkerPct = Math.min(100, (thresholds.overloadCurrentA / currentMaxScale) * 100);

  const toneColors = {
    success: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300',
    warning: 'border-amber-500/40 bg-amber-500/10 text-amber-300',
    danger: 'border-red-500/40 bg-red-500/15 text-red-300',
    muted: 'border-slate-700 bg-slate-800/70 text-slate-400',
  };

  return (
    <section className="flex flex-col justify-between rounded-xl border border-slate-800/90 bg-[#0b1220] p-4 shadow-lg">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Zap className="h-4 w-4 text-amber-400" />
          <h2 className="text-sm font-semibold tracking-wide text-slate-100 uppercase">
            Electrical Monitoring
          </h2>
        </div>
        <div className="flex items-center gap-1.5">
          {isSimulated && (
            <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-amber-300">
              SIMULATED
            </span>
          )}
          <span
            className={`rounded border px-2 py-0.5 font-mono text-[11px] font-bold ${toneColors[elec.supplyTone]}`}
          >
            {elec.supplyLabel}
          </span>
        </div>
      </div>

      {/* Voltage & Current Meters */}
      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
        {/* AC Voltage Card */}
        <div className="rounded-lg border border-slate-800 bg-[#070d18] p-3">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span className="flex items-center gap-1 font-semibold uppercase">
              <PlugZap className="h-3.5 w-3.5 text-sky-400" />
              AC Voltage
            </span>
            <span className="font-mono text-[10px] text-slate-500">
              {thresholds.minVoltageV}–{thresholds.maxVoltageV}V
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-1">
            <span
              className={`font-mono text-3xl font-bold tabular-nums ${
                !hasVoltage
                  ? 'text-slate-500'
                  : elec.supplyTone === 'danger'
                    ? 'text-red-400'
                    : elec.supplyTone === 'warning'
                      ? 'text-amber-300'
                      : 'text-emerald-300'
              }`}
            >
              {hasVoltage ? voltage.toFixed(1) : '--.-'}
            </span>
            <span className="font-mono text-sm text-slate-400">V AC</span>
          </div>
          {/* Bar Gauge */}
          <div className="relative mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className={`h-full transition-all duration-300 ${
                !hasVoltage
                  ? 'w-0'
                  : elec.supplyTone === 'danger'
                    ? 'bg-red-500'
                    : elec.supplyTone === 'warning'
                      ? 'bg-amber-400'
                      : 'bg-emerald-400'
              }`}
              style={{ width: `${voltagePct}%` }}
            />
          </div>
          <div className="mt-1.5 flex justify-between font-mono text-[10px] text-slate-500">
            <span>0V</span>
            <span>NOM 230V</span>
            <span>300V</span>
          </div>
        </div>

        {/* Motor Current Card */}
        <div className="rounded-lg border border-slate-800 bg-[#070d18] p-3">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span className="flex items-center gap-1 font-semibold uppercase">
              <Gauge className="h-3.5 w-3.5 text-sky-400" />
              Motor Current
            </span>
            <span className="font-mono text-[10px] text-amber-400/80">
              TRIP &ge; {thresholds.overloadCurrentA}A
            </span>
          </div>
          <div className="mt-2 flex items-baseline gap-1">
            <span
              className={`font-mono text-3xl font-bold tabular-nums ${
                !hasCurrent
                  ? 'text-slate-500'
                  : elec.overload
                    ? 'text-red-400'
                    : current > 0.2
                      ? 'text-sky-300'
                      : 'text-slate-300'
              }`}
            >
              {hasCurrent ? current.toFixed(2) : '-.--'}
            </span>
            <span className="font-mono text-sm text-slate-400">A</span>
          </div>
          {/* Bar Gauge with Overload Threshold Marker */}
          <div className="relative mt-3 h-2 w-full rounded-full bg-slate-800">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                !hasCurrent
                  ? 'w-0'
                  : elec.overload
                    ? 'bg-red-500'
                    : current >= thresholds.overloadCurrentA * 0.8
                      ? 'bg-amber-400'
                      : 'bg-sky-400'
              }`}
              style={{ width: `${currentPct}%` }}
            />
            <div
              className="absolute -top-0.5 h-3 w-0.5 bg-amber-400"
              style={{ left: `${overloadMarkerPct}%` }}
              title={`Overload Limit: ${thresholds.overloadCurrentA}A`}
            />
          </div>
          <div className="mt-1.5 flex justify-between font-mono text-[10px] text-slate-500">
            <span>0A</span>
            <span>LIMIT {thresholds.overloadCurrentA}A</span>
            <span>{currentMaxScale.toFixed(0)}A</span>
          </div>
        </div>
      </div>

      {/* Indication Tiles */}
      <div className="mt-3 grid grid-cols-3 gap-2">
        <div
          className={`rounded-lg border px-2.5 py-2 text-center ${
            !isConnected
              ? toneColors.muted
              : elec.supplyTone === 'success'
                ? toneColors.success
                : elec.supplyTone === 'warning'
                  ? toneColors.warning
                  : toneColors.danger
          }`}
        >
          <div className="text-[10px] font-semibold uppercase opacity-80">Power Supply</div>
          <div className="mt-0.5 font-mono text-[11px] font-bold">{elec.voltageStatus}</div>
        </div>

        <div
          className={`rounded-lg border px-2.5 py-2 text-center ${
            !isConnected
              ? toneColors.muted
              : elec.overload
                ? toneColors.danger
                : toneColors.success
          }`}
        >
          <div className="flex items-center justify-center gap-1 text-[10px] font-semibold uppercase opacity-80">
            <AlertTriangle className="h-3 w-3" />
            Overload
          </div>
          <div className="mt-0.5 font-mono text-[11px] font-bold">
            {!isConnected ? 'OFFLINE' : elec.overload ? 'OVERLOAD' : 'NORMAL'}
          </div>
        </div>

        <div
          className={`rounded-lg border px-2.5 py-2 text-center ${
            !isConnected
              ? toneColors.muted
              : trip
                ? toneColors.danger
                : toneColors.success
          }`}
        >
          <div className="flex items-center justify-center gap-1 text-[10px] font-semibold uppercase opacity-80">
            <ShieldAlert className="h-3 w-3" />
            Trip Relay
          </div>
          <div className="mt-0.5 font-mono text-[11px] font-bold">
            {!isConnected ? 'OFFLINE' : trip ? 'TRIPPED' : 'CLEAR'}
          </div>
        </div>
      </div>
    </section>
  );
}
