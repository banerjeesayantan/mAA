import { resolveRouteAccess } from '@/features/auth/routeAccess';

describe('resolveRouteAccess', () => {
  it.each([
    ['loading', false, { app: false, auth: false, recovery: false }],
    ['loading', true, { app: false, auth: false, recovery: false }],
    ['signedOut', false, { app: false, auth: true, recovery: false }],
    ['signedOut', true, { app: false, auth: true, recovery: false }],
    ['signedIn', false, { app: true, auth: false, recovery: false }],
    ['signedIn', true, { app: false, auth: false, recovery: true }],
  ] as const)('%s, recovery=%s', (status, recovery, expected) => {
    expect(resolveRouteAccess(status, recovery)).toEqual(expected);
  });

  it('never opens more than one area at a time', () => {
    for (const status of ['loading', 'signedOut', 'signedIn'] as const) {
      for (const recovery of [false, true]) {
        const a = resolveRouteAccess(status, recovery);
        expect([a.app, a.auth, a.recovery].filter(Boolean).length).toBeLessThanOrEqual(1);
      }
    }
  });
  it('keeps the app closed during password recovery', () => {
    expect(resolveRouteAccess('signedIn', true).app).toBe(false);
  });
});
