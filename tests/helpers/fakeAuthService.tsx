import { act } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { AuthProvider } from '@/features/auth/AuthProvider';
import type {
  AuthEvent,
  AuthFailureKind,
  AuthResult,
  AuthService,
  AuthUser,
} from '@/features/auth/types';

/**
 * TEST DOUBLE for the AuthService interface. It exercises our UI and state logic; it is NOT
 * evidence that real Supabase sign-in works (see docs/16_PHASE3_AUTHENTICATION.md).
 */
// @types/jest still uses jest.fn<Return, Args>; this keeps mocks typed from the real interface.
const mockFn = <F extends (...args: never[]) => unknown>(impl?: F) =>
  jest.fn<ReturnType<F>, Parameters<F>>(
    impl as ((...args: Parameters<F>) => ReturnType<F>) | undefined,
  );

export const OK: AuthResult = { ok: true, value: undefined };
export const failure = <T = void,>(kind: AuthFailureKind): AuthResult<T> => ({
  ok: false,
  failure: { kind },
});

export const USER: AuthUser = { id: 'user-1', email: 'sam@example.com', emailConfirmed: true };

export function createFakeAuthService(initialUser: AuthUser | null = null) {
  let listener: ((e: AuthEvent) => void) | null = null;
  const unsubscribe = jest.fn();
  const service = {
    getInitialUser: mockFn<AuthService['getInitialUser']>().mockResolvedValue(initialUser),
    subscribe: mockFn<AuthService['subscribe']>((l) => {
      listener = l;
      return unsubscribe;
    }),
    signInWithPassword: mockFn<AuthService['signInWithPassword']>().mockResolvedValue(OK),
    signUp: mockFn<AuthService['signUp']>().mockResolvedValue({
      ok: true,
      value: { needsEmailConfirmation: true },
    }),
    resendConfirmation: mockFn<AuthService['resendConfirmation']>().mockResolvedValue(OK),
    requestPasswordReset: mockFn<AuthService['requestPasswordReset']>().mockResolvedValue(OK),
    exchangeCodeForSession: mockFn<AuthService['exchangeCodeForSession']>().mockResolvedValue(OK),
    updatePassword: mockFn<AuthService['updatePassword']>().mockResolvedValue(OK),
    signOut: mockFn<AuthService['signOut']>().mockResolvedValue(OK),
    setForeground: mockFn<AuthService['setForeground']>(),
  };
  return {
    service,
    unsubscribe,
    emit: (event: AuthEvent) => act(async () => listener?.(event)),
  };
}

export function withAuth(service: AuthService) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <AuthProvider service={service}>{children}</AuthProvider>;
  };
}
