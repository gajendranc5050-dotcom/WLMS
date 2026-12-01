import React, { useState } from 'react';
import { X, Copy, Check, Cpu } from 'lucide-react';
import { DEFAULT_CONNECTION_SETTINGS } from '../services/protocol.js';

const SAMPLE_TELEMETRY = `{
  "overheadLevel": 72,
  "sumpLevel": 58,
  "voltage": 231.4,
  "current": 4.85,
  "motorRunning": true,
  "powerOn": true,
  "trip": false,
  "tripReason": "",
  "overload": false,
  "manualMode": false,
  "timestamp": 1732962482000
}`;

const SAMPLE_COMMANDS = `// Turn Motor ON
{ "command": "MOTOR_ON", "motor": true, "timestamp": 1732962482000 }

// Turn Motor OFF
{ "command": "MOTOR_OFF", "motor": false, "timestamp": 1732962482000 }

// Reset Trip Relay
{ "command": "RESET_TRIP", "timestamp": 1732962482000 }

// Toggle Manual Override
{ "command": "SET_MANUAL", "manualMode": true, "timestamp": 1732962482000 }`;

export default function ProtocolModal({ open, onClose, settings }) {
  const [copiedKey, setCopiedKey] = useState(null);

  if (!open) return null;

  const copyText = async (key, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const ble = settings?.ble || DEFAULT_CONNECTION_SETTINGS.ble;
  const wifi = settings?.wifi || DEFAULT_CONNECTION_SETTINGS.wifi;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-slate-700 bg-[#0b1220] p-5 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Cpu className="h-5 w-5 text-sky-400" />
            <h3 className="text-base font-bold text-slate-100">
              ESP32 Hardware Integration Specification
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-xs text-slate-300">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="rounded-lg border border-slate-800 bg-[#070d18] p-3">
              <div className="font-semibold text-sky-300">Wi-Fi Local Endpoints</div>
              <ul className="mt-2 space-y-1 font-mono text-[11px] text-slate-300">
                <li>GET http://{wifi.host}:{wifi.port}{wifi.statusPath}</li>
                <li>POST http://{wifi.host}:{wifi.port}{wifi.controlPath}</li>
                <li>WS ws://{wifi.host}:{wifi.port}{wifi.wsPath}</li>
              </ul>
              <p className="mt-2 text-[11px] text-slate-400">
                Enable CORS headers (<code>Access-Control-Allow-Origin: *</code>) on ESP32 HTTP
                responses.
              </p>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#070d18] p-3">
              <div className="font-semibold text-sky-300">BLE GATT Service UUIDs</div>
              <ul className="mt-2 space-y-1 break-all font-mono text-[10px] text-slate-300">
                <li><strong>Service:</strong> {ble.serviceUuid}</li>
                <li><strong>Telemetry (Notify/Read):</strong> {ble.telemetryCharUuid}</li>
                <li><strong>Command (Write):</strong> {ble.commandCharUuid}</li>
              </ul>
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className="font-semibold text-slate-200">
                ESP32 → Dashboard Telemetry JSON
              </span>
              <button
                type="button"
                onClick={() => copyText('telemetry', SAMPLE_TELEMETRY)}
                className="flex items-center gap-1 rounded border border-slate-700 px-2 py-0.5 font-mono text-[10px] text-slate-300 hover:bg-slate-800"
              >
                {copiedKey === 'telemetry' ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-400" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" /> Copy
                  </>
                )}
              </button>
            </div>
            <pre className="overflow-x-auto rounded-lg border border-slate-800 bg-[#060a12] p-3 font-mono text-[11px] text-emerald-300">
              {SAMPLE_TELEMETRY}
            </pre>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className="font-semibold text-slate-200">
                Dashboard → ESP32 Command JSON
              </span>
              <button
                type="button"
                onClick={() => copyText('commands', SAMPLE_COMMANDS)}
                className="flex items-center gap-1 rounded border border-slate-700 px-2 py-0.5 font-mono text-[10px] text-slate-300 hover:bg-slate-800"
              >
                {copiedKey === 'commands' ? (
                  <>
                    <Check className="h-3 w-3 text-emerald-400" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3 w-3" /> Copy
                  </>
                )}
              </button>
            </div>
            <pre className="overflow-x-auto rounded-lg border border-slate-800 bg-[#060a12] p-3 font-mono text-[11px] text-sky-300">
              {SAMPLE_COMMANDS}
            </pre>
          </div>
        </div>
      </div>
    </div>
  );
}
