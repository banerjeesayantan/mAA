import { parseAuthCallback } from '@/features/auth/callbackParams';

describe('parseAuthCallback', () => {
  it('accepts a well-formed code', () => {
    expect(parseAuthCallback({ code: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' })).toEqual({
      kind: 'code',
      code: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
    });
  });
  it('accepts the array form used by the router', () => {
    expect(parseAuthCallback({ code: ['abcdefgh1234'] })).toEqual({
      kind: 'code',
      code: 'abcdefgh1234',
    });
  });
  it('reports an empty link', () => {
    expect(parseAuthCallback({})).toEqual({ kind: 'empty' });
  });
  it.each([
    { error: 'access_denied' },
    { error_code: 'otp_expired' },
    { error_description: 'Email link is invalid' },
  ])('treats %p as an error without surfacing its text', (params) => {
    expect(parseAuthCallback(params)).toEqual({ kind: 'error' });
  });
  it('lets an error win over a code', () => {
    expect(parseAuthCallback({ code: 'abcdefgh1234', error: 'access_denied' })).toEqual({
      kind: 'error',
    });
  });
  it.each([
    '<script>alert(1)</script>',
    'short',
    'a'.repeat(513),
    '../../etc/passwd',
    'abc def ghi 1234',
    'abcdefgh1234; drop table',
    '',
    'abcd%2e%2e%2f1234',
  ])('rejects suspicious or malformed code %p', (code) => {
    expect(parseAuthCallback({ code })).toEqual({ kind: 'error' });
  });
});
