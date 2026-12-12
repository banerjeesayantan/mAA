import { StyleSheet, Text, View } from 'react-native';
import { avatarSize, color, radius, space, type as typography } from '@/theme';

/** Phase 1 placeholder for the Rive/Lottie avatar (arrives in phase 9). Shows no fake persona. */
export function AvatarStage() {
  return (
    <View style={styles.wrap}>
      <View
        style={styles.glow}
        accessible
        accessibilityRole="image"
        accessibilityLabel="Avatar placeholder. The animated companion is not built yet."
      >
        <View style={styles.body} />
      </View>
      <Text style={styles.caption}>Animated companion arrives in a later phase.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: space.lg },
  glow: {
    width: avatarSize,
    height: avatarSize,
    borderRadius: radius.pill,
    backgroundColor: color.avatarGlow,
    alignItems: 'center',
    justifyContent: 'center',
    opacity: 0.9,
  },
  body: {
    width: avatarSize - space.xxl,
    height: avatarSize - space.xxl,
    borderRadius: radius.pill,
    backgroundColor: color.avatarBody,
  },
  caption: { ...typography.caption, color: color.textMuted },
});
