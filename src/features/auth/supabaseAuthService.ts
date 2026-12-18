import type { AuthChangeEvent, Session, SupabaseClient, User } from '@supabase/supabase-js';
import { mapAuthError } from './errors';
import type { AuthEvent, AuthResult, AuthService, AuthUser } from './types';

/** The subset of the SDK we use. Typed from the real SDK so signature drift fails typecheck. */
export type SupabaseAuthClient = Pick<
  SupabaseClient['auth'],
  | 'getSession'
  | 'onAuthStateChange'
  | 'signInWithPassword'
  | 'signUp'
  | 'resend'
  | 'resetPasswordForEmail'
  | 'exchangeCodeForSession'
  | 'updateUser'
  | 'signOut'
  | 'startAutoRefresh'
  | 'stopAutoRefresh'
>;

const OK: AuthResult = { ok: true, value: undefined };

export function toAuthUser(user: User | null | undefined): AuthUser | null {
  if (!user) return null;
  return { id: user.id, email: user.email ?? null, emailConfirmed: !!user.email_confirmed_at };
}

function toEvent(event: AuthChangeEvent, session: Session | null): AuthEvent | null {
  const user = toAuthUser(session?.user);
  switch (event) {
    case 'INITIAL_SESSION':
    case 'SIGNED_IN':
    case 'TOKEN_REFRESHED':
      return user ? { type: 'signed_in', user } : { type: 'signed_out' };
    case 'SIGNED_OUT':
      return { type: 'signed_out' };
    case 'PASSWORD_RECOVERY':
      return user ? { type: 'password_recovery', user } : null;
    case 'USER_UPDATED':
      return user ? { type: 'user_updated', user } : null;
    default:
      return null;
  }
}

export function createSupabaseAuthService(auth: SupabaseAuthClient): AuthService {
  // Wrap every call so a thrown error can never escape to the UI with raw details.
  async function guard<T>(run: () => Promise<AuthResult<T>>): Promise<AuthResult<T>> {
    try {
      return await run();
    } catch (error) {
      return { ok: false, failure: mapAuthError(error) };
    }
  }

  return {
    async getInitialUser() {
      try {
        const { data } = await auth.getSession();
        return toAuthUser(data.session?.user);
      } catch {
        return null;
      }
    },

    subscribe(listener) {
      // Never call back into the SDK from inside this callback (documented deadlock risk).
      const { data } = auth.onAuthStateChange((event, session) => {
        const mapped = toEvent(event, session);
        if (mapped) listener(mapped);
      });
      return () => data.subscription.unsubscribe();
    },

    signInWithPassword: (email, password) =>
      guard(async () => {
        const { error } = await auth.signInWithPassword({ email, password });
        return error ? { ok: false, failure: mapAuthError(error) } : OK;
      }),

    signUp: (email, password, redirectTo) =>
      guard(async () => {
        const { data, error } = await auth.signUp({
          email,
          password,
          options: { emailRedirectTo: redirectTo },
        });
        if (error) {
          // An existing account must look exactly like a new one (no account enumeration).
          if (error.code === 'user_already_exists' || error.code === 'email_exists') {
            return { ok: true, value: { needsEmailConfirmation: true } };
          }
          return { ok: false, failure: mapAuthError(error) };
        }
        return { ok: true, value: { needsEmailConfirmation: data.session === null } };
      }),

    resendConfirmation: (email, redirectTo) =>
      guard(async () => {
        const { error } = await auth.resend({
          type: 'signup',
          email,
          options: { emailRedirectTo: redirectTo },
        });
        return error ? { ok: false, failure: mapAuthError(error) } : OK;
      }),

    requestPasswordReset: (email, redirectTo) =>
      guard(async () => {
        const { error } = await auth.resetPasswordForEmail(email, { redirectTo });
        return error ? { ok: false, failure: mapAuthError(error) } : OK;
      }),

    exchangeCodeForSession: (code) =>
      guard(async () => {
        const { error } = await auth.exchangeCodeForSession(code);
        return error ? { ok: false, failure: mapAuthError(error) } : OK;
      }),

    updatePassword: (newPassword) =>
      guard(async () => {
        const { error } = await auth.updateUser({ password: newPassword });
        return error ? { ok: false, failure: mapAuthError(error) } : OK;
      }),

    signOut: (scope) =>
      guard(async () => {
        const { error } = await auth.signOut({ scope });
        return error ? { ok: false, failure: mapAuthError(error) } : OK;
      }),

    setForeground(active) {
      // Fire and forget: refresh scheduling must never block or crash the UI.
      (active ? auth.startAutoRefresh() : auth.stopAutoRefresh()).catch(() => undefined);
    },
  };
}
