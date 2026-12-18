import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert } from 'react-native';
import { createFakeAuthService, failure, OK, USER, withAuth } from '../helpers/fakeAuthService';

const mockRouter = { push: jest.fn(), replace: jest.fn() };
jest.mock('expo-router', () => ({
  useRouter: () => mockRouter,
  useLocalSearchParams: jest.fn(),
}));
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

/* eslint-disable import/first */
import { useLocalSearchParams } from 'expo-router';
import AuthCallbackScreen from '@/app/auth/callback';
import ForgotPasswordScreen from '@/app/(auth)/forgot-password';
import SignInScreen from '@/app/(auth)/sign-in';
import SignUpScreen from '@/app/(auth)/sign-up';
import WelcomeScreen from '@/app/(auth)/welcome';
import ResetPasswordScreen from '@/app/reset-password';
import { AccountScreen } from '@/features/profile/AccountScreen';
import type { ProfileService } from '@/features/profile/profileService';
/* eslint-enable import/first */

const GOOD = 'correct horse battery staple';
const type = (label: string, value: string) =>
  fireEvent.changeText(screen.getByLabelText(label), value);
const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
const deferred = <T,>() => {
  let resolve: (v: T) => void = () => undefined;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
};

beforeEach(() => {
  jest.clearAllMocks();
});

describe('Welcome', () => {
  it('states that the companion is an AI and offers both paths', async () => {
    const { service } = createFakeAuthService();
    await render(<WelcomeScreen />, { wrapper: withAuth(service) });
    expect(screen.getByText(/The companion is an AI\. It is never the real person/)).toBeTruthy();
    await press('Create an account');
    expect(mockRouter.push).toHaveBeenCalledWith('/sign-up');
    await press('Sign in');
    expect(mockRouter.push).toHaveBeenCalledWith('/sign-in');
  });
});

describe('Sign in', () => {
  async function open() {
    const fake = createFakeAuthService();
    await render(<SignInScreen />, { wrapper: withAuth(fake.service) });
    return fake;
  }

  it('shows field errors and does not call the server for an empty form', async () => {
    const { service } = await open();
    await press('Sign in');
    expect(screen.getByText('Enter your email address.')).toBeTruthy();
    expect(screen.getByText('Enter your password.')).toBeTruthy();
    expect(service.signInWithPassword).not.toHaveBeenCalled();
  });

  it('normalises the email and submits', async () => {
    const { service } = await open();
    await type('Email', '  Sam@Example.COM ');
    await type('Password', 'hunter2');
    await press('Sign in');
    expect(service.signInWithPassword).toHaveBeenCalledWith('sam@example.com', 'hunter2');
  });

  it('shows one generic message for a wrong password or unknown account', async () => {
    const { service } = await open();
    service.signInWithPassword.mockResolvedValue(failure('invalid_credentials'));
    await type('Email', 'sam@example.com');
    await type('Password', 'wrong');
    await press('Sign in');
    expect(await screen.findByText('Email or password is incorrect.')).toBeTruthy();
  });

  it('shows network and rate-limit problems distinctly', async () => {
    const { service } = await open();
    await type('Email', 'sam@example.com');
    await type('Password', 'x');
    service.signInWithPassword.mockResolvedValueOnce(failure('network'));
    await press('Sign in');
    expect(await screen.findByText(/Could not reach the server/)).toBeTruthy();
    service.signInWithPassword.mockResolvedValueOnce(failure('rate_limited'));
    await press('Sign in');
    expect(await screen.findByText(/Too many attempts/)).toBeTruthy();
  });

  it('ignores a second press while a request is in flight', async () => {
    const { service } = await open();
    const d = deferred<typeof OK>();
    service.signInWithPassword.mockReturnValue(d.promise);
    await type('Email', 'sam@example.com');
    await type('Password', 'x');
    // Not awaited: testing-library would wait for the pending handler we are about to release.
    const first = press('Sign in');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Signing in…' })).toBeTruthy());
    expect(
      screen.getByRole('button', { name: 'Signing in…' }).props.accessibilityState.disabled,
    ).toBe(true);
    const second = press('Signing in…');
    await act(async () => d.resolve(OK));
    await first;
    await second;
    expect(service.signInWithPassword).toHaveBeenCalledTimes(1);
  });

  it('hides the password by default and can reveal it', async () => {
    await open();
    expect(screen.getByLabelText('Password').props.secureTextEntry).toBe(true);
    await press('Show Password');
    expect(screen.getByLabelText('Password').props.secureTextEntry).toBe(false);
    await press('Hide Password');
    expect(screen.getByLabelText('Password').props.secureTextEntry).toBe(true);
  });

  it('sets the keyboard, autofill and capitalisation hints that password managers need', async () => {
    await open();
    const email = screen.getByLabelText('Email').props;
    expect(email).toMatchObject({
      keyboardType: 'email-address',
      autoComplete: 'email',
      textContentType: 'emailAddress',
      autoCapitalize: 'none',
      autoCorrect: false,
    });
    const pw = screen.getByLabelText('Password').props;
    expect(pw).toMatchObject({
      autoComplete: 'current-password',
      textContentType: 'password',
      autoCapitalize: 'none',
      autoCorrect: false,
    });
  });

  it('offers a throttled resend when the email is not confirmed', async () => {
    const { service } = await open();
    service.signInWithPassword.mockResolvedValue(failure('email_not_confirmed'));
    await type('Email', 'sam@example.com');
    await type('Password', 'x');
    await press('Sign in');
    await press('Resend confirmation email');
    expect(service.resendConfirmation).toHaveBeenCalledWith(
      'sam@example.com',
      'familymemory://auth/callback',
    );
    expect(screen.getByRole('button', { name: /Resend email \(60s\)/ })).toBeTruthy();
    expect(
      screen.getByRole('button', { name: /Resend email/ }).props.accessibilityState.disabled,
    ).toBe(true);
  });

  it('links to password reset', async () => {
    await open();
    await press('Forgot password?');
    expect(mockRouter.push).toHaveBeenCalledWith('/forgot-password');
  });
});

