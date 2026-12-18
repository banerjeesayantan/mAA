import { StyleSheet, Text } from 'react-native';
import { color, radius, space, type as typography } from '@/theme';

/** Announced to screen readers when it appears. */
export function FormMessage({ tone, children }: { tone: 'error' | 'info'; children: string }) {
  return (
    <Text
      accessibilityRole={tone === 'error' ? 'alert' : undefined}
      accessibilityLiveRegion="polite"
      style={[styles.base, tone === 'error' ? styles.error : styles.info]}
    >
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({
  base: { ...typography.body, padding: space.md, borderRadius: radius.md, overflow: 'hidden' },
  error: {
    color: color.error,
    backgroundColor: color.surface,
    borderWidth: 1,
    borderColor: color.error,
  },
  info: { color: color.text, backgroundColor: color.surfaceMuted },
});
