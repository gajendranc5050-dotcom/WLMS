/*
 * WLMS v1.0 — Smart Water Level Monitoring & Motor Control System
 * ESP32 Firmware (Wi-Fi HTTP REST API + BLE GATT Server + Physical Panel Controls)
 *
 * Compatible with the WLMS Vite + React SCADA Dashboard & Android APK
 *
 * Libraries required:
 *   - Built-in ESP32 Arduino Core 4.0+ libraries ONLY (WiFi, WebServer, BLE)
 *   - No external libraries required!
 */

#include <WiFi.h>
#include <WebServer.h>
#include <BLE.h>

// ===================== 1. WI-FI CONFIGURATION =====================
// Choose STA (connect to your router) or AP (ESP32 creates hotspot 192.168.4.1)
const bool USE_AP_MODE = true;
const char* WIFI_SSID = "WLMS-ESP32";       // For AP mode or your router SSID
const char* WIFI_PASS = "12345678";         // Min 8 chars for AP mode

// ===================== 2. BLE GATT UUIDs (Match WLMS Web App) =====================
#define BLE_DEVICE_NAME        "WLMS-ESP32"
#define SERVICE_UUID           "4fafc201-1fb5-459e-8fcc-c5c9c331914b"
#define TELEMETRY_CHAR_UUID    "beb5483e-36e1-4688-b7f5-ea07361b26a8"
#define COMMAND_CHAR_UUID      "cba1d466-344c-4be3-ab3f-189f80dd7518"

// ===================== 3. PINOUT DEFINITIONS =====================
// Overhead Tank Ultrasonic (JSN-SR04T / HC-SR04)
const int PIN_OH_TRIG     = 13;
const int PIN_OH_ECHO     = 12; // Use 5V -> 3.3V resistor divider (1k + 2k to GND)

// Sump Tank Ultrasonic (JSN-SR04T / HC-SR04)
const int PIN_SUMP_TRIG   = 14;
const int PIN_SUMP_ECHO   = 27; // Use 5V -> 3.3V resistor divider (1k + 2k to GND)

// Analog Sensors (ADC1 pins — safe when Wi-Fi is active)
const int PIN_VOLTAGE     = 34; // ZMPT101B AC Voltage sensor
const int PIN_CURRENT     = 35; // ACS712 / SCT-013 Motor Current sensor

// Outputs & Local Panel LEDs
const int PIN_RELAY       = 26; // Relay module IN (drives 230V pump contactor)
const int PIN_LED_MOTOR   = 25; // Green LED: Motor ON
const int PIN_LED_TRIP    = 33; // Red LED: Trip / Fault
const int PIN_LED_MANUAL  = 21; // Yellow LED: ON = Manual Mode, OFF = Auto Mode

// Physical Control Panel Switches (All wired between GPIO and GND, INPUT_PULLUP)
const int PIN_BTN_RESET   = 32; // Pushbutton: Clear Trip / Fault
const int PIN_SW_MODE     = 18; // Toggle Switch: CLOSED (LOW) = Manual, OPEN (HIGH) = Auto
const int PIN_BTN_START   = 19; // Green Pushbutton: Manual Motor START
const int PIN_BTN_STOP    = 23; // Red Pushbutton: Manual Motor STOP / Emergency Stop

// Set true if your relay module turns ON with LOW signal (common optocoupler relays)
const bool RELAY_ACTIVE_LOW = false;

// ===================== 4. TANK & SAFETY THRESHOLDS =====================
// Measure your physical tank height (cm) from sensor to empty bottom and sensor to full top
const float OH_EMPTY_CM   = 120.0;
const float OH_FULL_CM    = 20.0;
const float SUMP_EMPTY_CM = 150.0;
const float SUMP_FULL_CM  = 20.0;