describe('Sign up', () => {
  async function open() {
    const fake = createFakeAuthService();
    await render(<SignUpScreen />, { wrapper: withAuth(fake.service) });
    return fake;
  }
  async function fill(
    overrides: Partial<Record<'Email' | 'Password' | 'Confirm password', string>> = {},
  ) {
    await type('Email', overrides.Email ?? 'sam@example.com');
    await type('Password', overrides.Password ?? GOOD);
    await type('Confirm password', overrides['Confirm password'] ?? GOOD);
  }
  const adult = () =>
    fireEvent.press(
      screen.getByRole('checkbox', { name: 'I am 18 or older and this is my own account.' }),
    );
  const terms = () =>
    fireEvent.press(
      screen.getByRole('checkbox', { name: 'I accept the Terms of Use and Privacy Policy.' }),
    );

  it('requires both confirmations', async () => {
    const { service } = await open();
    await fill();
    await press('Create account');
    expect(screen.getAllByText('Please confirm this to continue.').length).toBe(1);
    expect(screen.getByText('Please accept the terms to continue.')).toBeTruthy();
    expect(service.signUp).not.toHaveBeenCalled();
  });

  it('rejects weak and mismatched passwords before contacting the server', async () => {
    const { service } = await open();
    await adult();
    await terms();
    await fill({ Password: 'short', 'Confirm password': 'short' });
    await press('Create account');
    expect(screen.getByText('Use at least 12 characters.')).toBeTruthy();
    await fill({ 'Confirm password': 'a completely different passphrase' });
    await type('Password', GOOD);
    await press('Create account');
    expect(screen.getByText('Passwords do not match.')).toBeTruthy();
    expect(service.signUp).not.toHaveBeenCalled();
  });

  it('submits a valid form, then shows a neutral "check your email" screen', async () => {
    const { service } = await open();
    await fill();
    await adult();
    await terms();
    await press('Create account');
    expect(service.signUp).toHaveBeenCalledWith(
      'sam@example.com',
      GOOD,
      'familymemory://auth/callback',
    );
    expect(await screen.findByText('Check your email')).toBeTruthy();
    expect(screen.getByText(/If sam@example\.com can be used for a new account/)).toBeTruthy();
    expect(screen.queryByLabelText('Password')).toBeNull();
    expect(screen.getByRole('button', { name: /Resend email \(60s\)/ })).toBeTruthy();
  });

  it('shows a server failure without exposing details', async () => {
    const { service } = await open();
    service.signUp.mockResolvedValue(failure<{ needsEmailConfirmation: boolean }>('rate_limited'));
    await fill();
    await adult();
    await terms();
    await press('Create account');
    expect(await screen.findByText(/Too many attempts/)).toBeTruthy();
    expect(screen.queryByText('Check your email')).toBeNull();
  });

  it('uses new-password autofill hints and exposes the consents as checkboxes', async () => {
    await open();
    expect(screen.getByLabelText('Password').props).toMatchObject({
      autoComplete: 'new-password',
      textContentType: 'newPassword',
    });
    expect(screen.getByLabelText('Confirm password').props).toMatchObject({
      autoComplete: 'new-password',
      secureTextEntry: true,
    });
    expect(screen.getByRole('checkbox', { name: /18 or older/ }).props.accessibilityState).toEqual({
      checked: false,
    });
  });

  it('is honest that the legal documents are not available yet', async () => {
    await open();
    expect(
      screen.getByText('The legal documents are not available in this development build.'),
    ).toBeTruthy();
  });
});

