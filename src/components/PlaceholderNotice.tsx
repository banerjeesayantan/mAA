import { StyleSheet, Text, View } from 'react-native';
import { color, radius, space, type as typography } from '@/theme';

interface Props {
  title: string;
  phase: number;
  description?: string;
}

/** Honest placeholder: states plainly that the screen is not built, and when it is planned. */
export function PlaceholderNotice({ title, phase, description }: Props) {
  return (
    <View style={styles.wrap} accessible accessibilityRole="summary">
      <Text style={styles.title} accessibilityRole="header">
        {title}
      </Text>
      <Text style={styles.body}>Not implemented yet. Planned for phase {phase}.</Text>
      {description ? <Text style={styles.caption}>{description}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    margin: space.lg,
    padding: space.xl,
    gap: space.sm,
    backgroundColor: color.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.border,
  },
  title: { ...typography.heading, color: color.text },
  body: { ...typography.body, color: color.text },
  caption: { ...typography.caption, color: color.textMuted },
});