const float OVERHEAD_LOW_PCT  = 25.0;  // Auto-Start threshold
const float OVERHEAD_FULL_PCT = 95.0;  // Auto-Stop threshold
const float SUMP_DRY_PCT      = 25.0;  // Dry-Run Trip threshold (Auto & Manual)
const float OVERLOAD_AMPS     = 8.5;   // Motor overload trip limit (A)
const float MIN_VOLTAGE_V     = 195.0; // Under-voltage trip limit (V)
const float MAX_VOLTAGE_V     = 255.0; // Over-voltage trip limit (V)

// Calibration multipliers (adjust during hardware testing with multimeter)
const float VOLTAGE_CAL = 230.0 / 1100.0; // Tune for your ZMPT101B output
const float CURRENT_CAL = 0.0264;         // Tune for ACS712 20A/30A or SCT-013

// ===================== 5. GLOBAL STATE =====================
WebServer server(80);
static const BLEUUID SVC_UUID(SERVICE_UUID);
static const BLEUUID TELEMETRY_UUID(TELEMETRY_CHAR_UUID);
static const BLEUUID COMMAND_UUID(COMMAND_CHAR_UUID);
BLECharacteristic telemetryChr;
BLECharacteristic commandChr;
bool bleClientConnected = false;

float overheadLevel = 50.0;
float sumpLevel     = 70.0;
float acVoltage     = 230.0;
float motorCurrent  = 0.0;

bool motorRunning = false;
bool powerOn      = true;
bool tripActive   = false;
bool overloadFlag = false;
bool manualMode   = false;
String tripReason = "";

int lastModeSwitchReading = HIGH;
unsigned long lastSampleMs = 0;
unsigned long lastBleNotifyMs = 0;
unsigned long lastButtonMs = 0;

// ===================== HARDWARE HELPERS =====================
void setRelayOutput(bool on) {
  motorRunning = on;
  int level = RELAY_ACTIVE_LOW ? (on ? LOW : HIGH) : (on ? HIGH : LOW);
  digitalWrite(PIN_RELAY, level);
  digitalWrite(PIN_LED_MOTOR, on ? HIGH : LOW);
}

void setManualMode(bool isManual) {
  manualMode = isManual;
  digitalWrite(PIN_LED_MANUAL, isManual ? HIGH : LOW);
}

void triggerTrip(const String& reason) {
  setRelayOutput(false);
  tripActive = true;
  tripReason = reason;
  digitalWrite(PIN_LED_TRIP, HIGH);
  Serial.println("[TRIP] " + reason);
}

void clearTrip() {
  tripActive = false;
  overloadFlag = false;
  tripReason = "";
  digitalWrite(PIN_LED_TRIP, LOW);
  Serial.println("[RESET] Trip cleared");
}

void tryStartMotor(const char* source) {
  if (tripActive) {
    Serial.println(String("[") + source + "] Blocked: Trip active");
    return;
  }
  if (!powerOn) {
    Serial.println(String("[") + source + "] Blocked: No AC power");
    return;
  }
  // Sump Dry-Run safety protection applies in BOTH Auto and Manual modes
  if (sumpLevel < SUMP_DRY_PCT) {
    triggerTrip("SUMP LOW / DRY-RUN TRIP (<25%)");
    return;
  }
  setRelayOutput(true);
  Serial.println(String("[") + source + "] Motor STARTED");
}

void stopMotor(const char* source) {
  setRelayOutput(false);
  // If stopped manually while Overhead is low in Auto mode, latch Manual mode so Auto doesn't immediately restart it
  if (!manualMode && overheadLevel <= OVERHEAD_LOW_PCT) {
    setManualMode(true);
  }
  Serial.println(String("[") + source + "] Motor STOPPED");
}

float readTankPercent(int trigPin, int echoPin, float emptyCm, float fullCm) {
  digitalWrite(trigPin, LOW);
  delayMicroseconds(2);
  digitalWrite(trigPin, HIGH);
  delayMicroseconds(10);
  digitalWrite(trigPin, LOW);

  long duration = pulseIn(echoPin, HIGH, 30000); // 30ms timeout (~5m)
  if (duration == 0) return -1.0;

  float distCm = (duration * 0.0343f) / 2.0f;
  float pct = ((emptyCm - distCm) / (emptyCm - fullCm)) * 100.0f;
  if (pct < 0.0f) pct = 0.0f;
  if (pct > 100.0f) pct = 100.0f;
  return pct;
}

