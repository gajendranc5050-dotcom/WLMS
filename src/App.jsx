import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  FlaskConical,
  WifiOff,
  ArrowRight,
  Cpu,
} from 'lucide-react';
import ScadaHeader from './components/ScadaHeader.jsx';
import WaterTankCard from './components/WaterTankCard.jsx';
import MotorControlPanel from './components/MotorControlPanel.jsx';
import ElectricalMonitorPanel from './components/ElectricalMonitorPanel.jsx';
import ConnectionSettingsPanel from './components/ConnectionSettingsPanel.jsx';
import AlarmHistoryPanel from './components/AlarmHistoryPanel.jsx';
import ProtocolModal from './components/ProtocolModal.jsx';
import {
  CONNECTIVITY_MODES,
  CONNECTION_STATES,
  DEFAULT_CONNECTION_SETTINGS,
  DEFAULT_THRESHOLDS,
  EMPTY_TELEMETRY,
  buildCommand,
  getElectricalStatus,
} from './services/protocol.js';
import { WifiClient } from './services/wifiService.js';
import { BleClient } from './services/bleService.js';
import { createSimulator } from './services/simulator.js';
import {
  KEYS,
  loadFromStorage,
  loadArrayFromStorage,
  saveToStorage,
} from './utils/storage.js';

const MAX_ALARMS = 100;

