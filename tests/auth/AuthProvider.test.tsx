import { act, renderHook, waitFor } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { useAuth } from '@/features/auth/AuthProvider';
import { createFakeAuthService, failure, OK, USER, withAuth } from '../helpers/fakeAuthService';

async function setup(initial = null as typeof USER | null) {
  const fake = createFakeAuthService(initial);
  const hook = await renderHook(() => useAuth(), { wrapper: withAuth(fake.service) });
  return { ...fake, hook };
}

describe('AuthProvider state', () => {
  it('starts loading, then signed out when there is no stored session', async () => {
    const { hook } = await setup(null);
    await waitFor(() => expect(hook.result.current.status).toBe('signedOut'));
    expect(hook.result.current.user).toBeNull();
  });

  it('starts signed in when a stored session exists', async () => {
    const { hook } = await setup(USER);
    await waitFor(() => expect(hook.result.current.status).toBe('signedIn'));
    expect(hook.result.current.user).toEqual(USER);
  });

  it('is "loading" before the stored session has been read', async () => {
    const fake = createFakeAuthService(USER);
    let release: (u: typeof USER | null) => void = () => undefined;
    fake.service.getInitialUser.mockReturnValue(new Promise((r) => (release = r)));
    const hook = await renderHook(() => useAuth(), { wrapper: withAuth(fake.service) });
    expect(hook.result.current.status).toBe('loading');
    await act(async () => release(null));
    expect(hook.result.current.status).toBe('signedOut');
  });

  it('follows sign-in and sign-out events', async () => {
    const { hook, emit } = await setup(null);
    await emit({ type: 'signed_in', user: USER });
    expect(hook.result.current).toMatchObject({ status: 'signedIn', user: USER });
    await emit({ type: 'signed_out' });
    expect(hook.result.current).toMatchObject({
      status: 'signedOut',
      user: null,
      passwordRecovery: false,
    });
  });

  it('prefers a live event over a late stored-session result', async () => {
    const fake = createFakeAuthService(USER);
    let release: (u: typeof USER | null) => void = () => undefined;
    fake.service.getInitialUser.mockReturnValue(new Promise((r) => (release = r)));
    const hook = await renderHook(() => useAuth(), { wrapper: withAuth(fake.service) });
    await fake.emit({ type: 'signed_out' });
    await act(async () => release(USER));
    expect(hook.result.current.status).toBe('signedOut');
  });

  it('enters and leaves password recovery', async () => {
    const { hook, emit, service } = await setup(null);
    await emit({ type: 'password_recovery', user: USER });
    expect(hook.result.current).toMatchObject({ status: 'signedIn', passwordRecovery: true });

    service.updatePassword.mockResolvedValueOnce(failure('same_password'));
    let result: Awaited<ReturnType<typeof hook.result.current.updatePassword>> | undefined;
    await act(async () => {
      result = await hook.result.current.updatePassword('x');
    });
    expect(result).toEqual(failure('same_password'));
    expect(hook.result.current.passwordRecovery).toBe(true);

    await act(async () => {
      await hook.result.current.updatePassword('a-better-passphrase');
    });
    expect(hook.result.current.passwordRecovery).toBe(false);
    expect(hook.result.current.status).toBe('signedIn');
  });

  it('signing out ends a recovery session', async () => {
    const { hook, emit } = await setup(null);
    await emit({ type: 'password_recovery', user: USER });
    await emit({ type: 'signed_out' });
    expect(hook.result.current).toMatchObject({ status: 'signedOut', passwordRecovery: false });
  });

  it('applies user updates without changing status', async () => {
    const { hook, emit } = await setup(USER);
    await waitFor(() => expect(hook.result.current.status).toBe('signedIn'));
    await emit({ type: 'user_updated', user: { ...USER, email: 'new@example.com' } });
    expect(hook.result.current.user?.email).toBe('new@example.com');
  });
});

describe('AuthProvider actions', () => {
  it('passes the app redirect URL to email-sending operations', async () => {
    const { hook, service } = await setup(null);
    await act(async () => {
      await hook.result.current.signUp('a@b.co', 'pw');
      await hook.result.current.requestPasswordReset('a@b.co');
      await hook.result.current.resendConfirmation('a@b.co');
    });
    expect(service.signUp.mock.calls[0]?.[2]).toMatch(/auth\/callback$/);
    expect(service.requestPasswordReset.mock.calls[0]?.[1]).toMatch(/auth\/callback$/);
    expect(service.resendConfirmation.mock.calls[0]?.[1]).toMatch(/auth\/callback$/);
  });

  it('signs out of this device by default and of all devices on request', async () => {
    const { hook, service } = await setup(USER);
    await act(async () => {
      await hook.result.current.signOut();
      await hook.result.current.signOut('global');
    });
    expect(service.signOut.mock.calls).toEqual([['local'], ['global']]);
  });

  it('returns the service result unchanged', async () => {
    const { hook, service } = await setup(null);
    service.signInWithPassword.mockResolvedValueOnce(failure('rate_limited'));
    let r: unknown;
    await act(async () => {
      r = await hook.result.current.signIn('a@b.co', 'x');
    });
    expect(r).toEqual(failure('rate_limited'));
    service.signInWithPassword.mockResolvedValueOnce(OK);
    await act(async () => {
      r = await hook.result.current.signIn('a@b.co', 'x');
    });
    expect(r).toEqual(OK);
  });
});

describe('AuthProvider lifecycle', () => {
  it('unsubscribes on unmount and ignores events afterwards', async () => {
    const { hook, unsubscribe, emit } = await setup(null);
    await waitFor(() => expect(hook.result.current.status).toBe('signedOut'));
    await hook.unmount();
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    await emit({ type: 'signed_in', user: USER });
  });

  it('pauses token refresh in the background and resumes it in the foreground', async () => {
    let handler: (s: 'active' | 'background') => void = () => undefined;
    const remove = jest.fn();
    const spy = jest.spyOn(AppState, 'addEventListener').mockImplementation(((
      _: string,
      h: typeof handler,
    ) => {
      handler = h;
      return { remove };
    }) as never);
    const { service, hook } = await setup(null);
    expect(service.setForeground).toHaveBeenLastCalledWith(AppState.currentState === 'active');
    handler('background');
    expect(service.setForeground).toHaveBeenLastCalledWith(false);
    handler('active');
    expect(service.setForeground).toHaveBeenLastCalledWith(true);
    await hook.unmount();
    expect(remove).toHaveBeenCalled();
    spy.mockRestore();
  });

  it('refuses to be used outside the provider', async () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(renderHook(() => useAuth())).rejects.toThrow(/AuthProvider/);
    spy.mockRestore();
  });
});
