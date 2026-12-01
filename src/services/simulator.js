import { DEFAULT_THRESHOLDS } from './protocol.js';

/**
 * Physical Water Pump & Electrical Simulation Engine for Demo Mode.
 * Clearly isolated from real ESP32 hardware telemetry.
 */
export function createSimulator(initialThresholds = DEFAULT_THRESHOLDS) {
  let thresholds = { ...initialThresholds };
  let faultInjection = null; // null | 'OVERLOAD' | 'LOW_VOLTAGE' | 'HIGH_VOLTAGE' | 'POWER_LOSS'

  let state = {
    overheadLevel: 46.0,
    sumpLevel: 74.0,
    voltage: 231.2,
    current: 0.0,
    motorRunning: false,
    powerOn: true,
    trip: false,
    tripReason: '',
    overload: false,
    manualMode: false,
    timestamp: Date.now(),
  };

  function updateThresholds(next) {
    thresholds = { ...thresholds, ...next };
  }

  function step(dtSeconds = 1) {
    // Voltage simulation
    const jitter = (Math.random() - 0.5) * 2.2;
    let voltage = 230.5 + jitter;
    let powerOn = true;

    if (faultInjection === 'POWER_LOSS') {
      voltage = 0.0;
      powerOn = false;
    } else if (faultInjection === 'LOW_VOLTAGE') {
      voltage = 168.0 + jitter;
    } else if (faultInjection === 'HIGH_VOLTAGE') {
      voltage = 272.0 + jitter;
    }

    let motorRunning = state.motorRunning && powerOn && !state.trip;
    let trip = state.trip;
    let tripReason = state.tripReason;
    let overload = false;
    let current = 0.0;
    let overheadLevel = state.overheadLevel;
    let sumpLevel = state.sumpLevel;

    // Auto-trip on severe power loss while motor was running
    if (state.motorRunning && !powerOn) {
      motorRunning = false;
      trip = true;
      tripReason = 'POWER SUPPLY LOSS';
    }

    // Auto-start in Auto Mode when Overhead Tank drops to LOW and Sump has safe water
    const autoLowPct = thresholds.overheadLowPct ?? 25;
    if (
      !motorRunning &&
      !state.manualMode &&
      powerOn &&
      !trip &&
      !faultInjection &&
      voltage >= thresholds.minVoltageV &&
      voltage <= thresholds.maxVoltageV &&
      overheadLevel <= autoLowPct &&
      sumpLevel >= thresholds.sumpDryLevelPct
    ) {
      motorRunning = true;
    }

    if (motorRunning) {
      // Simulate pump electrical load
      if (faultInjection === 'OVERLOAD') {
        current = Number((thresholds.overloadCurrentA + 1.8 + Math.random() * 0.6).toFixed(2));
        overload = true;
        motorRunning = false;
        trip = true;
        tripReason = `MOTOR OVERLOAD (${current}A >= ${thresholds.overloadCurrentA}A)`;
      } else if (voltage < thresholds.minVoltageV) {
        current = Number((5.8 + Math.random() * 0.4).toFixed(2));
        motorRunning = false;
        trip = true;
        tripReason = `UNDER-VOLTAGE TRIP (${voltage.toFixed(1)}V)`;
      } else if (voltage > thresholds.maxVoltageV) {
        current = Number((5.5 + Math.random() * 0.4).toFixed(2));
        motorRunning = false;
        trip = true;
        tripReason = `OVER-VOLTAGE TRIP (${voltage.toFixed(1)}V)`;
      } else {
        current = Number((4.85 + (Math.random() - 0.5) * 0.35).toFixed(2));
        // Pump water from sump to overhead
        overheadLevel = Math.min(100, overheadLevel + 2.2 * dtSeconds);
        sumpLevel = Math.max(0, sumpLevel - 1.6 * dtSeconds);

        // Dry-run safety trip applies in BOTH Auto and Manual modes when Sump is LOW
        if (sumpLevel < thresholds.sumpDryLevelPct) {
          motorRunning = false;
          trip = true;
          tripReason = `SUMP LOW / DRY-RUN TRIP (<${thresholds.sumpDryLevelPct}%)`;
        } else if (!state.manualMode && overheadLevel >= thresholds.overheadFullPct) {
          motorRunning = false;
        }
      }
    } else {
      // Passive water consumption from overhead tank when pump is idle
      overheadLevel = Math.max(5, overheadLevel - 0.35 * dtSeconds);
      sumpLevel = Math.min(92, sumpLevel + 0.25 * dtSeconds);
      current = powerOn ? 0.0 : 0.0;
    }

    state = {
      ...state,
      overheadLevel: Math.round(overheadLevel * 10) / 10,
      sumpLevel: Math.round(sumpLevel * 10) / 10,
      voltage: Math.round(voltage * 10) / 10,
      current,
      motorRunning,
      powerOn,
      trip,
      tripReason,
      overload,
      timestamp: Date.now(),
    };

    return { ...state };
  }

  function handleCommand(cmdObj) {
    const { command, manualMode } = cmdObj;
    switch (command) {
      case 'MOTOR_ON': {
        if (state.trip) {
          throw new Error('Cannot start motor while TRIP/FAULT is active. Reset trip first.');
        }
        if (!state.powerOn) {
          throw new Error('Cannot start motor: No AC mains supply.');
        }
        if (state.sumpLevel < thresholds.sumpDryLevelPct) {
          state = {
            ...state,
            motorRunning: false,
            trip: true,
            tripReason: `SUMP LOW / DRY-RUN TRIP (<${thresholds.sumpDryLevelPct}%)`,
            timestamp: Date.now(),
          };
          return { ...state };
        }
        state = { ...state, motorRunning: true, timestamp: Date.now() };
        return { ...state };
      }
      case 'MOTOR_OFF': {
        const autoLowPct = thresholds.overheadLowPct ?? 25;
        // If operator stops motor while overhead tank is low in Auto Mode, switch to Manual so auto-start doesn't immediately re-enable it
        const keepStoppedInManual = !state.manualMode && state.overheadLevel <= autoLowPct;
        state = {
          ...state,
          motorRunning: false,
          manualMode: keepStoppedInManual ? true : state.manualMode,
          timestamp: Date.now(),
        };
        return { ...state };
      }
      case 'RESET_TRIP':
        faultInjection = null;
        state = {
          ...state,
          trip: false,
          tripReason: '',
          overload: false,
          powerOn: true,
          voltage: 230.5,
          timestamp: Date.now(),
        };
        return { ...state };
      case 'SET_MANUAL':
        state = { ...state, manualMode: Boolean(manualMode), timestamp: Date.now() };
        return { ...state };
      default:
        return { ...state };
    }
  }

  function injectFault(type) {
    if (type === 'DRY_RUN') {
      faultInjection = null;
      state = {
        ...state,
        sumpLevel: Math.max(2, thresholds.sumpDryLevelPct - 5),
        motorRunning: false,
        trip: true,
        tripReason: 'SIMULATED SUMP DRY-RUN FAULT',
        timestamp: Date.now(),
      };
      return { ...state };
    }

    faultInjection = type;
    if (type === 'OVERLOAD') {
      state = {
        ...state,
        motorRunning: false,
        overload: true,
        trip: true,
        current: Number((thresholds.overloadCurrentA + 2.1).toFixed(2)),
        tripReason: `SIMULATED OVERLOAD TRIP (${(thresholds.overloadCurrentA + 2.1).toFixed(1)}A)`,
        timestamp: Date.now(),
      };
    } else if (type === 'LOW_VOLTAGE') {
      state = {
        ...state,
        voltage: 168.0,
        motorRunning: false,
        trip: true,
        tripReason: 'SIMULATED UNDER-VOLTAGE TRIP (168.0V)',
        timestamp: Date.now(),
      };
    } else if (type === 'HIGH_VOLTAGE') {
      state = {
        ...state,
        voltage: 272.0,
        motorRunning: false,
        trip: true,
        tripReason: 'SIMULATED OVER-VOLTAGE TRIP (272.0V)',
        timestamp: Date.now(),
      };
    } else if (type === 'POWER_LOSS') {
      state = {
        ...state,
        voltage: 0.0,
        current: 0.0,
        powerOn: false,
        motorRunning: false,
        trip: true,
        tripReason: 'SIMULATED MAINS POWER LOSS',
        timestamp: Date.now(),
      };
    }
    return { ...state };
  }

  function setLevels({ overheadLevel, sumpLevel }) {
    const nextOverhead =
      overheadLevel !== undefined ? Number(overheadLevel) : state.overheadLevel;
    const nextSump =
      sumpLevel !== undefined ? Number(sumpLevel) : state.sumpLevel;
    const autoLowPct = thresholds.overheadLowPct ?? 25;

    let nextMotorRunning = state.motorRunning;
    let nextTrip = state.trip;
    let nextTripReason = state.tripReason;

    if (nextMotorRunning && nextSump < thresholds.sumpDryLevelPct) {
      nextMotorRunning = false;
      nextTrip = true;
      nextTripReason = `SUMP LOW / DRY-RUN TRIP (<${thresholds.sumpDryLevelPct}%)`;
    } else if (!state.manualMode && state.powerOn && !state.trip && !faultInjection) {
      if (nextOverhead <= autoLowPct && nextSump >= thresholds.sumpDryLevelPct) {
        nextMotorRunning = true;
      } else if (nextOverhead >= thresholds.overheadFullPct) {
        nextMotorRunning = false;
      }
    }

    state = {
      ...state,
      overheadLevel: nextOverhead,
      sumpLevel: nextSump,
      motorRunning: nextMotorRunning,
      trip: nextTrip,
      tripReason: nextTripReason,
      timestamp: Date.now(),
    };
    return { ...state };
  }

  function getState() {
    return { ...state };
  }

  return {
    step,
    handleCommand,
    injectFault,
    setLevels,
    getState,
    updateThresholds,
  };
}