float readRmsAdc(int pin, int samples = 200) {
  float sumSq = 0.0;
  long sum = 0;
  int raw[200];
  if (samples > 200) samples = 200;

  for (int i = 0; i < samples; i++) {
    raw[i] = analogRead(pin);
    sum += raw[i];
    delayMicroseconds(200);
  }
  float mean = (float)sum / samples;
  for (int i = 0; i < samples; i++) {
    float diff = raw[i] - mean;
    sumSq += diff * diff;
  }
  return sqrt(sumSq / samples);
}

String buildTelemetryJson() {
  String safeReason = tripReason;
  safeReason.replace("\\", "\\\\");
  safeReason.replace("\"", "\\\"");

  String out = "{";
  out += "\"overheadLevel\":" + String(overheadLevel, 1) + ",";
  out += "\"sumpLevel\":" + String(sumpLevel, 1) + ",";
  out += "\"voltage\":" + String(acVoltage, 1) + ",";
  out += "\"current\":" + String(motorCurrent, 2) + ",";
  out += "\"motorRunning\":" + String(motorRunning ? "true" : "false") + ",";
  out += "\"powerOn\":" + String(powerOn ? "true" : "false") + ",";
  out += "\"trip\":" + String(tripActive ? "true" : "false") + ",";
  out += "\"tripReason\":\"" + safeReason + "\",";
  out += "\"overload\":" + String(overloadFlag ? "true" : "false") + ",";
  out += "\"manualMode\":" + String(manualMode ? "true" : "false") + ",";
  out += "\"timestamp\":" + String(millis());
  out += "}";
  return out;
}

void processCommandJson(const String& body) {
  if (body.indexOf("\"MOTOR_ON\"") >= 0) {
    Serial.println("[CMD] Received: MOTOR_ON");
    tryStartMotor("APP");
  } else if (body.indexOf("\"MOTOR_OFF\"") >= 0) {
    Serial.println("[CMD] Received: MOTOR_OFF");
    stopMotor("APP");
  } else if (body.indexOf("\"RESET_TRIP\"") >= 0) {
    Serial.println("[CMD] Received: RESET_TRIP");
    clearTrip();
  } else if (body.indexOf("\"SET_MANUAL\"") >= 0) {
    bool reqManual = (body.indexOf("\"manualMode\":true") >= 0 || body.indexOf("\"manualMode\": true") >= 0);
    Serial.println(String("[CMD] Received: SET_MANUAL -> ") + (reqManual ? "MANUAL" : "AUTO"));
    setManualMode(reqManual);
  } else {
    Serial.println("[CMD] Unrecognized payload: " + body);
  }
}

// ===================== PHYSICAL PANEL SWITCH HANDLER =====================
void handlePhysicalSwitches() {
  unsigned long now = millis();

  // 1. Auto / Manual Selector Toggle Switch (GPIO 18) — responds whenever flipped
  int modeReading = digitalRead(PIN_SW_MODE);
  if (modeReading != lastModeSwitchReading && (now - lastButtonMs > 120)) {
    lastButtonMs = now;
    lastModeSwitchReading = modeReading;
    bool switchManual = (modeReading == LOW);
    setManualMode(switchManual);
    Serial.println(switchManual ? "[PANEL] Switched to MANUAL Mode" : "[PANEL] Switched to AUTO Mode");
  }

  // 2. Trip Reset Pushbutton (GPIO 32)
  if (digitalRead(PIN_BTN_RESET) == LOW && tripActive && (now - lastButtonMs > 250)) {
    lastButtonMs = now;
    clearTrip();
  }

  // 3. Red STOP Pushbutton (GPIO 23) — stops motor anytime (switches to Manual if pressed during Auto fill)
  if (digitalRead(PIN_BTN_STOP) == LOW && (now - lastButtonMs > 250)) {
    lastButtonMs = now;
    if (motorRunning) {
      stopMotor("PANEL_STOP");
    }
  }

  // 4. Green START Pushbutton (GPIO 19) — starts motor manually when in Manual Mode
  if (digitalRead(PIN_BTN_START) == LOW && (now - lastButtonMs > 250)) {
    lastButtonMs = now;
    if (manualMode) {
      tryStartMotor("PANEL_START");
    } else {
      // If pressed in Auto mode, switch to Manual Mode and start motor
      setManualMode(true);
      tryStartMotor("PANEL_START");
    }
  }
}