describe('Forgot password', () => {
  it('validates the email, then shows the same message regardless of account existence', async () => {
    const { service } = createFakeAuthService();
    await render(<ForgotPasswordScreen />, { wrapper: withAuth(service) });
    await press('Send reset link');
    expect(screen.getByText('Enter your email address.')).toBeTruthy();
    expect(service.requestPasswordReset).not.toHaveBeenCalled();
    await type('Email', ' Sam@Example.com ');
    await press('Send reset link');
    expect(service.requestPasswordReset).toHaveBeenCalledWith(
      'sam@example.com',
      'familymemory://auth/callback',
    );
    expect(await screen.findByText(/If an account exists for this address/)).toBeTruthy();
    expect(
      screen.getByRole('button', { name: /Send again \(60s\)/ }).props.accessibilityState.disabled,
    ).toBe(true);
  });

  it('reports real failures', async () => {
    const { service } = createFakeAuthService();
    service.requestPasswordReset.mockResolvedValue(failure('network'));
    await render(<ForgotPasswordScreen />, { wrapper: withAuth(service) });
    await type('Email', 'sam@example.com');
    await press('Send reset link');
    expect(await screen.findByText(/Could not reach the server/)).toBeTruthy();
  });
});

describe('Reset password', () => {
  it('enforces the password rules and matching', async () => {
    const { service } = createFakeAuthService();
    await render(<ResetPasswordScreen />, { wrapper: withAuth(service) });
    await type('New password', 'short');
    await type('Confirm new password', 'short');
    await press('Save new password');
    expect(screen.getByText('Use at least 12 characters.')).toBeTruthy();
    await type('New password', GOOD);
    await type('Confirm new password', 'nope nope nope nope');
    await press('Save new password');
    expect(screen.getByText('Passwords do not match.')).toBeTruthy();
    expect(service.updatePassword).not.toHaveBeenCalled();
  });

  it('saves a valid password and reports an expired reset session clearly', async () => {
    const { service } = createFakeAuthService();
    service.updatePassword.mockResolvedValueOnce(failure('session_expired'));
    await render(<ResetPasswordScreen />, { wrapper: withAuth(service) });
    await type('New password', GOOD);
    await type('Confirm new password', GOOD);
    await press('Save new password');
    expect(service.updatePassword).toHaveBeenCalledWith(GOOD);
    expect(await screen.findByText(/reset session expired/)).toBeTruthy();
  });

  it('lets the user cancel, which signs out this device', async () => {
    const { service } = createFakeAuthService();
    await render(<ResetPasswordScreen />, { wrapper: withAuth(service) });
    await press('Cancel');
    expect(service.signOut).toHaveBeenCalledWith('local');
  });
});

