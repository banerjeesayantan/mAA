/**
 * Central design tokens (docs/03_DESIGN_SYSTEM.md). This is the only place raw colour values
 * and raw spacing numbers may be defined; components must reference these tokens.
 *
 * Direction: calm, warm, premium. Cool mist surfaces and deep teal keep it fresh; honey is
 * reserved for the avatar's glow so warmth lives where the person meets the companion.
 */
export const color = {
  background: '#F5F8F7',
  surface: '#FFFFFF',
  surfaceMuted: '#E8EFEC',
  text: '#16272B',
  textMuted: '#4B5E63',
  border: '#CBD8D4',
  primary: '#1B6560',
  onPrimary: '#FFFFFF',
  avatarGlow: '#E3A93C',
  avatarBody: '#DCEBE7',
  success: '#2A6F46',
  warning: '#8A5A00',
  error: '#AE2A22',
  overlay: '#16272B99',
} as const;

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32, xxxl: 48 } as const;

export const radius = { sm: 8, md: 12, lg: 20, pill: 999 } as const;

export const type = {
  display: { fontSize: 32, lineHeight: 40, fontWeight: '600' },
  heading: { fontSize: 22, lineHeight: 30, fontWeight: '600' },
  body: { fontSize: 16, lineHeight: 24, fontWeight: '400' },
  label: { fontSize: 14, lineHeight: 20, fontWeight: '600' },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
} as const;

export const elevation = {
  none: { elevation: 0 },
  raised: { elevation: 2 },
  overlay: { elevation: 8 },
} as const;

export const motion = {
  duration: { fast: 120, base: 220, slow: 400 },
  easing: { standard: [0.2, 0, 0, 1], decelerate: [0, 0, 0, 1] },
} as const;

export const iconSize = { sm: 16, md: 24, lg: 32 } as const;

/** Minimum interactive target in dp (Android accessibility guidance). */
export const touchTarget = 48;

/** Avatar stage diameter on the companion screen. */
export const avatarSize = 200;

export const theme = {
  color,
  space,
  radius,
  type,
  elevation,
  motion,
  iconSize,
  touchTarget,
  avatarSize,
} as const;
export type Theme = typeof theme;
