const KEYS = {
  SETTINGS: 'wlms_connection_settings_v1',
  THRESHOLDS: 'wlms_thresholds_v1',
  ALARMS: 'wlms_alarm_history_v1',
  UI_PREFS: 'wlms_ui_prefs_v1',
};

export function loadFromStorage(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

export function loadArrayFromStorage(key, fallback = []) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : fallback;
  } catch {
    return fallback;
  }
}

export function saveToStorage(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore quota or private-browsing storage errors
  }
}

export { KEYS };