export default function App() {
  const [now, setNow] = useState(() => new Date());

  const [settings, setSettings] = useState(() => {
    const saved = loadFromStorage(KEYS.SETTINGS, DEFAULT_CONNECTION_SETTINGS);
    return {
      wifi: { ...DEFAULT_CONNECTION_SETTINGS.wifi, ...(saved.wifi || {}) },
      ble: { ...DEFAULT_CONNECTION_SETTINGS.ble, ...(saved.ble || {}) },
    };
  });

  const [thresholds, setThresholds] = useState(() =>
    loadFromStorage(KEYS.THRESHOLDS, DEFAULT_THRESHOLDS)
  );

  const [alarms, setAlarms] = useState(() => loadArrayFromStorage(KEYS.ALARMS, []));

  const [mode, setMode] = useState(CONNECTIVITY_MODES.DISCONNECTED);
  const [connectionState, setConnectionState] = useState(CONNECTION_STATES.DISCONNECTED);
  const [connectionError, setConnectionError] = useState('');
  const [bleDeviceName, setBleDeviceName] = useState('');
  const [demoMode, setDemoMode] = useState(false);

  const [telemetry, setTelemetry] = useState(EMPTY_TELEMETRY);
  const [lastCommTime, setLastCommTime] = useState(null);
  const [commandBusy, setCommandBusy] = useState(false);
  const [protocolModalOpen, setProtocolModalOpen] = useState(false);

  const wifiRef = useRef(null);
  const bleRef = useRef(null);
  const simRef = useRef(null);
  const prevStateRef = useRef({
    trip: false,
    overload: false,
    overheadLow: false,
    sumpLow: false,
    supplyTone: 'muted',
    motorRunning: false,
  });

  if (!wifiRef.current) wifiRef.current = new WifiClient();
  if (!bleRef.current) bleRef.current = new BleClient();
  if (!simRef.current) simRef.current = createSimulator(thresholds);

  const addAlarm = useCallback((code, message, severity = 'info', simulated = false) => {
    setAlarms((prev) => {
      const entry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        code,
        message,
        severity,
        simulated,
        timestamp: Date.now(),
      };
      const next = [entry, ...prev].slice(0, MAX_ALARMS);
      saveToStorage(KEYS.ALARMS, next);
      return next;
    });
  }, []);

  // Ticking header clock
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // Persist settings & thresholds
  useEffect(() => {
    saveToStorage(KEYS.SETTINGS, settings);
  }, [settings]);

  useEffect(() => {
    saveToStorage(KEYS.THRESHOLDS, thresholds);
    simRef.current?.updateThresholds(thresholds);
  }, [thresholds]);

  // Evaluate telemetry transitions to populate Fault & Alarm History
  const processIncomingTelemetry = useCallback(
    (nextTelemetry, isSim = false) => {
      setTelemetry(nextTelemetry);
      setLastCommTime(nextTelemetry.timestamp || Date.now());

      const prev = prevStateRef.current;
      const elec = getElectricalStatus(nextTelemetry, thresholds, true);

      if (nextTelemetry.trip && !prev.trip) {
        addAlarm(
          'TRIP',
          nextTelemetry.tripReason || 'Motor trip / fault activated',
          'fault',
          isSim
        );
      } else if (!nextTelemetry.trip && prev.trip) {
        addAlarm('RESET', 'Trip / fault condition cleared', 'success', isSim);
      }

      if (elec.overload && !prev.overload) {
        addAlarm(
          'OVERLOAD',
          `Motor current ${nextTelemetry.current?.toFixed(2)}A exceeded limit (${thresholds.overloadCurrentA}A)`,
          'warning',
          isSim
        );
      }

      if (elec.supplyTone !== prev.supplyTone && prev.supplyTone !== 'muted') {
        if (elec.supplyTone === 'danger' || elec.supplyTone === 'warning') {
          addAlarm(
            'POWER',
            `${elec.supplyLabel}: AC voltage at ${nextTelemetry.voltage?.toFixed(1) ?? '--'}V`,
            elec.supplyTone === 'danger' ? 'fault' : 'warning',
            isSim
          );
        } else if (elec.supplyTone === 'success') {
          addAlarm('POWER', 'AC mains voltage restored to nominal range', 'success', isSim);
        }
      }

      const ohLow =
        nextTelemetry.overheadLevel !== null && nextTelemetry.overheadLevel < 25;
      const sumpLow =
        nextTelemetry.sumpLevel !== null && nextTelemetry.sumpLevel < 25;

      if (ohLow && !prev.overheadLow) {
        addAlarm(
          'TANK_OH',
          `Overhead tank level LOW (${nextTelemetry.overheadLevel.toFixed(0)}%)`,
          'warning',
          isSim
        );
      }
      if (sumpLow && !prev.sumpLow) {
        addAlarm(
          'TANK_SUMP',
          `Sump tank level LOW (${nextTelemetry.sumpLevel.toFixed(0)}%)`,
          'warning',
          isSim
        );
      }

      if (
        !nextTelemetry.manualMode &&
        !nextTelemetry.trip &&
        nextTelemetry.motorRunning &&
        !prev.motorRunning &&
        nextTelemetry.overheadLevel !== null &&
        nextTelemetry.overheadLevel <= (thresholds.overheadLowPct ?? 25)
      ) {
        addAlarm(
          'AUTO_ON',
          `Overhead tank LOW (${nextTelemetry.overheadLevel.toFixed(0)}%) — Auto-started pump motor`,
          'success',
          isSim
        );
      } else if (
        !nextTelemetry.manualMode &&
        !nextTelemetry.trip &&
        !nextTelemetry.motorRunning &&
        prev.motorRunning &&
        nextTelemetry.overheadLevel !== null &&
        nextTelemetry.overheadLevel >= thresholds.overheadFullPct
      ) {
        addAlarm(
          'AUTO_OFF',
          `Overhead tank FULL (${nextTelemetry.overheadLevel.toFixed(0)}%) — Auto-stopped pump motor`,
          'success',
          isSim
        );
      }

      prevStateRef.current = {
        trip: nextTelemetry.trip,
        overload: elec.overload,
        overheadLow: ohLow,
        sumpLow: sumpLow,
        supplyTone: elec.supplyTone,
        motorRunning: nextTelemetry.motorRunning,
      };
    },
    [thresholds, addAlarm]
  );

  const resetPrevTelemetryFlags = () => {
    prevStateRef.current = {
      trip: false,
      overload: false,
      overheadLow: false,
      sumpLow: false,
      supplyTone: 'muted',
      motorRunning: false,
    };
  };

  // Disconnect active hardware transports
  const disconnectHardware = useCallback(
    (logReason = '') => {
      wifiRef.current?.disconnect();
      bleRef.current?.disconnect();
      setMode(CONNECTIVITY_MODES.DISCONNECTED);
      setConnectionState(CONNECTION_STATES.DISCONNECTED);
      setConnectionError('');
      setBleDeviceName('');
      if (!demoMode) {
        setTelemetry(EMPTY_TELEMETRY);
        setLastCommTime(null);
      }
      resetPrevTelemetryFlags();
      if (logReason) {
        addAlarm('CONN', logReason, 'info', false);
      }
    },
    [demoMode, addAlarm]
  );

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      wifiRef.current?.disconnect();
      bleRef.current?.disconnect();
    };
  }, []);

  // Demo Mode Simulation Loop
  useEffect(() => {
    if (!demoMode) return undefined;

    resetPrevTelemetryFlags();
    const initial = simRef.current.getState();
    processIncomingTelemetry(initial, true);

    const interval = setInterval(() => {
      const next = simRef.current.step(1);
      processIncomingTelemetry(next, true);
    }, 1000);

    return () => clearInterval(interval);
  }, [demoMode, processIncomingTelemetry]);

  // Connect Wi-Fi ESP32
  const handleConnectWifi = async () => {
    if (demoMode) {
      setDemoMode(false);
    }
    bleRef.current.disconnect();
    wifiRef.current.disconnect();
    resetPrevTelemetryFlags();

    setMode(CONNECTIVITY_MODES.WIFI);
    setConnectionState(CONNECTION_STATES.CONNECTING);
    setConnectionError('');

    try {
      await wifiRef.current.connect(settings.wifi, {
        onTelemetry: (data) => {
          setConnectionState(CONNECTION_STATES.CONNECTED);
          setConnectionError('');
          processIncomingTelemetry(data, false);
        },
        onError: (errMsg) => {
          setConnectionError(errMsg);
        },
        onDisconnect: (reason) => {
          setConnectionState(CONNECTION_STATES.ERROR);
          setConnectionError(reason);
          setTelemetry(EMPTY_TELEMETRY);
          addAlarm('WIFI_ERR', reason, 'fault', false);
        },
      });
      setConnectionState(CONNECTION_STATES.CONNECTED);
      addAlarm(
        'WIFI_OK',
        `Connected to ESP32 via Wi-Fi (${settings.wifi.protocol.toUpperCase()} ${settings.wifi.host}:${settings.wifi.port})`,
        'success',
        false
      );
    } catch (err) {
      setConnectionState(CONNECTION_STATES.ERROR);
      setConnectionError(err.message);
      setTelemetry(EMPTY_TELEMETRY);
      addAlarm('WIFI_ERR', err.message, 'fault', false);
    }
  };

  // Connect Bluetooth Low Energy ESP32
  const handleConnectBle = async () => {
    if (demoMode) {
      setDemoMode(false);
    }
    wifiRef.current.disconnect();
    bleRef.current.disconnect();
    resetPrevTelemetryFlags();

    setMode(CONNECTIVITY_MODES.BLUETOOTH);
    setConnectionState(CONNECTION_STATES.CONNECTING);
    setConnectionError('');

    try {
      const deviceInfo = await bleRef.current.connect(settings.ble, {
        onTelemetry: (data) => {
          setConnectionState(CONNECTION_STATES.CONNECTED);
          setConnectionError('');
          processIncomingTelemetry(data, false);
        },
        onError: (errMsg) => {
          setConnectionError(errMsg);
          addAlarm('BLE_ERR', errMsg, 'warning', false);
        },
        onDisconnect: (reason) => {
          setMode(CONNECTIVITY_MODES.DISCONNECTED);
          setConnectionState(CONNECTION_STATES.DISCONNECTED);
          setBleDeviceName('');
          setTelemetry(EMPTY_TELEMETRY);
          addAlarm('BLE_DISC', reason, 'warning', false);
        },
      });

      setBleDeviceName(deviceInfo.deviceName);
      setConnectionState(CONNECTION_STATES.CONNECTED);
      addAlarm(
        'BLE_OK',
        `Connected to ESP32 BLE device "${deviceInfo.deviceName}"`,
        'success',
        false
      );
    } catch (err) {
      setConnectionState(CONNECTION_STATES.ERROR);
      setConnectionError(err.message);
      setTelemetry(EMPTY_TELEMETRY);
      addAlarm('BLE_ERR', err.message, 'fault', false);
    }
  };

  const handleSelectMode = (nextMode) => {
    if (nextMode === CONNECTIVITY_MODES.DISCONNECTED) {
      disconnectHardware('Hardware link disconnected by operator.');
    } else if (nextMode === CONNECTIVITY_MODES.WIFI) {
      handleConnectWifi();
    } else if (nextMode === CONNECTIVITY_MODES.BLUETOOTH) {
      handleConnectBle();
    }
  };

  const handleToggleDemo = () => {
    if (!demoMode) {
      // Entering Demo Mode disconnects real hardware so readings stay unambiguous
      wifiRef.current.disconnect();
      bleRef.current.disconnect();
      setMode(CONNECTIVITY_MODES.DISCONNECTED);
      setConnectionState(CONNECTION_STATES.DISCONNECTED);
      setConnectionError('');
      setDemoMode(true);
      addAlarm('DEMO', 'Demo Simulation Mode enabled (simulated telemetry)', 'warning', true);
    } else {
      setDemoMode(false);
      setTelemetry(EMPTY_TELEMETRY);
      setLastCommTime(null);
      resetPrevTelemetryFlags();
      addAlarm('DEMO', 'Demo Simulation Mode disabled', 'info', false);
    }
  };

  // Send control command to Demo Simulator or connected ESP32
  const dispatchCommand = async (cmdType, extra = {}, logLabel = '') => {
    const cmdObj = buildCommand(cmdType, extra);

    if (demoMode) {
      try {
        const next = simRef.current.handleCommand(cmdObj);
        processIncomingTelemetry(next, true);
        if (logLabel) addAlarm('CMD', logLabel, 'info', true);
      } catch (err) {
        addAlarm('CMD_ERR', err.message, 'fault', true);
      }
      return;
    }

    if (connectionState !== CONNECTION_STATES.CONNECTED) {
      setConnectionError('Cannot send command: No active ESP32 connection.');
      return;
    }

    setCommandBusy(true);
    try {
      if (mode === CONNECTIVITY_MODES.WIFI) {
        await wifiRef.current.sendCommand(cmdObj);
      } else if (mode === CONNECTIVITY_MODES.BLUETOOTH) {
        await bleRef.current.sendCommand(cmdObj);
      }
      if (logLabel) addAlarm('CMD', logLabel, 'info', false);
    } catch (err) {
      setConnectionError(err.message);
      addAlarm('CMD_ERR', err.message, 'fault', false);
    } finally {
      setCommandBusy(false);
    }
  };

  const handleMotorToggle = (turnOn) => {
    dispatchCommand(
      turnOn ? 'MOTOR_ON' : 'MOTOR_OFF',
      { motor: turnOn },
      turnOn ? 'Operator commanded MOTOR ON' : 'Operator commanded MOTOR OFF'
    );
  };

  const handleResetTrip = () => {
    dispatchCommand('RESET_TRIP', {}, 'Operator issued TRIP RESET');
  };

  const handleToggleManualMode = (enableManual) => {
    dispatchCommand(
      'SET_MANUAL',
      { manualMode: enableManual },
      enableManual ? 'Manual Override ENABLED' : 'Auto Safety Interlock RESTORED'
    );
  };

  const handleInjectFault = (faultType) => {
    if (!demoMode) return;
    const next = simRef.current.injectFault(faultType);
    processIncomingTelemetry(next, true);
  };

  const handleSetSimLevels = (levels) => {
    if (!demoMode) return;
    const next = simRef.current.setLevels(levels);
    processIncomingTelemetry(next, true);
  };

  const isHardwareConnected =
    !demoMode &&
    mode !== CONNECTIVITY_MODES.DISCONNECTED &&
    connectionState === CONNECTION_STATES.CONNECTED;
  const isDataActive = demoMode || isHardwareConnected;

  return (
    <div className="scada-grid-bg flex min-h-screen flex-col text-slate-100">
      <ScadaHeader
        now={now}
        mode={mode}
        connectionState={connectionState}
        demoMode={demoMode}
        lastCommTime={lastCommTime}
        bleDeviceName={bleDeviceName}
        wifiHost={`${settings.wifi.host}:${settings.wifi.port}`}
        onSelectMode={handleSelectMode}
        onToggleDemo={handleToggleDemo}
      />

      {/* Mode Distinction Banner */}
      {demoMode ? (
        <div className="border-b border-amber-500/40 bg-amber-500/10 px-4 py-1.5">
          <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2 text-xs text-amber-200">
            <span className="flex items-center gap-2 font-medium">
              <FlaskConical className="h-4 w-4 text-amber-400" />
              <span>
                <strong>DEMO SIMULATION MODE ACTIVE:</strong> Tank levels, voltage, current, and
                faults are simulated locally. Hardware ESP32 telemetry is disconnected.
              </span>
            </span>
            <button
              type="button"
              onClick={handleToggleDemo}
              className="rounded border border-amber-400/50 bg-amber-500/20 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-amber-100 hover:bg-amber-500/30"
            >
              Exit Demo
            </button>
          </div>
        </div>
      ) : !isHardwareConnected ? (
        <div className="border-b border-slate-800 bg-slate-900/80 px-4 py-1.5">
          <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
            <span className="flex items-center gap-2">
              <WifiOff className="h-4 w-4 text-slate-400" />
              <span>
                Hardware disconnected — live sensor values remain blank until ESP32 connects via{' '}
                <strong>Wi-Fi</strong> or <strong>Bluetooth (BLE)</strong>, or enable{' '}
                <strong>Demo Mode</strong> to test the SCADA interface.
              </span>
            </span>
            <button
              type="button"
              onClick={handleToggleDemo}
              className="rounded border border-sky-500/40 bg-sky-500/15 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-sky-300 hover:bg-sky-500/25"
            >
              Launch Demo Mode
            </button>
          </div>
        </div>
      ) : null}

      {/* Main Single-Screen SCADA Workspace */}
      <main className="mx-auto w-full max-w-[1600px] flex-1 space-y-4 p-4">
        {/* Top Row: Tanks + Motor Control + Electrical Monitoring */}
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          {/* Water Tanks & Hydraulic Flow Bridge */}
          <div className="flex flex-col gap-3 xl:col-span-5">
            <div className="grid flex-1 grid-cols-1 gap-4 sm:grid-cols-2">
              <WaterTankCard
                title="Overhead Tank"
                subtitle="Roof Storage Reservoir"
                level={telemetry.overheadLevel}
                isConnected={isDataActive}
                isSimulated={demoMode}
                isFilling={isDataActive && telemetry.motorRunning}
                thresholdLinePct={thresholds.overheadFullPct}
                thresholdLabel="AUTO-STOP"
              />
              <WaterTankCard
                title="Sump Tank"
                subtitle="Underground Intake Tank"
                level={telemetry.sumpLevel}
                isConnected={isDataActive}
                isSimulated={demoMode}
                isFilling={false}
                thresholdLinePct={thresholds.sumpDryLevelPct}
                thresholdLabel="DRY-RUN"
              />
            </div>

            {/* Hydraulic Flow Line Indicator */}
            <div className="flex items-center justify-between rounded-xl border border-slate-800/90 bg-[#0b1220] px-4 py-2.5 font-mono text-[11px]">
              <div className="flex items-center gap-2 text-slate-300">
                <span className="h-2 w-2 rounded-full bg-sky-400" />
                <span>SUMP INTAKE</span>
              </div>

              <div className="mx-3 flex flex-1 items-center gap-2">
                <svg viewBox="0 0 120 14" className="h-3.5 w-full" preserveAspectRatio="none">
                  <line
                    x1="0"
                    y1="7"
                    x2="120"
                    y2="7"
                    stroke="#1e293b"
                    strokeWidth="4"
                    strokeLinecap="round"
                  />
                  {isDataActive && telemetry.motorRunning && (
                    <line
                      x1="0"
                      y1="7"
                      x2="120"
                      y2="7"
                      stroke="#38bdf8"
                      strokeWidth="3"
                      className="animate-pipe-flow"
                    />
                  )}
                </svg>
                <span
                  className={`shrink-0 rounded border px-2 py-0.5 text-[10px] font-bold ${
                    !isDataActive
                      ? 'border-slate-700 bg-slate-800 text-slate-400'
                      : telemetry.trip
                        ? 'border-red-500/50 bg-red-500/15 text-red-300'
                        : telemetry.motorRunning
                          ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
                          : 'border-slate-700 bg-slate-900 text-slate-400'
                  }`}
                >
                  {!isDataActive
                    ? 'PUMP OFFLINE'
                    : telemetry.trip
                      ? 'FLOW HALTED (TRIP)'
                      : telemetry.motorRunning
                        ? 'PUMPING ACTIVE'
                        : 'FLOW IDLE'}
                </span>
                <svg viewBox="0 0 120 14" className="h-3.5 w-full" preserveAspectRatio="none">
                  <line
                    x1="0"
                    y1="7"
                    x2="120"
                    y2="7"
                    stroke="#1e293b"
                    strokeWidth="4"
                    strokeLinecap="round"
                  />
                  {isDataActive && telemetry.motorRunning && (
                    <line
                      x1="0"
                      y1="7"
                      x2="120"
                      y2="7"
                      stroke="#38bdf8"
                      strokeWidth="3"
                      className="animate-pipe-flow"
                    />
                  )}
                </svg>
              </div>

              <div className="flex items-center gap-1.5 text-slate-300">
                <ArrowRight
                  className={`h-3.5 w-3.5 ${
                    isDataActive && telemetry.motorRunning ? 'text-sky-400' : 'text-slate-600'
                  }`}
                />
                <span>OVERHEAD</span>
              </div>
            </div>
          </div>

          {/* Motor Control & Manual Control */}
          <div className="xl:col-span-4">
            <MotorControlPanel
              telemetry={telemetry}
              isConnected={isDataActive}
              isSimulated={demoMode}
              commandBusy={commandBusy}
              onMotorToggle={handleMotorToggle}
              onResetTrip={handleResetTrip}
              onToggleManualMode={handleToggleManualMode}
              onInjectFault={handleInjectFault}
              onSetSimLevels={handleSetSimLevels}
            />
          </div>

          {/* Electrical Monitoring */}
          <div className="xl:col-span-3">
            <ElectricalMonitorPanel
              telemetry={telemetry}
              thresholds={thresholds}
              isConnected={isDataActive}
              isSimulated={demoMode}
            />
          </div>
        </div>

        {/* Bottom Row: Connection Settings & Fault/Alarm History */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <ConnectionSettingsPanel
              mode={mode}
              connectionState={connectionState}
              connectionError={connectionError}
              lastCommTime={lastCommTime}
              settings={settings}
              thresholds={thresholds}
              onUpdateSettings={setSettings}
              onUpdateThresholds={setThresholds}
              onConnectWifi={handleConnectWifi}
              onConnectBle={handleConnectBle}
              onDisconnect={() => disconnectHardware('Hardware link disconnected.')}
              onOpenProtocolModal={() => setProtocolModalOpen(true)}
            />
          </div>

          <div className="lg:col-span-6">
            <AlarmHistoryPanel
              alarms={alarms}
              onClearAlarms={() => {
                setAlarms([]);
                saveToStorage(KEYS.ALARMS, []);
              }}
            />
          </div>
        </div>
      </main>

      {/* Footer Status Strip */}
      <footer className="border-t border-slate-800/80 bg-[#080e1a]/90 px-4 py-2 text-[11px] text-slate-500">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-2 font-mono">
          <span className="flex items-center gap-1.5">
            <Cpu className="h-3.5 w-3.5 text-sky-500" />
            WLMS v1.0 • ESP32 Wi-Fi (HTTP/WS) &amp; Web Bluetooth BLE Ready • Local Browser Storage
          </span>
          <span>
            SOURCE:{' '}
            <strong className={demoMode ? 'text-amber-300' : isHardwareConnected ? 'text-emerald-400' : 'text-slate-400'}>
              {demoMode ? 'SIMULATED DEMO ENGINE' : isHardwareConnected ? `ESP32 (${mode})` : 'NONE'}
            </strong>
          </span>
        </div>
      </footer>

      <ProtocolModal
        open={protocolModalOpen}
        onClose={() => setProtocolModalOpen(false)}
        settings={settings}
      />
    </div>
  );
}
