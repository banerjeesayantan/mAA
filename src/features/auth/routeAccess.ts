import type { AuthStatus } from './types';

export interface RouteAccess {
  /** Main app: drawer, agents, account. */
  app: boolean;
  /** Welcome, sign in, sign up, forgot password. */
  auth: boolean;
  /** Choosing a new password after a recovery link. Nothing else is reachable meanwhile. */
  recovery: boolean;
}

export function resolveRouteAccess(status: AuthStatus, passwordRecovery: boolean): RouteAccess {
  if (status === 'loading') return { app: false, auth: false, recovery: false };
  if (status === 'signedOut') return { app: false, auth: true, recovery: false };
  return passwordRecovery
    ? { app: false, auth: false, recovery: true }
    : { app: true, auth: false, recovery: false };
}
