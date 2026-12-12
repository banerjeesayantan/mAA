import { StyleSheet, Text, TextInput, View } from 'react-native';
import { color, radius, space, touchTarget, type as typography } from '@/theme';

/**
 * Disabled composer placeholder. Deliberately has no microphone or camera control and requests
 * no permissions: those arrive as user-initiated features in later phases.
 */
export function Composer() {
  return (
    <View style={styles.wrap}>
      <TextInput
        editable={false}
        placeholder="Messaging is not available yet"
        placeholderTextColor={color.textMuted}
        accessibilityLabel="Message input, disabled. Conversations are not built yet."
        style={styles.input}
      />
      <Text style={styles.caption}>AI companion based on family-provided memories.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { padding: space.lg, gap: space.sm },
  input: {
    minHeight: touchTarget,
    paddingHorizontal: space.lg,
    borderRadius: radius.pill,
    backgroundColor: color.surfaceMuted,
    color: color.text,
    ...typography.body,
  },
  caption: { ...typography.caption, color: color.textMuted, textAlign: 'center' },
});
