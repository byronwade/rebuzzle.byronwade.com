export const APP_SETTINGS_STORAGE_KEY = "appSettings";

export interface AppSettings {
  notifications: boolean;
  sound: boolean;
  haptics: boolean;
  darkMode: boolean;
  emailNotifications: boolean;
  pushNotifications: boolean;
  showHints: boolean;
}

export function createDefaultAppSettings(darkMode = false): AppSettings {
  return {
    notifications: false,
    sound: true,
    haptics: true,
    darkMode,
    emailNotifications: false,
    pushNotifications: false,
    showHints: true,
  };
}

export function normalizeAppSettings(
  value: unknown,
  defaults = createDefaultAppSettings()
): AppSettings {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return defaults;
  }

  const candidate = value as Record<string, unknown>;
  return {
    notifications:
      typeof candidate.notifications === "boolean"
        ? candidate.notifications
        : defaults.notifications,
    sound: typeof candidate.sound === "boolean" ? candidate.sound : defaults.sound,
    haptics: typeof candidate.haptics === "boolean" ? candidate.haptics : defaults.haptics,
    darkMode: typeof candidate.darkMode === "boolean" ? candidate.darkMode : defaults.darkMode,
    emailNotifications:
      typeof candidate.emailNotifications === "boolean"
        ? candidate.emailNotifications
        : defaults.emailNotifications,
    pushNotifications:
      typeof candidate.pushNotifications === "boolean"
        ? candidate.pushNotifications
        : defaults.pushNotifications,
    showHints: typeof candidate.showHints === "boolean" ? candidate.showHints : defaults.showHints,
  };
}

// Only device preferences may fall back to tab memory. Never cache player data
// here, and never retain state on the server between requests.
let temporarySettings: string | null = null;

export function readAppSettingsRaw(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return temporarySettings ?? window.localStorage.getItem(APP_SETTINGS_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function readAppSettings(
  storage?: Pick<Storage, "getItem">,
  defaults = createDefaultAppSettings()
): AppSettings {
  try {
    const raw = storage ? storage.getItem(APP_SETTINGS_STORAGE_KEY) : readAppSettingsRaw();
    return raw ? normalizeAppSettings(JSON.parse(raw), defaults) : defaults;
  } catch {
    return defaults;
  }
}

export function writeAppSettings(
  settings: AppSettings,
  storage?: Pick<Storage, "setItem">
): boolean {
  if (!storage && typeof window === "undefined") return false;
  const raw = JSON.stringify(settings);
  try {
    (storage ?? window.localStorage).setItem(APP_SETTINGS_STORAGE_KEY, raw);
    if (!storage) temporarySettings = null;
    return true;
  } catch {
    if (!storage) temporarySettings = raw;
    return false;
  }
}
