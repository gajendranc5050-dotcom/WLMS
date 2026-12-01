import { parseTelemetry } from './protocol.js';

/**
 * ESP32 Wi-Fi Communication Client
 * Supports both HTTP REST polling and WebSocket streaming on a local network.
 */
export class WifiClient {
  constructor() {
    this.config = null;
    this.callbacks = {};
    this.pollTimer = null;
    this.ws = null;
    this.wsConnectTimer = null;
    this.active = false;
    this.consecutiveErrors = 0;
  }

  buildHttpUrl(path) {
    const { host, port } = this.config;
    const cleanHost = host.trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    const portSuffix = port && Number(port) !== 80 ? `:${port}` : '';
    return `http://${cleanHost}${portSuffix}${cleanPath}`;
  }

  buildWsUrl() {
    const { host, port, wsPath } = this.config;
    const cleanHost = host.trim().replace(/^wss?:\/\//i, '').replace(/\/+$/, '');
    const cleanPath = wsPath.startsWith('/') ? wsPath : `/${wsPath}`;
    const portSuffix = port && Number(port) !== 80 ? `:${port}` : '';
    return `ws://${cleanHost}${portSuffix}${cleanPath}`;
  }

  async connect(wifiConfig, callbacks = {}) {
    this.disconnect();
    this.config = { ...wifiConfig };
    this.callbacks = callbacks;
    this.active = true;
    this.consecutiveErrors = 0;

    if (!this.config.host?.trim()) {
      throw new Error('ESP32 IP address or hostname is required.');
    }

    if (this.config.protocol === 'ws') {
      await this.connectWebSocket();
    } else {
      await this.fetchStatusOnce();
      if (this.active) {
        this.startHttpPolling();
      }
    }
  }

  async fetchStatusOnce() {
    const url = this.buildHttpUrl(this.config.statusPath || '/api/status');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.config.timeoutMs || 4000);

    try {
      const response = await fetch(url, {
        method: 'GET',
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText}`);
      }

      const json = await response.json();
      const telemetry = parseTelemetry(json);
      this.consecutiveErrors = 0;
      this.callbacks.onTelemetry?.(telemetry);
      return telemetry;
    } catch (err) {
      const message =
        err.name === 'AbortError'
          ? `Connection timed out after ${this.config.timeoutMs || 4000}ms (${url})`
          : `Wi-Fi fetch failed (${url}): ${err.message}`;
      throw new Error(message);
    } finally {
      clearTimeout(timeout);
    }
  }

  startHttpPolling() {
    const intervalMs = Math.max(500, Number(this.config.pollIntervalMs) || 1500);
    this.pollTimer = setInterval(async () => {
      if (!this.active) return;
      try {
        await this.fetchStatusOnce();
      } catch (err) {
        this.consecutiveErrors += 1;
        this.callbacks.onError?.(err.message, this.consecutiveErrors);
        if (this.consecutiveErrors >= 3) {
          this.callbacks.onDisconnect?.('ESP32 Wi-Fi unreachable (3 consecutive timeouts).');
          this.disconnect();
        }
      }
    }, intervalMs);
  }

  connectWebSocket() {
    const url = this.buildWsUrl();
    const timeoutMs = this.config.timeoutMs || 4000;

    return new Promise((resolve, reject) => {
      let settled = false;
      try {
        this.ws = new WebSocket(url);
      } catch (err) {
        reject(new Error(`Invalid WebSocket URL (${url}): ${err.message}`));
        return;
      }

      this.wsConnectTimer = setTimeout(() => {
        if (!settled) {
          settled = true;
          try {
            this.ws?.close();
          } catch {
            // ignore
          }
          reject(new Error(`WebSocket connection timed out after ${timeoutMs}ms (${url})`));
        }
      }, timeoutMs);

      this.ws.onopen = () => {
        clearTimeout(this.wsConnectTimer);
        settled = true;
        resolve();
      };

      this.ws.onmessage = (event) => {
        try {
          const telemetry = parseTelemetry(event.data);
          this.callbacks.onTelemetry?.(telemetry);
        } catch (err) {
          this.callbacks.onError?.(`Invalid WS packet: ${err.message}`);
        }
      };

      this.ws.onerror = () => {
        if (!settled) {
          clearTimeout(this.wsConnectTimer);
          settled = true;
          reject(new Error(`WebSocket failed to connect to ${url}`));
        } else {
          this.callbacks.onError?.('WebSocket transport error.');
        }
      };

      this.ws.onclose = (ev) => {
        clearTimeout(this.wsConnectTimer);
        if (this.active) {
          this.active = false;
          this.callbacks.onDisconnect?.(
            ev.reason || `WebSocket closed (code ${ev.code})`
          );
        }
      };
    });
  }

  async sendCommand(commandObj) {
    if (!this.active || !this.config) {
      throw new Error('ESP32 Wi-Fi is not connected.');
    }

    if (this.config.protocol === 'ws') {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) {
        throw new Error('WebSocket is not open.');
      }
      this.ws.send(JSON.stringify(commandObj));
      return;
    }

    const url = this.buildHttpUrl(this.config.controlPath || '/api/control');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.config.timeoutMs || 4000);

    try {
      const response = await fetch(url, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(commandObj),
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status} ${response.statusText}`);
      }

      // If ESP32 returns updated status JSON in control response, apply immediately
      const text = await response.text();
      if (text) {
        try {
          const telemetry = parseTelemetry(text);
          this.callbacks.onTelemetry?.(telemetry);
        } catch {
          // Control response might just be {"ok":true}; next poll will update
        }
      }
    } catch (err) {
      const message =
        err.name === 'AbortError'
          ? `Command timed out after ${this.config.timeoutMs || 4000}ms`
          : `Wi-Fi command failed: ${err.message}`;
      throw new Error(message);
    } finally {
      clearTimeout(timeout);
    }
  }

  disconnect() {
    this.active = false;
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    if (this.wsConnectTimer) {
      clearTimeout(this.wsConnectTimer);
      this.wsConnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.onclose = null;
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }
}
