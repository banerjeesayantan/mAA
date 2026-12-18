import {
  AuthApiError,
  AuthRetryableFetchError,
  type AuthChangeEvent,
  type Session,
} from '@supabase/supabase-js';
import {
  createSupabaseAuthService,
  toAuthUser,
  type SupabaseAuthClient,
} from '@/features/auth/supabaseAuthService';
import type { AuthEvent } from '@/features/auth/types';

/**
 * CONTRACT-LEVEL tests against a hand-built fake typed from the real SDK. They prove our
 * mapping logic, not that a live Supabase project behaves this way.
 */
const session = (confirmed = true) =>
  ({
    user: {
      id: 'u1',
      email: 'sam@example.com',
      email_confirmed_at: confirmed ? '2026-01-01T00:00:00Z' : undefined,
    },
  }) as unknown as Session;

function makeAuth() {
  let callback: ((e: AuthChangeEvent, s: Session | null) => void) | null = null;
  const unsubscribe = jest.fn();
  const auth = {
    getSession: jest.fn(),
    onAuthStateChange: jest.fn((cb: (e: AuthChangeEvent, s: Session | null) => void) => {
      callback = cb;
      return { data: { subscription: { id: 'x', callback: cb, unsubscribe } } };
    }),
    signInWithPassword: jest.fn().mockResolvedValue({ data: {}, error: null }),
    signUp: jest.fn().mockResolvedValue({ data: { user: {}, session: null }, error: null }),
    resend: jest.fn().mockResolvedValue({ data: {}, error: null }),
    resetPasswordForEmail: jest.fn().mockResolvedValue({ data: {}, error: null }),
    exchangeCodeForSession: jest.fn().mockResolvedValue({ data: {}, error: null }),
    updateUser: jest.fn().mockResolvedValue({ data: {}, error: null }),
    signOut: jest.fn().mockResolvedValue({ error: null }),
    startAutoRefresh: jest.fn().mockResolvedValue(undefined),
    stopAutoRefresh: jest.fn().mockResolvedValue(undefined),
  };
  return { auth, fire: (e: AuthChangeEvent, s: Session | null) => callback?.(e, s), unsubscribe };
}
const make = () => {
  const m = makeAuth();
  return { ...m, service: createSupabaseAuthService(m.auth as unknown as SupabaseAuthClient) };
};
const apiError = (code: string, status = 400, message = 'raw') =>
  new AuthApiError(message, status, code as never);

describe('toAuthUser', () => {
  it('maps and reports confirmation state', () => {
    expect(toAuthUser(session(true).user)).toEqual({
      id: 'u1',
      email: 'sam@example.com',
      emailConfirmed: true,
    });
    expect(toAuthUser(session(false).user)?.emailConfirmed).toBe(false);
    expect(toAuthUser(null)).toBeNull();
  });
});

describe('sign in', () => {
  it('succeeds without returning tokens', async () => {
    const { service, auth } = make();
    const r = await service.signInWithPassword('sam@example.com', 'pw');
    expect(r).toEqual({ ok: true, value: undefined });
    expect(auth.signInWithPassword).toHaveBeenCalledWith({
      email: 'sam@example.com',
      password: 'pw',
    });
  });
  it('maps API errors to a category only', async () => {
    const { service, auth } = make();
    auth.signInWithPassword.mockResolvedValue({
      data: {},
      error: apiError('invalid_credentials', 400, 'No user bob@secret.test'),
    });
    const r = await service.signInWithPassword('a@b.co', 'x');
    expect(r).toEqual({ ok: false, failure: { kind: 'invalid_credentials' } });
    expect(JSON.stringify(r)).not.toContain('bob@secret.test');
  });
  it('turns thrown network errors into a failure instead of crashing', async () => {
    const { service, auth } = make();
    auth.signInWithPassword.mockRejectedValue(new TypeError('Network request failed'));
    expect(await service.signInWithPassword('a@b.co', 'x')).toEqual({
      ok: false,
      failure: { kind: 'network' },
    });
  });
});

describe('sign up', () => {
  it('requests the redirect and reports confirmation needed when there is no session', async () => {
    const { service, auth } = make();
    const r = await service.signUp('sam@example.com', 'pw', 'familymemory://auth/callback');
    expect(r).toEqual({ ok: true, value: { needsEmailConfirmation: true } });
    expect(auth.signUp).toHaveBeenCalledWith({
      email: 'sam@example.com',
      password: 'pw',
      options: { emailRedirectTo: 'familymemory://auth/callback' },
    });
  });
  it('reports no confirmation needed when the project returns a session', async () => {
    const { service, auth } = make();
    auth.signUp.mockResolvedValue({ data: { user: {}, session: session() }, error: null });
    expect(await service.signUp('a@b.co', 'pw', 'x')).toEqual({
      ok: true,
      value: { needsEmailConfirmation: false },
    });
  });
  it.each(['user_already_exists', 'email_exists'])(
    'makes an existing account (%s) look like a new one',
    async (code) => {
      const { service, auth } = make();
      auth.signUp.mockResolvedValue({
        data: { user: null, session: null },
        error: apiError(code, 422),
      });
      expect(await service.signUp('a@b.co', 'pw', 'x')).toEqual({
        ok: true,
        value: { needsEmailConfirmation: true },
      });
    },
  );
  it('still reports real failures', async () => {
    const { service, auth } = make();
    auth.signUp.mockResolvedValue({
      data: { user: null, session: null },
      error: apiError('over_email_send_rate_limit', 429),
    });
    expect(await service.signUp('a@b.co', 'pw', 'x')).toEqual({
      ok: false,
      failure: { kind: 'rate_limited' },
    });
  });
});

