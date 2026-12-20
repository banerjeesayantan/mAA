import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/Button';
import { FormMessage } from '@/components/FormMessage';
import { LoadingScreen } from '@/components/LoadingScreen';
import { PlaceholderNotice } from '@/components/PlaceholderNotice';
import { agentFailureMessage } from '@/features/agents/errors';
import { languageLabel } from '@/features/agents/languages';
import { useAgents } from '@/features/agents/AgentsProvider';
import { parseAgentId } from '@/lib/ids';
import { color, space, type as typography } from '@/theme';

const STATUS_TEXT = {
  active: 'Active',
  paused: 'Paused',
  deletion_pending: 'Being deleted',
} as const;

export default function AgentViewScreen() {
  const { agentId } = useLocalSearchParams<{ agentId: string }>();
  const router = useRouter();
  const { phase, agents, update, select } = useAgents();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const id = parseAgentId(agentId);
  if (phase === 'loading') return <LoadingScreen />;
  // Malformed, foreign and non-existent ids all look identical.
  const agent = id ? agents.find((a) => a.id === id) : undefined;
  if (!agent) return <PlaceholderNotice title="Companion not found" phase={4} />;

  const pending = agent.status === 'deletion_pending';

  async function toggle() {
    if (busy || !agent) return;
    setBusy(true);
    setError(null);
    const result = await update({
      agentId: agent.id,
      status: agent.status === 'paused' ? 'active' : 'paused',
    });
    setBusy(false);
    if (!result.ok) setError(agentFailureMessage(result.kind));
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text style={styles.title} accessibilityRole="header">
        {agent.name}
      </Text>
      <View style={styles.rows}>
        <Text style={styles.label}>Status</Text>
        <Text style={styles.value}>{STATUS_TEXT[agent.status]}</Text>
        <Text style={styles.label}>Language</Text>
        <Text style={styles.value}>{languageLabel(agent.languageCode)}</Text>
      </View>
      <Text style={styles.note}>
        This companion&apos;s memories, files and conversations are private to it. They are never
        shared with your other companions.
      </Text>
      {pending ? (
        <FormMessage tone="info">
          This companion is being deleted. This can take a little while.
        </FormMessage>
      ) : null}
      {error ? <FormMessage tone="error">{error}</FormMessage> : null}
      {!pending ? (
        <View style={styles.actions}>
          <Button
            label="Open companion"
            onPress={() => {
              select(agent.id);
              router.replace('/');
            }}
          />
          <Button
            label="Edit"
            variant="secondary"
            onPress={() => router.push(`/agent/${agent.id}/edit`)}
          />
          <Button
            label={agent.status === 'paused' ? 'Resume companion' : 'Pause companion'}
            variant="secondary"
            onPress={toggle}
            disabled={busy}
          />
        </View>
      ) : null}
      <PlaceholderNotice
        title="Memories, files and training"
        phase={5}
        description="Arrive in phases 5 to 7."
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.lg },
  title: { ...typography.display, color: color.text },
  rows: { gap: space.xs },
  label: { ...typography.label, color: color.textMuted },
  value: { ...typography.body, color: color.text, marginBottom: space.sm },
  note: { ...typography.body, color: color.textMuted },
  actions: { gap: space.md },
});
