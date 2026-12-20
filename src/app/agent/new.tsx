import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';
import { Button } from '@/components/Button';
import { FormMessage } from '@/components/FormMessage';
import { FormScreen } from '@/components/FormScreen';
import { TextField } from '@/components/TextField';
import { displayNameSchema } from '@/features/auth/validation';
import { agentFailureMessage } from '@/features/agents/errors';
import { LanguageChoice } from '@/features/agents/LanguageChoice';
import { useAgents } from '@/features/agents/AgentsProvider';
import { color, type as typography } from '@/theme';

export default function NewAgentScreen() {
  const router = useRouter();
  const { create } = useAgents();
  const [name, setName] = useState('');
  const [language, setLanguage] = useState('en');
  const [nameError, setNameError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (busy) return;
    setFormError(null);
    const parsed = displayNameSchema.safeParse(name);
    if (!parsed.success) return setNameError(parsed.error.issues[0]?.message ?? 'Enter a name.');
    setNameError(undefined);
    setBusy(true);
    const result = await create({ name: parsed.data, language });
    setBusy(false);
    if (!result.ok) return setFormError(agentFailureMessage(result.kind));
    router.replace('/');
  }

  return (
    <FormScreen
      title="New companion"
      subtitle="Each companion keeps its own private memory. Nothing is shared with your other companions."
    >
      <TextField
        label="Name"
        value={name}
        onChangeText={setName}
        error={nameError}
        autoCapitalize="words"
        maxLength={80}
        returnKeyType="done"
        onSubmitEditing={submit}
        editable={!busy}
      />
      <Text style={{ ...typography.label, color: color.text }}>Language</Text>
      <LanguageChoice value={language} onChange={setLanguage} />
      <Text style={{ ...typography.caption, color: color.textMuted }}>
        A companion is an AI built only from material you provide. It is never the real person.
      </Text>
      {formError ? <FormMessage tone="error">{formError}</FormMessage> : null}
      <Button label={busy ? 'Creating…' : 'Create companion'} onPress={submit} disabled={busy} />
    </FormScreen>
  );
}
