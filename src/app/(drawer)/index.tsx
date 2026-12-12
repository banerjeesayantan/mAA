import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { AvatarStage } from '@/components/AvatarStage';
import { Button } from '@/components/Button';
import { Composer } from '@/components/Composer';
import { color, space, type as typography } from '@/theme';

/** Main companion screen skeleton. No agent exists yet, so the empty state invites creating one. */
export default function CompanionScreen() {
  const router = useRouter();
  return (
    <View style={styles.screen}>
      <View style={styles.stage}>
        <AvatarStage />
        <Text style={styles.title} accessibilityRole="header">
          No companion yet
        </Text>
        <Text style={styles.body}>
          Not implemented yet. Creating a companion arrives in phase 4.
        </Text>
        <Button label="Add agent" onPress={() => router.push('/agent/new')} />
      </View>
      <Composer />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: color.background },
  stage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.lg,
    padding: space.xl,
  },
  title: { ...typography.heading, color: color.text },
  body: { ...typography.body, color: color.textMuted, textAlign: 'center' },
});
