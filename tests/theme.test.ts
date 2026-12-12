import { color } from '@/theme';

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1, 7), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

// WCAG 2.x AA: 4.5:1 for normal text.
const textPairs: [string, string, string][] = [
  ['text', color.text, color.background],
  ['text', color.text, color.surface],
  ['text', color.text, color.surfaceMuted],
  ['textMuted', color.textMuted, color.background],
  ['textMuted', color.textMuted, color.surface],
  ['textMuted', color.textMuted, color.surfaceMuted],
  ['onPrimary', color.onPrimary, color.primary],
  ['primary', color.primary, color.surface],
  ['primary', color.primary, color.background],
  ['error', color.error, color.background],
  ['warning', color.warning, color.background],
  ['success', color.success, color.background],
];

describe('design tokens', () => {
  it.each(textPairs)('%s meets WCAG AA contrast on its background', (_name, fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });
});
