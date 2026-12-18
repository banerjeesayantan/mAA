import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';
import { Button } from '@/components/Button';
import { Checkbox } from '@/components/Checkbox';
import { FormMessage } from '@/components/FormMessage';
import { FormScreen } from '@/components/FormScreen';
import { TextField } from '@/components/TextField';
import { useCooldown } from '@/hooks/useCooldown';
import { useAuth } from '@/features/auth/AuthProvider';
import { failureMessage } from '@/features/auth/errors';
import { PASSWORD_MIN, signUpSchema, validate, type FieldErrors } from '@/features/auth/validation';
import { color, type as typography } from '@/theme';

export default function SignUpScreen() {
  const router = useRouter();
  const { signUp, resendConfirmation } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [adultConfirmed, setAdultConfirmed] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const cooldown = useCooldown(60);

  async function submit() {
    if (busy) return;
    setFormError(null);
    const checked = validate(signUpSchema, {
      email,
      password,
      confirmPassword,
      adultConfirmed,
      termsAccepted,
    });
    if (!checked.ok) return setErrors(checked.errors);
    setErrors({});
    setBusy(true);
    const result = await signUp(checked.data.email, checked.data.password);
    setBusy(false);
    if (!result.ok) return setFormError(failureMessage(result.failure, 'sign_up'));
    setPassword('');
    setConfirmPassword('');
    // Identical whether or not the address already had an account.
    if (result.value.needsEmailConfirmation) {
      setSentTo(checked.data.email);
      cooldown.start();
    }
  }

  async function resend() {
    if (!sentTo || cooldown.remaining > 0) return;
    cooldown.start();
    const result = await resendConfirmation(sentTo);
    setNotice(
      result.ok
        ? 'If this address can be confirmed, a new link is on its way.'
        : failureMessage(result.failure),
    );
  }

  if (sentTo) {
    return (
      <FormScreen title="Check your email">
        <Text style={{ ...typography.body, color: color.text }}>
          If {sentTo} can be used for a new account, we have sent a confirmation link. Open it on
          this device to finish.
        </Text>
        {notice ? <FormMessage tone="info">{notice}</FormMessage> : null}
        <Button
          label={cooldown.remaining > 0 ? `Resend email (${cooldown.remaining}s)` : 'Resend email'}
          variant="secondary"
          onPress={resend}
          disabled={cooldown.remaining > 0}
        />
        <Button label="Back to sign in" onPress={() => router.replace('/sign-in')} />
      </FormScreen>
    );
  }

  return (
    <FormScreen
      title="Create your account"
      subtitle="One account holds your family's companions. Each companion keeps its own private memory."
    >
      <TextField
        label="Email"
        value={email}
        onChangeText={setEmail}
        error={errors.email}
        keyboardType="email-address"
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="next"
        editable={!busy}
      />
      <TextField
        label="Password"
        value={password}
        onChangeText={setPassword}
        error={errors.password}
        secret
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="next"
        editable={!busy}
      />
      <Text style={{ ...typography.caption, color: color.textMuted }}>
        At least {PASSWORD_MIN} characters. A few random words work well.
      </Text>
      <TextField
        label="Confirm password"
        value={confirmPassword}
        onChangeText={setConfirmPassword}
        error={errors.confirmPassword}
        secret
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="go"
        onSubmitEditing={submit}
        editable={!busy}
      />
      <Checkbox
        label="I am 18 or older and this is my own account."
        checked={adultConfirmed}
        onChange={setAdultConfirmed}
        error={errors.adultConfirmed}
      />
      <Checkbox
        label="I accept the Terms of Use and Privacy Policy."
        checked={termsAccepted}
        onChange={setTermsAccepted}
        error={errors.termsAccepted}
      />
      <Text style={{ ...typography.caption, color: color.textMuted }}>
        The legal documents are not available in this development build.
      </Text>
      {formError ? <FormMessage tone="error">{formError}</FormMessage> : null}
      <Button
        label={busy ? 'Creating account…' : 'Create account'}
        onPress={submit}
        disabled={busy}
      />
      <Button
        label="I already have an account"
        variant="secondary"
        onPress={() => router.replace('/sign-in')}
      />
    </FormScreen>
  );
}
