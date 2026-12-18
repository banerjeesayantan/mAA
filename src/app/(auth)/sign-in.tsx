import { useRouter } from 'expo-router';
import { useRef, useState, type ComponentRef } from 'react';
import { TextInput } from 'react-native';
import { Button } from '@/components/Button';
import { FormMessage } from '@/components/FormMessage';
import { FormScreen } from '@/components/FormScreen';
import { TextField } from '@/components/TextField';
import { useCooldown } from '@/hooks/useCooldown';
import { useAuth } from '@/features/auth/AuthProvider';
import { failureMessage } from '@/features/auth/errors';
import type { AuthFailureKind } from '@/features/auth/types';
import { signInSchema, validate, type FieldErrors } from '@/features/auth/validation';

export default function SignInScreen() {
  const router = useRouter();
  const { signIn, resendConfirmation } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [failureKind, setFailureKind] = useState<AuthFailureKind | null>(null);
  const [busy, setBusy] = useState(false);
  const cooldown = useCooldown(60);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);

  async function submit() {
    if (busy) return;
    setFormError(null);
    setNotice(null);
    const checked = validate(signInSchema, { email, password });
    if (!checked.ok) return setErrors(checked.errors);
    setErrors({});
    setBusy(true);
    const result = await signIn(checked.data.email, checked.data.password);
    setBusy(false);
    if (!result.ok) {
      setFailureKind(result.failure.kind);
      setFormError(failureMessage(result.failure, 'sign_in'));
    }
    // On success the auth listener updates state and the route guard moves the user on.
  }

  async function resend() {
    const checked = validate(signInSchema.pick({ email: true }), { email });
    if (!checked.ok || cooldown.remaining > 0) return;
    cooldown.start();
    const result = await resendConfirmation(checked.data.email);
    setNotice(
      result.ok
        ? 'If this address can be confirmed, a new link is on its way.'
        : failureMessage(result.failure),
    );
  }

  return (
    <FormScreen title="Sign in">
      <TextField
        label="Email"
        value={email}
        onChangeText={setEmail}
        error={errors.email}
        keyboardType="email-address"
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
        editable={!busy}
      />
      <TextField
        label="Password"
        value={password}
        onChangeText={setPassword}
        error={errors.password}
        secret
        inputRef={passwordRef}
        autoComplete="current-password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={submit}
        editable={!busy}
      />
      {formError ? <FormMessage tone="error">{formError}</FormMessage> : null}
      {notice ? <FormMessage tone="info">{notice}</FormMessage> : null}
      <Button label={busy ? 'Signing in…' : 'Sign in'} onPress={submit} disabled={busy} />
      {failureKind === 'email_not_confirmed' ? (
        <Button
          label={
            cooldown.remaining > 0
              ? `Resend email (${cooldown.remaining}s)`
              : 'Resend confirmation email'
          }
          variant="secondary"
          onPress={resend}
          disabled={cooldown.remaining > 0}
        />
      ) : null}
      <Button
        label="Forgot password?"
        variant="secondary"
        onPress={() => router.push('/forgot-password')}
      />
    </FormScreen>
  );
}
