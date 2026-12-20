import { Pressable, StyleSheet, Text, View } from 'react-native';
import { color, radius, space, touchTarget, type as typography } from '@/theme';

/** One option in a single-choice list (radio). */
export function ChoiceRow({
  label,
  selected,
  onPress,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.row, selected && styles.rowSelected]}
    >
      <View style={[styles.dot, selected && styles.dotSelected]} />
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: touchTarget,
    paddingHorizontal: space.lg,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surface,
  },
  rowSelected: { borderColor: color.primary },
  dot: {
    width: 20,
    height: 20,
    borderRadius: radius.pill,
    borderWidth: 2,
    borderColor: color.border,
  },
  dotSelected: { borderColor: color.primary, backgroundColor: color.primary },
  label: { ...typography.body, color: color.text, flex: 1 },
});
