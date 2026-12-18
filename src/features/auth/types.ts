/** Auth domain types. UI code depends on these, never on the Supabase SDK directly. */

export interface AuthUser {
  id: string;
  email: string | null;
  emailConfirmed: boolean;
}

export type AuthStatus = 'loading' | 'signedOut' | 'signedIn';

export type AuthFailureKind =
  | 'invalid_credentials'
  | 'email_not_confirmed'
  | 'weak_password'
  | 'same_password'
  | 'rate_limited'
  | 'network'
  | 'invalid_link'
  | 'session_expired'
  | 'unknown';

/** Failures carry only a category: never raw server messages, which can contain user data. */
export interface AuthFailure {
  kind: AuthFailureKind;
}

export type AuthResult<T = void> = { ok: true; value: T } | { ok: false; failure: AuthFailure };

export type AuthEvent =
  | { type: 'signed_in'; user: AuthUser }
  | { type: 'signed_out' }
  | { type: 'password_recovery'; user: AuthUser }
  | { type: 'user_updated'; user: AuthUser };

export type SignOutScope = 'local' | 'global';

export interface AuthService {
  /** Reads the locally stored session (no network). */
  getInitialUser(): Promise<AuthUser | null>;
  subscribe(listener: (event: AuthEvent) => void): () => void;
  signInWithPassword(email: string, password: string): Promise<AuthResult>;
  /** `needsEmailConfirmation` is false only when the project has confirmations switched off. */
  signUp(
    email: string,
    password: string,
    redirectTo: string,
  ): Promise<AuthResult<{ needsEmailConfirmation: boolean }>>;
  resendConfirmation(email: string, redirectTo: string): Promise<AuthResult>;
  requestPasswordReset(email: string, redirectTo: string): Promise<AuthResult>;
  exchangeCodeForSession(code: string): Promise<AuthResult>;
  updatePassword(newPassword: string): Promise<AuthResult>;
  signOut(scope: SignOutScope): Promise<AuthResult>;
  /** Pause token refresh in the background and resume it in the foreground. */
  setForeground(active: boolean): void;
}
