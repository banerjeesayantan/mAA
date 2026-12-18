import {
  isAuthApiError,
  isAuthRetryableFetchError,
  isAuthSessionMissingError,
  isAuthWeakPasswordError,
} from '@supabase/supabase-js';
import type { AuthFailure, AuthFailureKind } from './types';

const fail = (kind: AuthFailureKind): AuthFailure => ({ kind });

/** Maps any thrown/returned SDK error to a safe category. Raw messages are never exposed. */
export function mapAuthError(error: unknown): AuthFailure {
  if (isAuthWeakPasswordError(error)) return fail('weak_password');
  if (isAuthRetryableFetchError(error)) return fail('network');
  if (isAuthSessionMissingError(error)) return fail('session_expired');
  if (isAuthApiError(error)) {
    switch (error.code) {
      case 'invalid_credentials':
      case 'user_not_found':
        return fail('invalid_credentials');
      case 'email_not_confirmed':
        return fail('email_not_confirmed');
      case 'weak_password':
        return fail('weak_password');
      case 'same_password':
        return fail('same_password');
      case 'over_request_rate_limit':
      case 'over_email_send_rate_limit':
        return fail('rate_limited');
      case 'flow_state_not_found':
      case 'flow_state_expired':
      case 'bad_code_verifier':
      case 'otp_expired':
        return fail('invalid_link');
      case 'session_not_found':
      case 'session_expired':
      case 'refresh_token_not_found':
      case 'bad_jwt':
        return fail('session_expired');
    }
    if (error.status === 429) return fail('rate_limited');
    return fail('unknown');
  }
  // fetch() rejects with a TypeError when the network is unreachable (React Native included).
  if (error instanceof TypeError) return fail('network');
  return fail('unknown');
}

export type FailureContext =
  'sign_in' | 'sign_up' | 'reset_request' | 'reset_password' | 'link' | 'general';

/**
 * User-facing copy. Deliberately vague where precision would leak whether an account exists
 * (sign-in, sign-up, reset request).
 */
export function failureMessage(failure: AuthFailure, context: FailureContext = 'general'): string {
  switch (failure.kind) {
    case 'invalid_credentials':
      return 'Email or password is incorrect.';
    case 'email_not_confirmed':
      return 'Please confirm your email first. Check your inbox for the link.';
    case 'weak_password':
      return 'Choose a stronger password.';
    case 'same_password':
      return 'Choose a password you have not used before.';
    case 'rate_limited':
      return 'Too many attempts. Please wait a few minutes and try again.';
    case 'network':
      return 'Could not reach the server. Check your connection and try again.';
    case 'invalid_link':
      return 'This link is invalid or has expired. Please request a new one.';
    case 'session_expired':
      return context === 'reset_password'
        ? 'Your reset session expired. Please request a new reset email.'
        : 'Your session expired. Please sign in again.';
    case 'unknown':
      return 'Something went wrong. Please try again.';
  }
}