// ===================== WI-FI HTTP HANDLERS =====================
void sendCorsHeaders() {
  server.sendHeader("Access-Control-Allow-Origin", "*");
  server.sendHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  server.sendHeader("Access-Control-Allow-Headers", "Content-Type");
}

void handleStatus() {
  sendCorsHeaders();
  server.send(200, "application/json", buildTelemetryJson());
}

void handleControl() {
  sendCorsHeaders();
  if (server.hasArg("plain")) {
    processCommandJson(server.arg("plain"));
  }
  server.send(200, "application/json", buildTelemetryJson());
}

void handleOptions() {
  sendCorsHeaders();
  server.send(204);
}

// ===================== SETUP & MAIN LOOP =====================
void setup() {
  Serial.begin(115200);

  pinMode(PIN_OH_TRIG, OUTPUT);
  pinMode(PIN_OH_ECHO, INPUT);
  pinMode(PIN_SUMP_TRIG, OUTPUT);
  pinMode(PIN_SUMP_ECHO, INPUT);

  pinMode(PIN_RELAY, OUTPUT);
  pinMode(PIN_LED_MOTOR, OUTPUT);
  pinMode(PIN_LED_TRIP, OUTPUT);
  pinMode(PIN_LED_MANUAL, OUTPUT);

  pinMode(PIN_BTN_RESET, INPUT_PULLUP);
  pinMode(PIN_SW_MODE, INPUT_PULLUP);
  pinMode(PIN_BTN_START, INPUT_PULLUP);
  pinMode(PIN_BTN_STOP, INPUT_PULLUP);

  setRelayOutput(false);
  digitalWrite(PIN_LED_TRIP, LOW);

  // Sync initial Auto/Manual mode from physical selector switch on boot
  lastModeSwitchReading = digitalRead(PIN_SW_MODE);
  setManualMode(lastModeSwitchReading == LOW);

  // Start Wi-Fi
  if (USE_AP_MODE) {
    WiFi.softAP(WIFI_SSID, WIFI_PASS);
    Serial.print("Wi-Fi AP IP: ");
    Serial.println(WiFi.softAPIP());
  } else {
    WiFi.begin(WIFI_SSID, WIFI_PASS);
    Serial.print("Connecting to Wi-Fi");
    unsigned long startWait = millis();
    while (WiFi.status() != WL_CONNECTED && millis() - startWait < 15000) {
      delay(500);
      Serial.print(".");
    }
    Serial.println();
    Serial.print("Wi-Fi STA IP: ");
    Serial.println(WiFi.localIP());
  }

  server.on("/api/status", HTTP_GET, handleStatus);
  server.on("/api/status", HTTP_OPTIONS, handleOptions);
  server.on("/api/control", HTTP_POST, handleControl);
  server.on("/api/control", HTTP_OPTIONS, handleOptions);
  server.begin();

  // Start BLE GATT Server (ESP32 Arduino Core 4.0+ unified BLE API)
  if (!BLE.begin(BLE_DEVICE_NAME)) {
    Serial.println("[BLE] Initialization failed!");
  } else {
    BLEServer bleServer = BLE.createServer();
    bleServer.onConnect([](BLEServer s, const BLEConnInfo &conn) {
      bleClientConnected = true;
      Serial.println("[BLE] Client connected");
    });
    bleServer.onDisconnect([](BLEServer s, const BLEConnInfo &conn, uint8_t reason) {
      bleClientConnected = false;
      Serial.println("[BLE] Client disconnected, restarting advertising");
      BLE.startAdvertising();
    });

    BLEService bleSvc = bleServer.createService(SVC_UUID);
    telemetryChr = bleSvc.createCharacteristic(
      TELEMETRY_UUID,
      BLEProperty::Read | BLEProperty::Notify,
      BLEPermission::ReadOpen
    );
    telemetryChr.setValue(buildTelemetryJson());

    commandChr = bleSvc.createCharacteristic(
      COMMAND_UUID,
      BLEProperty::Write | BLEProperty::WriteNR,
      BLEPermission::WriteOpen
    );
    commandChr.onWrite([](BLECharacteristic &c, const BLEConnInfo &conn) {
      String rx = c.getStringValue();
      if (rx.length() > 0) processCommandJson(rx);
    });

    bleServer.start();
    BLEAdvertising adv = BLE.getAdvertising();
    adv.addServiceUUID(SVC_UUID);
    adv.start();
    Serial.println("WLMS ESP32 Ready (Wi-Fi + BLE + Physical Panel Controls)");
  }
}

