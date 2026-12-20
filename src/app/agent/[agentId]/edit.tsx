import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Button } from '@/components/Button';
import { FormMessage } from '@/components/FormMessage';
import { FormScreen } from '@/components/FormScreen';
import { LoadingScreen } from '@/components/LoadingScreen';
import { PlaceholderNotice } from '@/components/PlaceholderNotice';
import { TextField } from '@/components/TextField';
import { agentFailureMessage } from '@/features/agents/errors';
import { LanguageChoice } from '@/features/agents/LanguageChoice';
import { useAgents } from '@/features/agents/AgentsProvider';
import type { AgentSummary } from '@/features/agents/types';
import { displayNameSchema } from '@/features/auth/validation';
import { parseAgentId } from '@/lib/ids';
import { color, space, type as typography } from '@/theme';

export default function AgentEditScreen() {
  const { agentId } = useLocalSearchParams<{ agentId: string }>();
  const { phase, agents } = useAgents();
  const id = parseAgentId(agentId);
  if (phase === 'loading') return <LoadingScreen />;
  const agent = id ? agents.find((a) => a.id === id) : undefined;
  if (!agent || agent.status === 'deletion_pending')
    return <PlaceholderNotice title="Companion not found" phase={4} />;
  // Keyed so switching companions never reuses another companion's form state.
  return <EditForm key={agent.id} agent={agent} />;
}

function EditForm({ agent }: { agent: AgentSummary }) {
  const router = useRouter();
  const { update, setLanguage, requestDeletion } = useAgents();
  const [name, setName] = useState(agent.name);
  const [language, setLang] = useState(agent.languageCode ?? 'en');
  const [nameError, setNameError] = useState<string | undefined>();
  const [message, setMessage] = useState<{ tone: 'error' | 'info'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  async function save() {
    if (saving) return;
    setMessage(null);
    const parsed = displayNameSchema.safeParse(name);
    if (!parsed.success) return setNameError(parsed.error.issues[0]?.message ?? 'Enter a name.');
    setNameError(undefined);
    setSaving(true);
    let failure: string | null = null;
    if (parsed.data !== agent.name) {
      const r = await update({ agentId: agent.id, name: parsed.data });
      if (!r.ok) failure = agentFailureMessage(r.kind);
    }
    if (!failure && language !== (agent.languageCode ?? 'en')) {
      const r = await setLanguage(agent.id, language);
      if (!r.ok) failure = agentFailureMessage(r.kind);
    }
    setSaving(false);
    setMessage(failure ? { tone: 'error', text: failure } : { tone: 'info', text: 'Saved.' });
  }

  // Typing the exact name is the confirmation: a stray tap cannot delete a companion.
  const canDelete = confirmText.trim() === agent.name && !deleting;

  async function remove() {
    if (!canDelete) return;
    setDeleting(true);
    setDeleteError(null);
    const r = await requestDeletion(agent.id);
    setDeleting(false);
    if (!r.ok) return setDeleteError(agentFailureMessage(r.kind));
    router.replace('/');
  }

  return (
    <FormScreen title="Edit companion">
      <TextField
        label="Name"
        value={name}
        onChangeText={setName}
        error={nameError}
        autoCapitalize="words"
        maxLength={80}
        editable={!saving}
      />
      <Text style={{ ...typography.label, color: color.text }}>Language</Text>
      <LanguageChoice value={language} onChange={setLang} />
      {message ? <FormMessage tone={message.tone}>{message.text}</FormMessage> : null}
      <Button label={saving ? 'Saving…' : 'Save changes'} onPress={save} disabled={saving} />

      <View style={{ gap: space.md, marginTop: space.xl }}>
        <Text style={{ ...typography.heading, color: color.error }} accessibilityRole="header">
          Delete this companion
        </Text>
        <Text style={{ ...typography.body, color: color.text }}>
          This permanently removes {agent.name}, including its memories, uploaded files and
          conversations. It cannot be undone and cannot be recovered. Your other companions are not
          affected.
        </Text>
        <TextField
          label={`Type "${agent.name}" to confirm`}
          value={confirmText}
          onChangeText={setConfirmText}
          editable={!deleting}
          autoCapitalize="none"
        />
        {deleteError ? <FormMessage tone="error">{deleteError}</FormMessage> : null}
        <Button
          label={deleting ? 'Deleting…' : 'Delete companion'}
          variant="secondary"
          onPress={remove}
          disabled={!canDelete}
        />
      </View>
    </FormScreen>
  );
}
