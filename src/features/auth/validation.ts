import { z } from 'zod';

export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 128;
export const DISPLAY_NAME_MAX = 80;

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, 'Enter your email address.')
  .max(254, 'That email address is too long.')
  .pipe(z.email('Enter a valid email address.'));

// A few obviously guessable choices. The real defence is the server-side minimum length and
// leaked-password protection (see docs/16_PHASE3_AUTHENTICATION.md); this only avoids the worst.
const COMMON = ['password', 'passw0rd', 'qwerty', 'letmein', '123456', 'iloveyou', 'welcome'];

/** Returns a user-facing problem with a NEW password, or null when acceptable. */
export function newPasswordProblem(password: string, email?: string): string | null {
  if (password.length < PASSWORD_MIN) return `Use at least ${PASSWORD_MIN} characters.`;
  if (password.length > PASSWORD_MAX) return `Use at most ${PASSWORD_MAX} characters.`;
  if (/^(.)\1+$/.test(password)) return 'Choose a password that is harder to guess.';
  const lower = password.toLowerCase();
  if (COMMON.some((c) => lower.includes(c))) return 'Choose a password that is harder to guess.';
  const local = email?.split('@')[0]?.toLowerCase() ?? '';
  if (local.length >= 4 && lower.includes(local))
    return 'Do not include your email in your password.';
  return null;
}

export const signInSchema = z.object({
  email: emailSchema,
  password: z
    .string()
    .min(1, 'Enter your password.')
    .max(PASSWORD_MAX, 'That password is too long.'),
});

export const signUpSchema = z
  .object({
    email: emailSchema,
    password: z.string(),
    confirmPassword: z.string(),
    adultConfirmed: z.literal(true, { error: 'Please confirm this to continue.' }),
    termsAccepted: z.literal(true, { error: 'Please accept the terms to continue.' }),
  })
  .superRefine((v, ctx) => {
    const problem = newPasswordProblem(v.password, v.email);
    if (problem) ctx.addIssue({ code: 'custom', path: ['password'], message: problem });
    else if (v.password !== v.confirmPassword) {
      ctx.addIssue({
        code: 'custom',
        path: ['confirmPassword'],
        message: 'Passwords do not match.',
      });
    }
  });

export const resetPasswordSchema = z
  .object({ password: z.string(), confirmPassword: z.string() })
  .superRefine((v, ctx) => {
    const problem = newPasswordProblem(v.password);
    if (problem) ctx.addIssue({ code: 'custom', path: ['password'], message: problem });
    else if (v.password !== v.confirmPassword) {
      ctx.addIssue({
        code: 'custom',
        path: ['confirmPassword'],
        message: 'Passwords do not match.',
      });
    }
  });

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const displayNameSchema = z
  .string()
  .trim()
  .min(1, 'Enter a name.')
  .max(DISPLAY_NAME_MAX, `Use at most ${DISPLAY_NAME_MAX} characters.`)
  .refine((v) => !/[\u0000-\u001f\u007f]/.test(v), 'That name contains unsupported characters.');

export type FieldErrors<K extends string = string> = Partial<Record<K, string>>;

/** First problem per field; never echoes the submitted values. */
export function validate<S extends z.ZodType>(
  schema: S,
  input: unknown,
): { ok: true; data: z.output<S> } | { ok: false; errors: FieldErrors } {
  const parsed = schema.safeParse(input);
  if (parsed.success) return { ok: true, data: parsed.data };
  const errors: FieldErrors = {};
  for (const issue of parsed.error.issues) {
    const key = String(issue.path[0] ?? 'form');
    if (!(key in errors)) errors[key] = issue.message;
  }
  return { ok: false, errors };
}
