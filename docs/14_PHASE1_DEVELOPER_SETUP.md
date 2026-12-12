# 14 — Phase 1 Developer Setup

Status: Phase 1 foundation (no auth, no data, no backend calls yet).

## Run the checks (no accounts needed)

```bash
npm install
npm run check          # format:check + lint + typecheck + tests
npm run export:android # verifies the Android JS bundle builds
```

`export:android` needs the three public variables set, e.g. with placeholder values:
`EXPO_PUBLIC_SUPABASE_URL=https://placeholder.supabase.co EXPO_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_placeholder EXPO_PUBLIC_APP_ENV=development`

## Configuration

- `.env.example` (repo root): client-only, every name starts with `EXPO_PUBLIC_`. Copy to `.env.local`.
- `supabase/functions/.env.example`: server-only secrets for Edge Functions. Never copy into the app.
- All settings are validated at startup in `src/config/env.ts`. If invalid, the app shows a
  configuration error screen (variable names only, never values) instead of running.
- A service-role / `sb_secret_` key in the anon-key variable is rejected.
- Only `src/config/` may read `process.env` (ESLint rule + test).

## Android development build (manual, needs your accounts)

These steps create or touch external accounts and were NOT performed or verified:

1. Create a Supabase **development** project; put its URL and anon/publishable key in `.env.local`.
2. `npx eas-cli login`, then `npx eas-cli init` (creates the EAS project and writes its ID).
3. Define the three `EXPO_PUBLIC_*` variables in the EAS `development` environment.
4. `npx eas-cli build --profile development --platform android` and install the APK.
5. `npx expo start --dev-client` and open the app.
   `eas.json` has not been validated by EAS CLI (the `environment` keys especially); expect to adjust.

## Before any store upload

- Replace the temporary Android package `com.example.familymemory` in `app.config.ts`. It is permanent once published.
- Add real app icon and splash assets (none exist yet).

## Where things live

| Path              | Purpose                                                    |
| ----------------- | ---------------------------------------------------------- |
| `src/app/`        | Expo Router routes (drawer, agent stubs, auth stub)        |
| `src/config/`     | Validated environment configuration                        |
| `src/lib/`        | Supabase client, encrypted session storage, id parsing     |
| `src/theme/`      | Design tokens (only place raw colours/spacing are defined) |
| `src/components/` | Shared components                                          |
| `tests/`          | Unit, component and repository-guard tests                 |
