import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';
import { getAuthRedirectUrl } from './redirect';
import type { AuthResult, AuthService, AuthStatus, AuthUser, SignOutScope } from './types';

interface AuthState {
  status: AuthStatus;
  user: AuthUser | null;
  passwordRecovery: boolean;
}

export interface AuthContextValue extends AuthState {
  signIn(email: string, password: string): Promise<AuthResult>;
  signUp(email: string, password: string): Promise<AuthResult<{ needsEmailConfirmation: boolean }>>;
  resendConfirmation(email: string): Promise<AuthResult>;
  requestPasswordReset(email: string): Promise<AuthResult>;
  exchangeCode(code: string): Promise<AuthResult>;
  updatePassword(newPassword: string): Promise<AuthResult>;
  signOut(scope?: SignOutScope): Promise<AuthResult>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ service, children }: { service: AuthService; children: ReactNode }) {
  const [state, setState] = useState<AuthState>({
    status: 'loading',
    user: null,
    passwordRecovery: false,
  });

  useEffect(() => {
    let active = true;
    // Subscribe first so no event is missed, then read the stored session as a fallback.
    const unsubscribe = service.subscribe((event) => {
      if (!active) return;
      setState((prev) => {
        switch (event.type) {
          case 'signed_in':
            return { ...prev, status: 'signedIn', user: event.user };
          case 'user_updated':
            return { ...prev, user: event.user };
          case 'password_recovery':
            return { status: 'signedIn', user: event.user, passwordRecovery: true };
          case 'signed_out':
            return { status: 'signedOut', user: null, passwordRecovery: false };
        }
      });
    });
    void service.getInitialUser().then((user) => {
      if (!active) return;
      setState((prev) =>
        prev.status === 'loading'
          ? { status: user ? 'signedIn' : 'signedOut', user, passwordRecovery: false }
          : prev,
      );
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [service]);

  // Token refresh only runs while the app is in the foreground.
  useEffect(() => {
    service.setForeground(AppState.currentState === 'active');
    const sub = AppState.addEventListener('change', (next) =>
      service.setForeground(next === 'active'),
    );
    return () => sub.remove();
  }, [service]);

  const updatePassword = useCallback(
    async (newPassword: string) => {
      const result = await service.updatePassword(newPassword);
      if (result.ok) setState((prev) => ({ ...prev, passwordRecovery: false }));
      return result;
    },
    [service],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      ...state,
      signIn: (email, password) => service.signInWithPassword(email, password),
      signUp: (email, password) => service.signUp(email, password, getAuthRedirectUrl()),
      resendConfirmation: (email) => service.resendConfirmation(email, getAuthRedirectUrl()),
      requestPasswordReset: (email) => service.requestPasswordReset(email, getAuthRedirectUrl()),
      exchangeCode: (code) => service.exchangeCodeForSession(code),
      updatePassword,
      signOut: (scope = 'local') => service.signOut(scope),
    }),
    [state, service, updatePassword],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>.');
  return ctx;
}
