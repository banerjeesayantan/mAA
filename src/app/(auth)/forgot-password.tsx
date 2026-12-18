import { useState } from 'react';
import { Button } from '@/components/Button';
import { FormMessage } from '@/components/FormMessage';
import { FormScreen } from '@/components/FormScreen';
import { TextField } from '@/components/TextField';
import { useCooldown } from '@/hooks/useCooldown';
import { useAuth } from '@/features/auth/AuthProvider';
import { failureMessage } from '@/features/auth/errors';
import { forgotPasswordSchema, validate, type FieldErrors } from '@/features/auth/validation';

export default function ForgotPasswordScreen() {
  const { requestPasswordReset } = useAuth();
  const [email, setEmail] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [message, setMessage] = useState<{ tone: 'error' | 'info'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const cooldown = useCooldown(60);

  async function submit() {
    if (busy || cooldown.remaining > 0) return;
    const checked = validate(forgotPasswordSchema, { email });
    if (!checked.ok) return setErrors(checked.errors);
    setErrors({});
    setBusy(true);
    const result = await requestPasswordReset(checked.data.email);
    setBusy(false);
    if (!result.ok)
      return setMessage({ tone: 'error', text: failureMessage(result.failure, 'reset_request') });
    cooldown.start();
    // Same words whether or not an account exists.
    setMessage({
      tone: 'info',
      text: 'If an account exists for this address, we have sent a link to reset the password. Open it on this device.',
    });
  }

  return (
    <FormScreen
      title="Reset your password"
      subtitle="Enter your email and we will send you a link."
    >
      <TextField
        label="Email"
        value={email}
        onChangeText={setEmail}
        error={errors.email}
        keyboardType="email-address"
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="go"
        onSubmitEditing={submit}
        editable={!busy}
      />
      {message ? <FormMessage tone={message.tone}>{message.text}</FormMessage> : null}
      <Button
        label={
          cooldown.remaining > 0
            ? `Send again (${cooldown.remaining}s)`
            : busy
              ? 'Sending…'
              : 'Send reset link'
        }
        onPress={submit}
        disabled={busy || cooldown.remaining > 0}
      />
    </FormScreen>
  );
}
