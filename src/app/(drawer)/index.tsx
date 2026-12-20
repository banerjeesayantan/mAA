import { useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { AvatarStage } from '@/components/AvatarStage';
import { Button } from '@/components/Button';
import { Composer } from '@/components/Composer';
import { LoadingScreen } from '@/components/LoadingScreen';
import { useAgents } from '@/features/agents/AgentsProvider';
import { color, space, type as typography } from '@/theme';

/** Main companion screen. The avatar and conversation arrive in later phases. */
export default function CompanionScreen() {
  const router = useRouter();
  const { phase, selected, refresh } = useAgents();
  if (phase === 'loading') return <LoadingScreen />;

  return (
    <View style={styles.screen}>
      <View style={styles.stage}>
        <AvatarStage />
        {phase === 'error' ? (
          <>
            <Text style={styles.title} accessibilityRole="header">
              Could not load your companions
            </Text>
            <Button label="Try again" onPress={() => void refresh()} />
          </>
        ) : selected ? (
          <>
            <Text style={styles.title} accessibilityRole="header">
              {selected.name}
            </Text>
            {selected.status === 'paused' ? (
              <Text style={styles.paused}>
                Paused. Resume this companion from its details to talk to it.
              </Text>
            ) : null}
            <Text style={styles.body}>
              Not implemented yet. Conversation and the animated companion arrive in later phases.
            </Text>
            <Button
              label="Companion details"
              variant="secondary"
              onPress={() => router.push(`/agent/${selected.id}/view`)}
            />
          </>
        ) : (
          <>
            <Text style={styles.title} accessibilityRole="header">
              No companion yet
            </Text>
            <Text style={styles.body}>Create your first companion to begin.</Text>
            <Button label="Add agent" onPress={() => router.push('/agent/new')} />
          </>
        )}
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
  paused: { ...typography.label, color: color.warning, textAlign: 'center' },
});
