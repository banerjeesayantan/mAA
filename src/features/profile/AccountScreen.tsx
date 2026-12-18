import { useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Button } from '@/components/Button';
import { FormMessage } from '@/components/FormMessage';
import { PlaceholderNotice } from '@/components/PlaceholderNotice';
import { TextField } from '@/components/TextField';
import { useAuth } from '@/features/auth/AuthProvider';
import { failureMessage } from '@/features/auth/errors';
import { displayNameSchema, validate } from '@/features/auth/validation';
import type { ProfileService } from './profileService';
import { color, space, type as typography } from '@/theme';

export function AccountScreen({ profileService }: { profileService: ProfileService }) {
  const { user, signOut } = useAuth();
  const [name, setName] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [nameError, setNameError] = useState<string | undefined>();
  const [message, setMessage] = useState<{ tone: 'error' | 'info'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    let active = true;
    void profileService.getDisplayName().then((result) => {
      if (!active) return;
      if (result.ok) setName(result.value ?? '');
      else setMessage({ tone: 'error', text: 'Could not load your profile. Pull to retry later.' });
      setLoaded(true);
    });
    return () => {
      active = false;
    };
  }, [profileService]);

  async function save() {
    if (saving || !user) return;
    setMessage(null);
    const checked = validate(
      displayNameSchema.transform((v) => ({ name: v })),
      name,
    );
    if (!checked.ok) return setNameError(checked.errors.form);
    setNameError(undefined);
    setSaving(true);
    const result = await profileService.updateDisplayName(user.id, checked.data.name);
    setSaving(false);
    setMessage(
      result.ok
        ? { tone: 'info', text: 'Saved.' }
        : { tone: 'error', text: 'Could not save your name. Please try again.' },
    );
  }

  async function doSignOut(scope: 'local' | 'global') {
    if (signingOut) return;
    setSigningOut(true);
    const result = await signOut(scope);
    setSigningOut(false);
    // On success the auth listener signs the user out and the route guard leaves this screen.
    if (!result.ok) setMessage({ tone: 'error', text: failureMessage(result.failure) });
  }

  function confirmSignOutEverywhere() {
    Alert.alert(
      'Sign out of all devices?',
      'You will need to sign in again on every device, including this one.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign out everywhere',
          style: 'destructive',
          onPress: () => void doSignOut('global'),
        },
      ],
    );
  }

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.section}>
        <Text style={styles.heading} accessibilityRole="header">
          Profile
        </Text>
        <Text style={styles.label}>Email</Text>
        <Text style={styles.value}>{user?.email ?? 'Unknown'}</Text>
        {user && !user.emailConfirmed ? (
          <FormMessage tone="info">Your email address is not confirmed yet.</FormMessage>
        ) : null}
        <TextField
          label="Display name"
          value={name}
          onChangeText={setName}
          error={nameError}
          editable={loaded && !saving}
          autoCapitalize="words"
          maxLength={80}
          returnKeyType="done"
          onSubmitEditing={save}
        />
        {message ? <FormMessage tone={message.tone}>{message.text}</FormMessage> : null}
        <Button
          label={saving ? 'Saving…' : 'Save name'}
          onPress={save}
          disabled={!loaded || saving}
        />
      </View>

      <View style={styles.section}>
        <Text style={styles.heading} accessibilityRole="header">
          Security
        </Text>
        <Button
          label="Sign out"
          variant="secondary"
          onPress={() => void doSignOut('local')}
          disabled={signingOut}
        />
        <Button
          label="Sign out of all devices"
          variant="secondary"
          onPress={confirmSignOutEverywhere}
          disabled={signingOut}
        />
        <PlaceholderNotice
          title="Two-step verification"
          phase={12}
          description="Not available yet. It will be offered to account owners before launch."
        />
      </View>

      <PlaceholderNotice
        title="Subscription and billing"
        phase={11}
        description="Plans, payment management and receipts arrive in phase 11."
      />
      <PlaceholderNotice
        title="Export and delete account"
        phase={12}
        description="Data export and account deletion arrive in phase 12."
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.xl },
  section: { gap: space.md },
  heading: { ...typography.heading, color: color.text },
  label: { ...typography.label, color: color.textMuted },
  value: { ...typography.body, color: color.text },
});
