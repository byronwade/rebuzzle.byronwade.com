import { readAppSettings } from "./app-settings";

/**
 * Haptic feedback utilities for mobile touch interactions
 * Uses the Vibration API when available
 */

type VibrationPattern = number | number[];

/**
 * Check if vibration is supported
 */
function isVibrationSupported(): boolean {
  return typeof navigator !== "undefined" && "vibrate" in navigator;
}

/**
 * Trigger a vibration pattern safely
 */
function vibrate(pattern: VibrationPattern): boolean {
  if (!isVibrationSupported() || (pattern !== 0 && !readAppSettings().haptics)) return false;
  try {
    return navigator.vibrate(pattern);
  } catch {
    return false;
  }
}

/**
 * Haptic feedback patterns for different interactions
 */
export const haptics = {
  /** Light tap - button press, selection */
  tap: () => vibrate(10),

  /** Double pulse - correct word typed */
  success: () => vibrate([30, 50, 30]),

  /** Single longer buzz - cold / wrong guess */
  error: () => vibrate(28),

  /** Soft double tick - warm (partly on track) */
  warm: () => vibrate([20, 40, 20]),

  /** Warning pulse - close miss / last attempt */
  warning: () => vibrate([15, 35, 15]),

  /** Celebration pattern - puzzle complete */
  celebration: () => vibrate([24, 48, 36]),

  /** Soft tick - hint revealed / send armed */
  hint: () => vibrate(15),

  /** Medium impact - submit action */
  submit: () => vibrate(40),

  /** Soft lock click - day closed */
  lock: () => vibrate([12, 30, 18]),

  /** Cancel any ongoing vibration */
  cancel: () => vibrate(0),
} as const;

/**
 * Type-safe haptic feedback names
 */
export type HapticType = keyof typeof haptics;

/**
 * Trigger haptic feedback by name
 */
export function triggerHaptic(type: HapticType): boolean {
  const handler = haptics[type];
  return handler ? handler() : false;
}

/**
 * Hook-friendly wrapper that returns whether haptics are supported
 */
function getHapticsSupport(): {
  isSupported: boolean;
  trigger: typeof triggerHaptic;
} {
  return {
    isSupported: isVibrationSupported(),
    trigger: triggerHaptic,
  };
}
