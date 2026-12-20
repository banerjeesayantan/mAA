import { useRouter } from 'expo-router';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAgents } from '@/features/agents/AgentsProvider';
import type { AgentSummary } from '@/features/agents/types';
import { Button } from './Button';
import { color, radius, space, touchTarget, type as typography } from '@/theme';

const STATUS_TEXT = { active: '', paused: 'Paused', deletion_pending: 'Deleting…' } as const;

export function DrawerContent() {
  const router = useRouter();
  const { phase, agents, selected, select, refresh } = useAgents();

  function openMenu(agent: AgentSummary) {
    Alert.alert(agent.name, undefined, [
      { text: 'View', onPress: () => router.push(`/agent/${agent.id}/view`) },
      { text: 'Edit', onPress: () => router.push(`/agent/${agent.id}/edit`) },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => router.push(`/agent/${agent.id}/edit`),
      },
    ]);
  }

  return (
    <SafeAreaView style={styles.wrap}>
      <Text style={styles.workspace} accessibilityRole="header">
        Your companions
      </Text>
      <ScrollView contentContainerStyle={styles.list}>
        {phase === 'loading' ? <Text style={styles.body}>Loading…</Text> : null}
        {phase === 'error' ? (
          <View style={styles.list}>
            <Text style={styles.body}>Could not load your companions.</Text>
            <Button label="Try again" variant="secondary" onPress={() => void refresh()} />
          </View>
        ) : null}
        {phase === 'ready' && agents.length === 0 ? (
          <Text style={styles.body}>No companions yet.</Text>
        ) : null}
        {agents.map((agent) => {
          const pending = agent.status === 'deletion_pending';
          const isSelected = selected?.id === agent.id;
          return (
            <View key={agent.id} style={[styles.row, isSelected && styles.rowSelected]}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${agent.name}${STATUS_TEXT[agent.status] ? `, ${STATUS_TEXT[agent.status]}` : ''}`}
                accessibilityState={{ selected: isSelected, disabled: pending }}
                disabled={pending}
                onPress={() => {
                  select(agent.id);
                  router.replace('/');
                }}
                style={styles.rowMain}
              >
                <Text style={styles.name}>{agent.name}</Text>
                {STATUS_TEXT[agent.status] ? (
                  <Text style={styles.status}>{STATUS_TEXT[agent.status]}</Text>
                ) : null}
              </Pressable>
              {!pending ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`More options for ${agent.name}`}
                  onPress={() => openMenu(agent)}
                  style={styles.more}
                >
                  <Text style={styles.moreText}>⋮</Text>
                </Pressable>
              ) : null}
            </View>
          );
        })}
      </ScrollView>
      <View style={styles.footer}>
        <Button
          label="New companion"
          variant="secondary"
          onPress={() => router.push('/agent/new')}
        />
        <Button label="Account" variant="secondary" onPress={() => router.push('/account')} />
        <Button label="Help" variant="secondary" onPress={() => router.push('/help')} />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, padding: space.lg, gap: space.lg, backgroundColor: color.background },
  workspace: { ...typography.heading, color: color.text },
  list: { gap: space.sm },
  body: { ...typography.body, color: color.textMuted },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.border,
    backgroundColor: color.surface,
  },
  rowSelected: { borderColor: color.primary },
  rowMain: {
    flex: 1,
    minHeight: touchTarget,
    justifyContent: 'center',
    paddingHorizontal: space.lg,
  },
  name: { ...typography.body, color: color.text },
  status: { ...typography.caption, color: color.textMuted },
  more: {
    minHeight: touchTarget,
    minWidth: touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moreText: { ...typography.heading, color: color.textMuted },
  footer: { gap: space.sm },
});
