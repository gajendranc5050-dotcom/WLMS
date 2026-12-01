# WLMS — Smart Water Level Monitoring & Motor Control System (v1.0)

An industrial SCADA web application built with **Vite + React + Tailwind CSS** for monitoring and controlling an ESP32-based water pump system over **Wi-Fi (HTTP REST / WebSocket)** and **Bluetooth Low Energy (Web Bluetooth GATT)**.

## Features

- **Dual Wireless Connectivity**:
  - **Wi-Fi Mode**: Local network HTTP REST polling or WebSocket live telemetry with configurable IP, port, poll interval, and timeout handling.
  - **Bluetooth Mode**: Direct Web Bluetooth API (BLE GATT) connection from supported browsers (Chrome/Edge desktop & Android) to ESP32.
  - **Disconnected Mode**: Blank hardware readings until real hardware connects or Demo Mode is explicitly enabled.
- **Motor Control & Safety**:
  - Industrial Motor ON/OFF switch and dedicated Start/Stop controls.
  - Motor Running, Power Supply, and Trip/Fault LED indicators.
  - Manual Override vs Auto Safety Interlock toggle and Trip Reset.
- **Animated Water Level Monitoring**:
  - Overhead Tank & Sump Tank with animated SVG waves, bubble physics when filling, percentages, and `LOW` / `MEDIUM` / `FULL` status badges.
- **Electrical Monitoring**:
  - AC Voltage (`V`), Motor Current (`A`), Power Supply status, Overload warning, and Trip relay indicators.
- **Demo / Simulation Mode**:
  - Interactive pump physics simulation, tank level sliders, and fault injection (Overload, Dry-Run, Low/High Voltage, Power Loss) clearly labeled as simulated.
- **Local Persistence**:
  - Connection settings, safety thresholds, and Fault & Alarm History persisted in browser `localStorage` (no backend or login required).

## Quick Start

```bash
npm install
npm run dev
```

To create a production build:

```bash
npm run build
```
