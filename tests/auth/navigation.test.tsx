import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { join } from 'path';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';

/**
 * Renders the REAL route tree (src/app), root layout, AuthProvider, auth service and guards.
 * Only the Supabase SDK and the config module are faked.
 */
jest.setTimeout(60000);

// Only the drawer LAYOUT is replaced (it needs Reanimated, which has no simple Jest setup in
// v4). Routes, the root layout, guards, provider and service are all real. Drawer visuals and
// gestures are therefore NOT covered here and need a device.
/* eslint-disable @typescript-eslint/no-require-imports */
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router/drawer', () => {
  const { Slot } = require('expo-router');
  function Drawer() {
    return <Slot />;
  }
  Drawer.Screen = function DrawerScreen() {
    return null;
  };
  return { Drawer };
});
require('react-native-gesture-handler/jestSetup');
/* eslint-enable @typescript-eslint/no-require-imports */

const mockAuth = {
  session: null as Session | null,
  callback: null as ((e: AuthChangeEvent, s: Session | null) => void) | null,
  exchange: jest.fn(),
  updateUser: jest.fn(),
  agents: [] as unknown[],
};
jest.mock('@/config', () => ({
  configResult: {
    ok: true,
    config: {
      appEnv: 'development',
      supabaseUrl: 'https://x.supabase.co',
      supabaseAnonKey: 'sb_publishable_x',
    },
  },
}));
jest.mock('@/lib/supabase', () => ({
  getSupabase: () => ({
    auth: {
      getSession: async () => ({ data: { session: mockAuth.session }, error: null }),
      onAuthStateChange: (cb: typeof mockAuth.callback) => {
        mockAuth.callback = cb;
        return { data: { subscription: { unsubscribe: jest.fn() } } };
      },
      exchangeCodeForSession: (code: string) => mockAuth.exchange(code),
      signInWithPassword: jest.fn(),
      signUp: jest.fn(),
      resend: jest.fn(),
      resetPasswordForEmail: jest.fn(),
      updateUser: (a: unknown) => mockAuth.updateUser(a),
      signOut: jest.fn(),
      startAutoRefresh: jest.fn().mockResolvedValue(undefined),
      stopAutoRefresh: jest.fn().mockResolvedValue(undefined),
    },
    from: (table: string) =>
      table === 'agents'
        ? { select: () => ({ order: async () => ({ data: mockAuth.agents, error: null }) }) }
        : {
            select: () => ({
              maybeSingle: async () => ({ data: { display_name: 'Sam' }, error: null }),
            }),
          },
    functions: { invoke: jest.fn() },
  }),
}));

const session = {
  user: { id: 'u1', email: 'sam@example.com', email_confirmed_at: '2026-01-01T00:00:00Z' },
} as unknown as Session;
const fire = (event: AuthChangeEvent, s: Session | null) =>
  act(async () => mockAuth.callback?.(event, s));
const APP = join(process.cwd(), 'src', 'app');

beforeEach(() => {
  mockAuth.session = null;
  mockAuth.callback = null;
  mockAuth.agents = [];
  mockAuth.exchange = jest.fn().mockResolvedValue({ data: {}, error: null });
  mockAuth.updateUser = jest.fn().mockResolvedValue({ data: {}, error: null });
});

