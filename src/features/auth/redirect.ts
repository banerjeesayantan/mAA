/** Must equal `scheme` in app.config.ts (enforced by a test). */
export const APP_SCHEME = 'familymemory';

/**
 * Where Supabase email links return to. A fixed value (not derived at runtime) so it matches
 * the Supabase project's redirect allow-list exactly (Authentication > URL Configuration);
 * see docs/16_PHASE3_AUTHENTICATION.md.
 */
export const AUTH_REDIRECT_URL = `${APP_SCHEME}://auth/callback`;

export function getAuthRedirectUrl(): string {
  return AUTH_REDIRECT_URL;
}