void loop() {
  server.handleClient();
  handlePhysicalSwitches();

  unsigned long now = millis();
  if (now - lastSampleMs >= 1000) {
    lastSampleMs = now;

    // 1. Read Tank Levels
    float oh = readTankPercent(PIN_OH_TRIG, PIN_OH_ECHO, OH_EMPTY_CM, OH_FULL_CM);
    if (oh >= 0.0f) overheadLevel = oh;

    float sump = readTankPercent(PIN_SUMP_TRIG, PIN_SUMP_ECHO, SUMP_EMPTY_CM, SUMP_FULL_CM);
    if (sump >= 0.0f) sumpLevel = sump;

    // 2. Read AC Voltage & Motor Current
    acVoltage = readRmsAdc(PIN_VOLTAGE) * VOLTAGE_CAL;
    powerOn = (acVoltage > 40.0f);
    motorCurrent = motorRunning ? (readRmsAdc(PIN_CURRENT) * CURRENT_CAL) : 0.0f;

    // 3. Safety & Protection Logic
    if (motorRunning && !powerOn) {
      triggerTrip("POWER SUPPLY LOSS");
    } else if (motorRunning && motorCurrent >= OVERLOAD_AMPS) {
      overloadFlag = true;
      triggerTrip("MOTOR OVERLOAD");
    } else if (motorRunning && (acVoltage < MIN_VOLTAGE_V || acVoltage > MAX_VOLTAGE_V)) {
      triggerTrip("AC VOLTAGE FAULT");
    } else if (motorRunning && sumpLevel < SUMP_DRY_PCT) {
      // Dry-Run safety trip applies in BOTH Auto and Manual modes
      triggerTrip("SUMP LOW / DRY-RUN TRIP (<25%)");
    }

    // 4. Auto Mode Fill Control (when not in Manual Override and no Trip)
    if (!manualMode && !tripActive && powerOn &&
        acVoltage >= MIN_VOLTAGE_V && acVoltage <= MAX_VOLTAGE_V) {
      if (!motorRunning && overheadLevel <= OVERHEAD_LOW_PCT && sumpLevel >= SUMP_DRY_PCT) {
        setRelayOutput(true);
        Serial.println("[AUTO] Overhead LOW -> Motor ON");
      } else if (motorRunning && overheadLevel >= OVERHEAD_FULL_PCT) {
        setRelayOutput(false);
        Serial.println("[AUTO] Overhead FULL -> Motor OFF");
      }
    }
  }

  // Push BLE notifications every 1.5s when subscribed
  if (telemetryChr && (now - lastBleNotifyMs >= 1500)) {
    lastBleNotifyMs = now;
    String json = buildTelemetryJson();
    telemetryChr.setValue(json);
    if (bleClientConnected && telemetryChr.getSubscribedCount() > 0) {
      telemetryChr.notify();
    }
  }
}
