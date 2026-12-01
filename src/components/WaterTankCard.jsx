import React, { useId } from 'react';
import { Droplets, AlertTriangle } from 'lucide-react';
import { getTankLevelStatus } from '../services/protocol.js';

export default function WaterTankCard({
  title,
  subtitle,
  level,
  isConnected,
  isSimulated,
  isFilling = false,
  thresholdLinePct = null,
  thresholdLabel = '',
}) {
  const uid = useId().replace(/:/g, '');
  const hasReading = isConnected && level !== null && level !== undefined;
  const displayLevel = hasReading ? Math.max(0, Math.min(100, level)) : 0;
  const status = getTankLevelStatus(hasReading ? displayLevel : null);

  // Tank interior geometry inside SVG viewBox 0 0 180 210
  const tankTop = 26;
  const tankHeight = 162;
  const fillHeight = (displayLevel / 100) * tankHeight;
  const waterY = tankTop + tankHeight - fillHeight;

  const badgeStyles = {
    LOW: 'border-red-500/50 bg-red-500/15 text-red-300',
    MEDIUM: 'border-sky-500/50 bg-sky-500/15 text-sky-300',
    FULL: 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300',
    OFFLINE: 'border-slate-700 bg-slate-800/80 text-slate-400',
  };

  const thresholdY =
    thresholdLinePct !== null
      ? tankTop + tankHeight - (Math.max(0, Math.min(100, thresholdLinePct)) / 100) * tankHeight
      : null;

  return (
    <section className="flex flex-col justify-between rounded-xl border border-slate-800/90 bg-[#0b1220] p-4 shadow-lg">
      {/* Card Header */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <Droplets className="h-4 w-4 text-sky-400" />
            <h2 className="text-sm font-semibold tracking-wide text-slate-100 uppercase">
              {title}
            </h2>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-400">{subtitle}</p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <span
            className={`rounded border px-2 py-0.5 font-mono text-[11px] font-bold tracking-wider ${badgeStyles[status.label]}`}
          >
            {status.label}
          </span>
          {isSimulated && (
            <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-amber-300">
              SIMULATED
            </span>
          )}
        </div>
      </div>

      {/* Animated SVG Tank + Live Percentage */}
      <div className="my-3 flex items-center justify-around gap-3">
        <div className="relative w-36 shrink-0 sm:w-40">
          <svg viewBox="0 0 180 210" className="h-auto w-full drop-shadow-[0_6px_18px_rgba(14,165,233,0.12)]">
            <defs>
              <clipPath id={`tank-clip-${uid}`}>
                <rect x="26" y={tankTop} width="128" height={tankHeight} rx="12" />
              </clipPath>
              <linearGradient id={`water-grad-${uid}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.92" />
                <stop offset="55%" stopColor="#0284c7" stopOpacity="0.95" />
                <stop offset="100%" stopColor="#0369a1" stopOpacity="0.98" />
              </linearGradient>
              <linearGradient id={`tank-glass-${uid}`} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="rgba(255,255,255,0.12)" />
                <stop offset="22%" stopColor="rgba(255,255,255,0.03)" />
                <stop offset="85%" stopColor="rgba(255,255,255,0.01)" />
                <stop offset="100%" stopColor="rgba(255,255,255,0.08)" />
              </linearGradient>
            </defs>

            {/* Tank Top Cap & Inlet */}
            <rect x="64" y="8" width="52" height="12" rx="3" fill="#1e293b" stroke="#334155" strokeWidth="1.5" />
            <rect x="82" y="2" width="16" height="8" rx="2" fill="#334155" />

            {/* Tank Interior Back */}
            <rect
              x="26"
              y={tankTop}
              width="128"
              height={tankHeight}
              rx="12"
              fill="#070d18"
            />

            {/* Animated Water Volume */}
            <g clipPath={`url(#tank-clip-${uid})`}>
              {hasReading && displayLevel > 0 ? (
                <g
                  style={{
                    transform: `translateY(${waterY}px)`,
                    transition: 'transform 0.65s cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                >
                  {/* Back wave */}
                  <g className="animate-wave-fast" opacity="0.55">
                    <path
                      d="M 0 0 Q 32 -7 64 0 T 128 0 T 192 0 T 256 0 T 320 0 L 320 200 L 0 200 Z"
                      fill="#0ea5e9"
                    />
                  </g>
                  {/* Front wave */}
                  <g className="animate-wave-slow">
                    <path
                      d="M 0 2 Q 32 9 64 2 T 128 2 T 192 2 T 256 2 T 320 2 L 320 200 L 0 200 Z"
                      fill={`url(#water-grad-${uid})`}
                    />
                  </g>

                  {/* Filling bubbles */}
                  {isFilling && displayLevel < 99 && (
                    <g fill="#bae6fd">
                      <circle cx="62" cy="58" r="2.5" className="animate-bubble-1" />
                      <circle cx="94" cy="70" r="2" className="animate-bubble-2" />
                      <circle cx="118" cy="64" r="3" className="animate-bubble-3" />
                    </g>
                  )}
                </g>
              ) : (
                <text
                  x="90"
                  y="112"
                  textAnchor="middle"
                  fill="#475569"
                  fontSize="11"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="600"
                >
                  {isConnected ? 'EMPTY' : 'NO SIGNAL'}
                </text>
              )}

              {/* Threshold marker line */}
              {thresholdY !== null && (
                <g>
                  <line
                    x1="26"
                    y1={thresholdY}
                    x2="154"
                    y2={thresholdY}
                    stroke="#f59e0b"
                    strokeWidth="1.2"
                    strokeDasharray="4 3"
                    opacity="0.75"
                  />
                  {thresholdLabel && (
                    <text
                      x="149"
                      y={thresholdY - 4}
                      textAnchor="end"
                      fill="#fbbf24"
                      fontSize="8.5"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {thresholdLabel}
                    </text>
                  )}
                </g>
              )}
            </g>

            {/* Glass Highlight */}
            <rect
              x="26"
              y={tankTop}
              width="128"
              height={tankHeight}
              rx="12"
              fill={`url(#tank-glass-${uid})`}
              stroke={hasReading && status.label === 'LOW' ? '#ef4444' : '#334155'}
              strokeWidth="2"
            />

            {/* Sight-Glass Scale Ticks */}
            {[25, 50, 75].map((pct) => {
              const y = tankTop + tankHeight - (pct / 100) * tankHeight;
              return (
                <g key={pct}>
                  <line x1="26" y1={y} x2="36" y2={y} stroke="#64748b" strokeWidth="1.3" />
                  <text
                    x="40"
                    y={y + 3}
                    fill="#64748b"
                    fontSize="8.5"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {pct}%
                  </text>
                </g>
              );
            })}

            {/* Tank Base */}
            <rect x="20" y="190" width="140" height="10" rx="3" fill="#1e293b" stroke="#334155" strokeWidth="1.5" />
          </svg>
        </div>

        {/* Right Telemetry Readout */}
        <div className="flex flex-col items-end justify-center text-right">
          <span className="text-[10px] font-semibold tracking-widest text-slate-400 uppercase">
            Water Level
          </span>
          <div className="mt-1 font-mono text-3xl font-bold tabular-nums text-sky-300 sm:text-4xl">
            {hasReading ? `${displayLevel.toFixed(0)}%` : '--%'}
          </div>
          <div className="mt-3 w-28 space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between text-slate-400">
              <span>HIGH</span>
              <span className="font-mono text-emerald-400">&ge; 85%</span>
            </div>
            <div className="flex items-center justify-between text-slate-400">
              <span>MED</span>
              <span className="font-mono text-sky-400">25–84%</span>
            </div>
            <div className="flex items-center justify-between text-slate-400">
              <span>LOW</span>
              <span className="font-mono text-red-400">&lt; 25%</span>
            </div>
          </div>
          {hasReading && status.label === 'LOW' && (
            <div className="mt-3 flex items-center gap-1 rounded border border-red-500/40 bg-red-500/10 px-2 py-1 text-[10px] font-semibold text-red-300">
              <AlertTriangle className="h-3 w-3 shrink-0" />
              <span>LOW LEVEL</span>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Progress Strip */}
      <div className="mt-1">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className={`h-full transition-all duration-500 ${
              !hasReading
                ? 'w-0 bg-slate-600'
                : status.label === 'LOW'
                  ? 'bg-red-500'
                  : status.label === 'FULL'
                    ? 'bg-emerald-400'
                    : 'bg-sky-400'
            }`}
            style={{ width: `${hasReading ? displayLevel : 0}%` }}
          />
        </div>
      </div>
    </section>
  );
}