describe('route guards in the real router', () => {
  it('signed out: the app opens on the welcome screen', async () => {
    await renderRouter(APP, { initialUrl: '/' });
    expect(await screen.findByText('Create an account')).toBeTruthy();
    expect(screen.queryByText('No companion yet')).toBeNull();
  });

  it('signed out: a protected deep link does not show the app', async () => {
    await renderRouter(APP, { initialUrl: '/account' });
    expect(await screen.findByText('Create an account')).toBeTruthy();
    expect(screen.queryByText('Security')).toBeNull();
  });

  it('signed out: agent routes are protected too', async () => {
    await renderRouter(APP, { initialUrl: '/agent/3f2b8c1e-5d4a-4b6c-9e7f-0a1b2c3d4e5f/view' });
    expect(await screen.findByText('Create an account')).toBeTruthy();
    expect(screen.queryByText('Agent overview')).toBeNull();
  });

  it('signed in: opens the companion screen, and auth screens are not reachable', async () => {
    mockAuth.session = session;
    await renderRouter(APP, { initialUrl: '/' });
    expect(await screen.findByText('No companion yet')).toBeTruthy();
  });

  it('signed in: a deep link to sign-in does not show the sign-in form', async () => {
    mockAuth.session = session;
    await renderRouter(APP, { initialUrl: '/sign-in' });
    await waitFor(() => expect(screen.queryByText('Forgot password?')).toBeNull());
  });

  it('signing out sends the user back to welcome', async () => {
    mockAuth.session = session;
    await renderRouter(APP, { initialUrl: '/' });
    await screen.findByText('No companion yet');
    await fire('SIGNED_OUT', null);
    expect(await screen.findByText('Create an account')).toBeTruthy();
    expect(screen.queryByText('No companion yet')).toBeNull();
  });

  it('a password-recovery session can only reach the reset screen', async () => {
    await renderRouter(APP, { initialUrl: '/' });
    await screen.findByText('Create an account');
    await fire('PASSWORD_RECOVERY', session);
    expect(await screen.findByText('Choose a new password')).toBeTruthy();
    expect(screen.queryByText('No companion yet')).toBeNull();
  });

  it('the email-link route is reachable while signed out and exchanges the code once', async () => {
    await renderRouter(APP, {
      initialUrl: '/auth/callback?code=a1b2c3d4-e5f6-7890-abcd-ef1234567890',
    });
    await waitFor(() => expect(mockAuth.exchange).toHaveBeenCalledTimes(1));
    expect(mockAuth.exchange).toHaveBeenCalledWith('a1b2c3d4-e5f6-7890-abcd-ef1234567890');
  });

  it('the email-link route rejects a malformed code', async () => {
    await renderRouter(APP, { initialUrl: '/auth/callback?code=%3Cscript%3E' });
    expect(await screen.findByText('We could not use that link')).toBeTruthy();
    expect(mockAuth.exchange).not.toHaveBeenCalled();
  });

  it('full recovery flow: link, new password, then the app (never an error screen)', async () => {
    mockAuth.exchange = jest.fn(async () => {
      await mockAuth.callback?.('SIGNED_IN', session);
      await mockAuth.callback?.('PASSWORD_RECOVERY', session);
      return { data: {}, error: null };
    });
    await renderRouter(APP, {
      initialUrl: '/auth/callback?code=a1b2c3d4-e5f6-7890-abcd-ef1234567890',
    });
    expect(await screen.findByText('Choose a new password')).toBeTruthy();
    expect(screen.queryByText('We could not use that link')).toBeNull();

    const pw = 'correct horse battery staple';
    await fireEvent.changeText(screen.getByLabelText('New password'), pw);
    await fireEvent.changeText(screen.getByLabelText('Confirm new password'), pw);
    await fireEvent.press(screen.getByRole('button', { name: 'Save new password' }));

    expect(mockAuth.updateUser).toHaveBeenCalledWith({ password: pw });
    expect(await screen.findByText('No companion yet')).toBeTruthy();
    expect(screen.queryByText('We could not use that link')).toBeNull();
    expect(screen.queryByText('Choose a new password')).toBeNull();
  });

  it('confirming an email link signs the user in and opens the app', async () => {
    mockAuth.exchange = jest.fn(async () => {
      await mockAuth.callback?.('SIGNED_IN', session);
      return { data: {}, error: null };
    });
    await renderRouter(APP, {
      initialUrl: '/auth/callback?code=a1b2c3d4-e5f6-7890-abcd-ef1234567890',
    });
    expect(await screen.findByText('No companion yet')).toBeTruthy();
    expect(screen.queryByText('We could not use that link')).toBeNull();
  });

  describe('with companions', () => {
    const MINE = '3f2b8c1e-5d4a-4b6c-9e7f-0a1b2c3d4e5f';
    const row = {
      id: MINE,
      name: 'Mum',
      status: 'active',
      avatar_key: null,
      created_at: '2026-01-01',
      agent_settings: [{ language_code: 'hi' }],
    };

    it("shows the signed-in user's companion on the main screen", async () => {
      mockAuth.session = session;
      mockAuth.agents = [row];
      await renderRouter(APP, { initialUrl: '/' });
      expect(await screen.findByText('Mum')).toBeTruthy();
      expect(screen.queryByText('No companion yet')).toBeNull();
    });

    it('opens details for an own companion by deep link', async () => {
      mockAuth.session = session;
      mockAuth.agents = [row];
      await renderRouter(APP, { initialUrl: `/agent/${MINE}/view` });
      expect(await screen.findByText(/never shared with your other companions/)).toBeTruthy();
      expect(screen.getByText('हिन्दी (Hindi)')).toBeTruthy();
    });

    it('shows "not found" for a deep link to an id that is not the user\'s', async () => {
      mockAuth.session = session;
      mockAuth.agents = [row];
      await renderRouter(APP, { initialUrl: '/agent/99999999-9999-4999-8999-999999999999/view' });
      expect(await screen.findByText('Companion not found')).toBeTruthy();
      expect(screen.queryByText('Mum')).toBeNull();
    });

    it('does not show companions after signing out', async () => {
      mockAuth.session = session;
      mockAuth.agents = [row];
      await renderRouter(APP, { initialUrl: '/' });
      await screen.findByText('Mum');
      await fire('SIGNED_OUT', null);
      expect(await screen.findByText('Create an account')).toBeTruthy();
      expect(screen.queryByText('Mum')).toBeNull();
    });
  });
});
