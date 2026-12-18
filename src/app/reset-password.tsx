import { useState } from 'react';
import { Button } from '@/components/Button';
import { FormMessage } from '@/components/FormMessage';
import { FormScreen } from '@/components/FormScreen';
import { TextField } from '@/components/TextField';
import { useAuth } from '@/features/auth/AuthProvider';
import { failureMessage } from '@/features/auth/errors';
import { resetPasswordSchema, validate, type FieldErrors } from '@/features/auth/validation';

/** Reachable only during a password-recovery session (see routeAccess). */
export default function ResetPasswordScreen() {
  const { updatePassword, signOut } = useAuth();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (busy) return;
    setFormError(null);
    const checked = validate(resetPasswordSchema, { password, confirmPassword });
    if (!checked.ok) return setErrors(checked.errors);
    setErrors({});
    setBusy(true);
    const result = await updatePassword(checked.data.password);
    setBusy(false);
    if (!result.ok) return setFormError(failureMessage(result.failure, 'reset_password'));
    setPassword('');
    setConfirmPassword('');
    // The provider clears the recovery flag; the route guard then opens the app.
  }

  return (
    <FormScreen title="Choose a new password">
      <TextField
        label="New password"
        value={password}
        onChangeText={setPassword}
        error={errors.password}
        secret
        autoComplete="new-password"
        textContentType="newPassword"
        returnKeyType="next"
        editable={!busy}
      />
      <TextField
        label="Confirm new password"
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
      {formError ? <FormMessage tone="error">{formError}</FormMessage> : null}
      <Button label={busy ? 'Saving…' : 'Save new password'} onPress={submit} disabled={busy} />
      <Button
        label="Cancel"
        variant="secondary"
        onPress={() => void signOut('local')}
        disabled={busy}
      />
    </FormScreen>
  );
}