describe('other operations', () => {
  it('resends a signup confirmation with the redirect', async () => {
    const { service, auth } = make();
    await service.resendConfirmation('a@b.co', 'r://cb');
    expect(auth.resend).toHaveBeenCalledWith({
      type: 'signup',
      email: 'a@b.co',
      options: { emailRedirectTo: 'r://cb' },
    });
  });
  it('requests a password reset with the redirect', async () => {
    const { service, auth } = make();
    expect(await service.requestPasswordReset('a@b.co', 'r://cb')).toEqual({
      ok: true,
      value: undefined,
    });
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith('a@b.co', { redirectTo: 'r://cb' });
  });
  it('exchanges a code and maps an expired one to invalid_link', async () => {
    const { service, auth } = make();
    await service.exchangeCodeForSession('code1234');
    expect(auth.exchangeCodeForSession).toHaveBeenCalledWith('code1234');
    auth.exchangeCodeForSession.mockResolvedValue({
      data: {},
      error: apiError('flow_state_expired', 400),
    });
    expect(await service.exchangeCodeForSession('c')).toEqual({
      ok: false,
      failure: { kind: 'invalid_link' },
    });
  });
  it('updates the password', async () => {
    const { service, auth } = make();
    await service.updatePassword('new-pass-phrase');
    expect(auth.updateUser).toHaveBeenCalledWith({ password: 'new-pass-phrase' });
    auth.updateUser.mockResolvedValue({ data: {}, error: apiError('same_password', 422) });
    expect(await service.updatePassword('x')).toEqual({
      ok: false,
      failure: { kind: 'same_password' },
    });
  });
  it.each(['local', 'global'] as const)('signs out with scope %s', async (scope) => {
    const { service, auth } = make();
    await service.signOut(scope);
    expect(auth.signOut).toHaveBeenCalledWith({ scope });
  });
  it('reports a sign-out network failure rather than pretending it worked', async () => {
    const { service, auth } = make();
    auth.signOut.mockResolvedValue({ error: new AuthRetryableFetchError('x', 0) });
    expect(await service.signOut('local')).toEqual({ ok: false, failure: { kind: 'network' } });
  });
});

describe('session and events', () => {
  it('reads the stored user without a network call', async () => {
    const { service, auth } = make();
    auth.getSession.mockResolvedValue({ data: { session: session() }, error: null });
    expect(await service.getInitialUser()).toEqual({
      id: 'u1',
      email: 'sam@example.com',
      emailConfirmed: true,
    });
    auth.getSession.mockResolvedValue({ data: { session: null }, error: null });
    expect(await service.getInitialUser()).toBeNull();
    auth.getSession.mockRejectedValue(new Error('storage broke'));
    expect(await service.getInitialUser()).toBeNull();
  });

  it('translates SDK events and ignores the rest', () => {
    const { service, fire, unsubscribe } = make();
    const seen: AuthEvent[] = [];
    const stop = service.subscribe((e) => seen.push(e));
    const user = { id: 'u1', email: 'sam@example.com', emailConfirmed: true };
    fire('INITIAL_SESSION', session());
    fire('INITIAL_SESSION', null);
    fire('SIGNED_IN', session());
    fire('TOKEN_REFRESHED', session());
    fire('PASSWORD_RECOVERY', session());
    fire('USER_UPDATED', session());
    fire('SIGNED_OUT', null);
    fire('MFA_CHALLENGE_VERIFIED', session());
    expect(seen).toEqual([
      { type: 'signed_in', user },
      { type: 'signed_out' },
      { type: 'signed_in', user },
      { type: 'signed_in', user },
      { type: 'password_recovery', user },
      { type: 'user_updated', user },
      { type: 'signed_out' },
    ]);
    stop();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
  });

  it('starts and stops token refresh and swallows refresh errors', async () => {
    const { service, auth } = make();
    service.setForeground(true);
    service.setForeground(false);
    expect(auth.startAutoRefresh).toHaveBeenCalledTimes(1);
    expect(auth.stopAutoRefresh).toHaveBeenCalledTimes(1);
    auth.startAutoRefresh.mockRejectedValue(new Error('x'));
    expect(() => service.setForeground(true)).not.toThrow();
    await Promise.resolve();
  });
});
