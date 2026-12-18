import {
  AuthApiError,
  AuthRetryableFetchError,
  AuthSessionMissingError,
  AuthWeakPasswordError,
} from '@supabase/supabase-js';
import { failureMessage, mapAuthError } from '@/features/auth/errors';
import type { AuthFailureKind } from '@/features/auth/types';

const api = (code: string, status = 400, message = 'raw server message') =>
  new AuthApiError(message, status, code as never);

describe('mapAuthError', () => {
  it.each<[string, AuthFailureKind]>([
    ['invalid_credentials', 'invalid_credentials'],
    ['user_not_found', 'invalid_credentials'],
    ['email_not_confirmed', 'email_not_confirmed'],
    ['weak_password', 'weak_password'],
    ['same_password', 'same_password'],
    ['over_request_rate_limit', 'rate_limited'],
    ['over_email_send_rate_limit', 'rate_limited'],
    ['flow_state_not_found', 'invalid_link'],
    ['flow_state_expired', 'invalid_link'],
    ['bad_code_verifier', 'invalid_link'],
    ['otp_expired', 'invalid_link'],
    ['session_not_found', 'session_expired'],
    ['refresh_token_not_found', 'session_expired'],
    ['bad_jwt', 'session_expired'],
    ['some_future_code', 'unknown'],
  ])('maps %s to %s', (code, kind) => {
    expect(mapAuthError(api(code)).kind).toBe(kind);
  });

  it('treats HTTP 429 as rate limiting even without a known code', () => {
    expect(mapAuthError(api('whatever', 429)).kind).toBe('rate_limited');
  });
  it('recognises network failures', () => {
    expect(mapAuthError(new AuthRetryableFetchError('x', 0)).kind).toBe('network');
    expect(mapAuthError(new TypeError('Network request failed')).kind).toBe('network');
  });
  it('recognises SDK error classes', () => {
    expect(mapAuthError(new AuthWeakPasswordError('x', 422, ['length'])).kind).toBe(
      'weak_password',
    );
    expect(mapAuthError(new AuthSessionMissingError()).kind).toBe('session_expired');
  });
  it('falls back to unknown for anything else', () => {
    for (const e of [new Error('boom'), 'text', null, undefined, 42, {}]) {
      expect(mapAuthError(e).kind).toBe('unknown');
    }
  });
  it('never carries the raw server message', () => {
    const f = mapAuthError(api('user_not_found', 400, 'No user bob@secret.test'));
    expect(JSON.stringify(f)).not.toContain('bob@secret.test');
    expect(Object.keys(f)).toEqual(['kind']);
  });
});

describe('failureMessage', () => {
  const kinds: AuthFailureKind[] = [
    'invalid_credentials',
    'email_not_confirmed',
    'weak_password',
    'same_password',
    'rate_limited',
    'network',
    'invalid_link',
    'session_expired',
    'unknown',
  ];
  it.each(kinds)('has a safe, non-empty message for %s', (kind) => {
    const text = failureMessage({ kind });
    expect(text.length).toBeGreaterThan(10);
    expect(text).not.toMatch(/supabase|postgres|jwt|stack|exception/i);
  });
  it('gives wrong-password and unknown-account the identical message (no account enumeration)', () => {
    expect(failureMessage(mapAuthError(api('invalid_credentials')), 'sign_in')).toBe(
      failureMessage(mapAuthError(api('user_not_found')), 'sign_in'),
    );
  });
  it('adapts the session-expired wording for password reset', () => {
    expect(failureMessage({ kind: 'session_expired' }, 'reset_password')).toMatch(/reset/i);
  });
});
