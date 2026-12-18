import {
  displayNameSchema,
  emailSchema,
  newPasswordProblem,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
  validate,
} from '@/features/auth/validation';

const goodPassword = 'correct horse battery staple';
const base = {
  email: 'sam@example.com',
  password: goodPassword,
  confirmPassword: goodPassword,
  adultConfirmed: true,
  termsAccepted: true,
};

describe('emailSchema', () => {
  it('trims and lowercases', () => {
    expect(emailSchema.parse('  Sam@Example.COM ')).toBe('sam@example.com');
  });
  it.each(['', '   ', 'plain', 'a@', '@b.co', 'a b@c.co', 'a@b', `${'a'.repeat(250)}@b.co`])(
    'rejects %p',
    (v) => {
      expect(emailSchema.safeParse(v).success).toBe(false);
    },
  );
});

describe('newPasswordProblem', () => {
  it('accepts a long passphrase', () => expect(newPasswordProblem(goodPassword)).toBeNull());
  it.each([
    ['too short', 'short1!'],
    ['11 characters', 'abcdefghijk'],
    ['too long', 'a1'.repeat(65)],
    ['one repeated character', 'aaaaaaaaaaaaaaaa'],
    ['contains "password"', 'MyPassword12345'],
    ['contains 123456', 'zebra-123456-moon'],
  ])('rejects %s', (_label, pw) => expect(newPasswordProblem(pw)).not.toBeNull());
  it('rejects a password containing the email name', () => {
    expect(newPasswordProblem('xx-samantha-purple-xx', 'samantha@example.com')).not.toBeNull();
  });
  it('allows exactly 12 and 128 characters', () => {
    expect(newPasswordProblem('abcdefghijkl')).toBeNull();
    expect(newPasswordProblem('ab'.repeat(64))).toBeNull();
  });
});

describe('signInSchema', () => {
  it('does not apply strength rules to existing passwords', () => {
    expect(signInSchema.safeParse({ email: 'sam@example.com', password: 'old' }).success).toBe(
      true,
    );
  });
  it('requires both fields', () => {
    expect(signInSchema.safeParse({ email: '', password: '' }).success).toBe(false);
  });
});

describe('signUpSchema', () => {
  it('accepts a valid sign-up', () => expect(signUpSchema.safeParse(base).success).toBe(true));
  it('requires the adult confirmation and terms', () => {
    const r = validate(signUpSchema, { ...base, adultConfirmed: false, termsAccepted: false });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.keys(r.errors).sort()).toEqual(['adultConfirmed', 'termsAccepted']);
  });
  it('reports a mismatch only after the password itself is acceptable', () => {
    const mismatch = validate(signUpSchema, {
      ...base,
      confirmPassword: 'something else entirely',
    });
    expect(!mismatch.ok && mismatch.errors.confirmPassword).toBe('Passwords do not match.');
    const weak = validate(signUpSchema, { ...base, password: 'short', confirmPassword: 'other' });
    expect(!weak.ok && Object.keys(weak.errors)).toEqual(['password']);
  });
});

describe('resetPasswordSchema', () => {
  it('enforces the same rules', () => {
    expect(
      resetPasswordSchema.safeParse({ password: goodPassword, confirmPassword: goodPassword })
        .success,
    ).toBe(true);
    expect(
      resetPasswordSchema.safeParse({ password: 'short', confirmPassword: 'short' }).success,
    ).toBe(false);
  });
});

describe('validate()', () => {
  it('never echoes submitted values in its errors', () => {
    const secret = 'Sup3r-secret-value';
    const r = validate(signUpSchema, { ...base, password: secret, confirmPassword: 'x' });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(JSON.stringify(r.errors)).not.toContain(secret);
  });
});

describe('displayNameSchema', () => {
  it('trims', () => expect(displayNameSchema.parse('  Sam  ')).toBe('Sam'));
  it('rejects empty, overlong and control characters', () => {
    expect(displayNameSchema.safeParse('   ').success).toBe(false);
    expect(displayNameSchema.safeParse('x'.repeat(81)).success).toBe(false);
    expect(displayNameSchema.safeParse('bad\u0000name').success).toBe(false);
    expect(displayNameSchema.safeParse('x'.repeat(80)).success).toBe(true);
  });
  it('allows non-Latin names and emoji', () => {
    expect(displayNameSchema.safeParse('नमस्ते 🌿').success).toBe(true);
  });
});
