# 16 — Phase 3: Authentication

Status: implemented and tested **against test doubles and the real router**. **Real sign-in, sign-up, password reset and email delivery have NOT been verified**: they need a Supabase project and an email provider (see "Setup you must do").

## What was built

- Email + password with Supabase Auth, PKCE flow, `familymemory://auth/callback` deep link for confirmation and recovery.
- Screens: Welcome, Sign in, Create account, Forgot password, Choose new password, link callback, and a real Account screen (email, display name, sign out, sign out of all devices).
- Route protection with `Stack.Protected`: signed-out users reach only the auth screens; a password-recovery session reaches only the reset screen; the callback route is always reachable.
- Session stored encrypted (Phase 1), refresh paused in the background, Android backup disabled.
- Code: `src/features/auth/*`, `src/features/profile/*`, screens in `src/app`, shared form components in `src/components`.

## Security properties (each has a test)

| Property                                 | How                                                                                                                                                           |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No account enumeration                   | Wrong password and unknown account show identical text; sign-up for an existing address looks like a new one; reset request shows the same message either way |
| No raw server text in the UI or logs     | Errors are reduced to a category; no `console.*` anywhere in `src` (guard test)                                                                               |
| Passwords hidden, correct autofill hints | `secureTextEntry`, `current-password` / `new-password`, no autocorrect or capitalisation                                                                      |
| Password rules                           | 12 to 128 characters, rejects repeated characters, common words and the email name (client-side; the server minimum is the real control)                      |
| Links are validated                      | Only a short opaque code is accepted; any `error*` parameter is rejected without display; the code is exchanged once                                          |
| PKCE                                     | `flowType: 'pkce'`; the verifier never leaves the device                                                                                                      |
| Route access                             | App closed when signed out and during recovery; auth screens closed when signed in                                                                            |
| Double-submit                            | Buttons disable while a request is in flight                                                                                                                  |
| Resend throttling                        | 60 second client cooldown (the server's rate limits are the real control)                                                                                     |
| Sign-out                                 | This device by default; all devices behind a confirmation; failures are reported, not hidden                                                                  |
| Backups                                  | `allowBackup: false`; the encryption key is in SecureStore, which Expo excludes from backups                                                                  |
| No second Supabase client                | Guard test: `createClient` only in `src/lib/supabase.ts`                                                                                                      |

## Findings made while building (all fixed)

1. Signed-out users on a protected link landed on **Sign in**, not Welcome (the router chose an arbitrary first screen). Fixed with an explicit anchor; covered by real-router tests.
2. `Linking.createURL` depends on the Expo manifest and on the run mode, so the redirect URL could differ from the allow-list entry. Replaced with a fixed constant and a test tying it to `app.config.ts`.
3. The recovery lock depended on the callback screen navigating. The root navigator now enforces it independently.
4. Android backup was enabled. Disabled.

## Setup you must do (I did none of these)

Create a Supabase **development** project, then in the dashboard (verify names against current Supabase docs):

1. **Authentication, URL Configuration:** add `familymemory://auth/callback` to Redirect URLs. Set Site URL to a real HTTPS page you control (placeholder is acceptable for development only).
2. **Providers, Email:** enabled; **Confirm email: ON** (the UI assumes it; with it off the existing-account masking and "check your email" step change).
3. **Password:** minimum length 12; enable leaked-password protection if your plan offers it.
4. **Rate limits:** review the defaults for sign-in, sign-up and email sending.
5. **Email delivery:** Supabase's built-in mailer is heavily rate-limited and meant for testing. Production needs a **custom SMTP provider** (a third-party account and terms that need your approval).
6. **Email templates:** keep the PKCE-compatible confirmation link; check wording for the confirmation and reset emails.
7. **Anonymous sign-ins:** off. **Refresh token rotation:** on.
8. Consider CAPTCHA on sign-up and reset (another vendor; needs approval), and enable TOTP MFA for later.
9. Put the project URL and anon key in `.env.local` (never the service-role key; the app refuses it).
   Then: `supabase db push`, run `supabase test db`, and exercise sign-up, confirmation, sign-in, reset and sign-out on a real Android device or emulator.

## Not verified

Real sign-up, confirmation, sign-in, reset, token refresh and sign-out against Supabase; email delivery; the deep link opening the app on a device; session persistence across app restarts (SecureStore plus AsyncStorage); what `signOut` does when offline (the SDK may keep the local session if the server call fails, which the UI reports as an error); TalkBack and password-manager behaviour; keyboard handling; drawer visuals and gestures (the real-router tests replace only the drawer layout); the profile read and update against the Phase 2 RLS (tested with a fake client only).

## Open decisions

- **Custom scheme vs Android App Links.** Another app can register the same custom scheme. PKCE prevents a stolen code from being redeemed, but verified App Links (an HTTPS domain you own) are the better launch design.
- **Adult confirmation wording and age threshold** vary by region: legal review. **Terms of Use and Privacy Policy do not exist yet**; the sign-up screen says so. Recording consent server-side (the `consent_records` table exists) needs an Edge Function in a later phase.
- **Two-step verification** is shown as not implemented (phase 12 placeholder). Docs call for it for account owners where available.
- **Social sign-in** (Google, Apple) is not included; it needs external provider accounts.
- **Account deletion and export** are placeholders until phase 12.
