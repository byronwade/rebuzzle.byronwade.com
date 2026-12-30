/**
 * Avatar Utilities
 *
 * Generate deterministic avatar colors and properties based on username
 */

/**
 * Generate a simple hash from a string
 */
function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash = hash & hash; // Convert to 32-bit integer
  }
  return Math.abs(hash);
}

/**
 * Avatar palette.
 *
 * Every entry is a two-stop gradient drawn from the brand's own develop /
 * preview / ship pairs, plus their cross-pairings and a plain ink fill. No
 * colour here exists outside the design system, so a wall of avatars on the
 * leaderboard still reads as one surface.
 *
 * Order is part of the public contract: `avatarColorIndex` is persisted per
 * user, so append new entries rather than reordering existing ones.
 */
const AVATAR_COLORS = [
  // Thorbis flat palette (D-018: one mix, never a gradient; 10 slots preserved for persisted indices)
  { bg: "bg-brand", text: "text-brand-foreground" },
  { bg: "bg-[hsl(var(--olive))]", text: "text-[#f7f4ee]" },
  { bg: "bg-[hsl(var(--pumpkin))]", text: "text-white" },
  { bg: "bg-[hsl(var(--forest))]", text: "text-[#f7f4ee]" },
  { bg: "bg-[hsl(var(--burnt))]", text: "text-white" },
  { bg: "bg-warning", text: "text-white" },
  { bg: "bg-brand/85", text: "text-white" },
  { bg: "bg-success", text: "text-white" },
  { bg: "bg-inset ring-1 ring-border", text: "text-foreground" },
  { bg: "bg-foreground", text: "text-background" },
] as const;

export interface AvatarProps {
  initials: string;
  bgColor: string;
  textColor: string;
  darkBgColor?: string;
  darkTextColor?: string;
}

export interface AvatarPreferences {
  colorIndex?: number;
  customInitials?: string;
}

/**
 * Generate avatar properties from username
 * Returns deterministic colors and initials based on username hash
 * Can be customized with avatar preferences
 */
export function generateAvatarProps(
  username: string,
  preferences?: AvatarPreferences
): AvatarProps {
  if (!username || username.trim().length === 0) {
    username = "User";
  }

  // Get initials - use custom if provided, otherwise from username
  let initials: string;
  if (preferences?.customInitials && preferences.customInitials.trim().length > 0) {
    initials = preferences.customInitials.trim().toUpperCase().substring(0, 2);
  } else {
    const trimmed = username.trim();
    initials =
      trimmed.length >= 2 ? trimmed.substring(0, 2).toUpperCase() : trimmed.charAt(0).toUpperCase();
  }

  // Select color - use preference if provided, otherwise hash-based
  let colorIndex: number;
  if (
    preferences?.colorIndex !== undefined &&
    preferences.colorIndex >= 0 &&
    preferences.colorIndex < AVATAR_COLORS.length
  ) {
    colorIndex = preferences.colorIndex;
  } else {
    // Generate hash and select color
    const hash = hashString(username.toLowerCase());
    colorIndex = hash % AVATAR_COLORS.length;
  }

  const color = AVATAR_COLORS[colorIndex] || AVATAR_COLORS[0];

  return {
    initials,
    bgColor: color.bg,
    textColor: color.text,
    // The gradient fills read the same in both themes, so light and dark share
    // one set of classes. The fields stay for API compatibility.
    darkBgColor: color.bg,
    darkTextColor: color.text,
  };
}

/**
 * Get avatar class names for consistent styling
 */
export function getAvatarClassName(props: AvatarProps, useDark = false): string {
  if (useDark && props.darkBgColor && props.darkTextColor) {
    return `${props.darkBgColor} ${props.darkTextColor} font-medium`;
  }
  return `${props.bgColor} ${props.textColor} font-medium`;
}

/** Number of selectable avatar fills — used by the profile colour picker. */
const AVATAR_COLOR_COUNT = AVATAR_COLORS.length;

/** Class list for a swatch at index, for rendering the picker. */
function getAvatarSwatchClassName(index: number): string {
  return (AVATAR_COLORS[index] ?? AVATAR_COLORS[0]).bg;
}
