import React, { useState } from 'react';
import { BellRing, Trash2 } from 'lucide-react';

export default function AlarmHistoryPanel({ alarms, onClearAlarms }) {
  const [filter, setFilter] = useState('ALL'); // 'ALL' | 'FAULTS' | 'COMMANDS'

  const filtered = alarms.filter((item) => {
    if (filter === 'FAULTS') return item.severity === 'fault' || item.severity === 'warning';
    if (filter === 'COMMANDS') return item.severity === 'info' || item.severity === 'success';
    return true;
  });

  const severityStyles = {
    fault: 'border-l-red-500 bg-red-950/20 text-red-200',
    warning: 'border-l-amber-400 bg-amber-950/15 text-amber-200',
    success: 'border-l-emerald-400 bg-emerald-950/15 text-emerald-200',
    info: 'border-l-sky-400 bg-slate-900/60 text-slate-200',
  };

  const tagStyles = {
    fault: 'text-red-400',
    warning: 'text-amber-300',
    success: 'text-emerald-400',
    info: 'text-sky-400',
  };

  return (
    <section className="flex flex-col rounded-xl border border-slate-800/90 bg-[#0b1220] p-4 shadow-lg">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <BellRing className="h-4 w-4 text-amber-400" />
          <h2 className="text-sm font-semibold tracking-wide text-slate-100 uppercase">
            Fault &amp; Alarm History
          </h2>
          <span className="rounded-full bg-slate-800 px-2 py-0.5 font-mono text-[10px] text-slate-300">
            {alarms.length}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="flex rounded-md border border-slate-800 bg-[#060a12] p-0.5 text-[10px] font-semibold">
            {[
              { id: 'ALL', label: 'All' },
              { id: 'FAULTS', label: 'Faults' },
              { id: 'COMMANDS', label: 'Events' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`rounded px-2 py-1 transition ${
                  filter === f.id
                    ? 'bg-slate-800 text-sky-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onClearAlarms}
            disabled={alarms.length === 0}
            className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-300 transition hover:border-red-500/40 hover:text-red-300 disabled:opacity-40"
            title="Clear alarm log"
          >
            <Trash2 className="h-3 w-3" />
            Clear
          </button>
        </div>
      </div>

      {/* Alarm List */}
      <div className="mt-3 max-h-60 flex-1 space-y-1.5 overflow-y-auto pr-1">
        {filtered.length === 0 ? (
          <div className="flex h-36 items-center justify-center rounded-lg border border-dashed border-slate-800 text-xs text-slate-500">
            No recorded faults or operational events.
          </div>
        ) : (
          filtered.map((alarm) => (
            <div
              key={alarm.id}
              className={`flex items-start justify-between gap-2 rounded-md border border-slate-800/80 border-l-4 px-2.5 py-2 text-xs ${
                severityStyles[alarm.severity] || severityStyles.info
              }`}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`font-mono text-[10px] font-bold uppercase ${
                      tagStyles[alarm.severity] || tagStyles.info
                    }`}
                  >
                    [{alarm.code}]
                  </span>
                  {alarm.simulated && (
                    <span className="rounded bg-amber-500/20 px-1 py-0.2 font-mono text-[9px] font-semibold text-amber-300">
                      SIM
                    </span>
                  )}
                  <span className="font-medium">{alarm.message}</span>
                </div>
              </div>
              <span className="shrink-0 font-mono text-[10px] text-slate-400">
                {new Date(alarm.timestamp).toLocaleTimeString([], { hour12: false })}
              </span>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