describe('Email link callback', () => {
  const mockParams = useLocalSearchParams as jest.Mock;

  it('exchanges a valid code exactly once, even across re-renders, then opens the app', async () => {
    mockParams.mockReturnValue({ code: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' });
    const fake = createFakeAuthService();
    const { rerender } = await render(<AuthCallbackScreen />, { wrapper: withAuth(fake.service) });
    await waitFor(() => expect(fake.service.exchangeCodeForSession).toHaveBeenCalledTimes(1));
    expect(fake.service.exchangeCodeForSession).toHaveBeenCalledWith(
      'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
    );
    await rerender(<AuthCallbackScreen />);
    await fake.emit({ type: 'signed_in', user: USER });
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/'));
    expect(fake.service.exchangeCodeForSession).toHaveBeenCalledTimes(1);
  });

  it('sends a recovery link to the reset screen, not the app', async () => {
    mockParams.mockReturnValue({ code: 'abcdefgh12345678' });
    const fake = createFakeAuthService();
    await render(<AuthCallbackScreen />, { wrapper: withAuth(fake.service) });
    await waitFor(() => expect(fake.service.exchangeCodeForSession).toHaveBeenCalled());
    await fake.emit({ type: 'password_recovery', user: USER });
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/reset-password'));
    expect(mockRouter.replace).not.toHaveBeenCalledWith('/');
  });

  it.each([
    ['no parameters', {}],
    [
      'an error from the link',
      { error: 'access_denied', error_description: 'secret provider text' },
    ],
    ['a malformed code', { code: '<script>alert(1)</script>' }],
  ])('rejects %s without calling the server or showing raw text', async (_label, params) => {
    mockParams.mockReturnValue(params);
    const fake = createFakeAuthService();
    await render(<AuthCallbackScreen />, { wrapper: withAuth(fake.service) });
    expect(await screen.findByText('We could not use that link')).toBeTruthy();
    expect(screen.getByText(/invalid or has expired/)).toBeTruthy();
    expect(screen.queryByText(/secret provider text/)).toBeNull();
    expect(fake.service.exchangeCodeForSession).not.toHaveBeenCalled();
  });

  it('shows a safe message when the exchange fails', async () => {
    mockParams.mockReturnValue({ code: 'abcdefgh12345678' });
    const fake = createFakeAuthService();
    fake.service.exchangeCodeForSession.mockResolvedValue(failure('invalid_link'));
    await render(<AuthCallbackScreen />, { wrapper: withAuth(fake.service) });
    expect(await screen.findByText(/invalid or has expired/)).toBeTruthy();
    expect(mockRouter.replace).not.toHaveBeenCalled();
  });
});

describe('Account', () => {
  function profile(over: Partial<ProfileService> = {}): jest.Mocked<ProfileService> {
    return {
      getDisplayName: jest.fn().mockResolvedValue({ ok: true, value: 'Sam' }),
      updateDisplayName: jest.fn().mockResolvedValue({ ok: true, value: undefined }),
      ...over,
    } as jest.Mocked<ProfileService>;
  }
  async function open(p = profile(), user: typeof USER | null = USER) {
    const fake = createFakeAuthService(user);
    await render(<AccountScreen profileService={p} />, { wrapper: withAuth(fake.service) });
    await screen.findByText(user?.email ?? 'Unknown');
    return { ...fake, profile: p };
  }

  it('shows the email and loads the display name', async () => {
    await open();
    expect(screen.getByText('sam@example.com')).toBeTruthy();
    await waitFor(() => expect(screen.getByLabelText('Display name').props.value).toBe('Sam'));
  });

  it('saves a trimmed name for the signed-in user', async () => {
    const { profile: p } = await open();
    await waitFor(() => expect(screen.getByLabelText('Display name').props.value).toBe('Sam'));
    await type('Display name', '  Samantha  ');
    await press('Save name');
    expect(p.updateDisplayName).toHaveBeenCalledWith('user-1', 'Samantha');
    expect(await screen.findByText('Saved.')).toBeTruthy();
  });

  it('rejects an empty name locally and reports save failures', async () => {
    const p = profile({
      updateDisplayName: jest.fn().mockResolvedValue({ ok: false, reason: 'failed' }),
    });
    await open(p);
    await waitFor(() => expect(screen.getByLabelText('Display name').props.value).toBe('Sam'));
    await type('Display name', '   ');
    await press('Save name');
    expect(screen.getByText('Enter a name.')).toBeTruthy();
    expect(p.updateDisplayName).not.toHaveBeenCalled();
    await type('Display name', 'Sam');
    await press('Save name');
    expect(await screen.findByText('Could not save your name. Please try again.')).toBeTruthy();
  });

  it('says so when the profile cannot be loaded', async () => {
    await open(
      profile({ getDisplayName: jest.fn().mockResolvedValue({ ok: false, reason: 'failed' }) }),
    );
    expect(await screen.findByText(/Could not load your profile/)).toBeTruthy();
  });

  it('flags an unconfirmed email', async () => {
    await open(profile(), { ...USER, emailConfirmed: false });
    expect(screen.getByText('Your email address is not confirmed yet.')).toBeTruthy();
  });

  it('signs out of this device immediately', async () => {
    const { service } = await open();
    await press('Sign out');
    expect(service.signOut).toHaveBeenCalledWith('local');
  });

  it('asks before signing out everywhere, and does nothing on cancel', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
    const { service } = await open();
    await press('Sign out of all devices');
    expect(alert).toHaveBeenCalledTimes(1);
    expect(service.signOut).not.toHaveBeenCalled();
    const buttons = alert.mock.calls[0]?.[2] ?? [];
    await act(async () => buttons.find((b) => b.style === 'cancel')?.onPress?.());
    expect(service.signOut).not.toHaveBeenCalled();
    await act(async () => buttons.find((b) => b.style === 'destructive')?.onPress?.());
    expect(service.signOut).toHaveBeenCalledWith('global');
    alert.mockRestore();
  });

  it('tells the user when sign-out fails instead of pretending it worked', async () => {
    const { service } = await open();
    service.signOut.mockResolvedValue(failure('network'));
    await press('Sign out');
    expect(await screen.findByText(/Could not reach the server/)).toBeTruthy();
  });

  it('is honest about features that do not exist yet', async () => {
    await open();
    expect(screen.getByText('Two-step verification')).toBeTruthy();
    expect(screen.getAllByText(/Not implemented yet/).length).toBe(3);
  });
});
