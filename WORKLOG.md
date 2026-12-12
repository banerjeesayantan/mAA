# WORKLOG

Append-only record of what has been built. Newest entry last.

## 2026-12-12 — Phase 0: Repository audit (no code written)

- Read: MASTER_RULES.md, README.md, .env.example, docs 00–12, prompts, supabase migration and storage notes (20 files).
- Created: docs/13_AUDIT_AND_PHASE_PLAN.md, WORKLOG.md.
- Tests executed: none (no code exists).
- Security checks: static review of 0001_core_schema.sql only; 6 doc/SQL conflicts and 10 security/integrity findings recorded, none yet fixed.
- External setup still required: Supabase dev project, Expo/EAS account, Android package ID. No external services created; no terms accepted.
- Status: awaiting approval of Phase 1 plan.

## 2026-12-12 — Phase 1: Expo foundation (approved)

Approved by owner: Supabase Auth, Expo Router + dependency list, temporary package ID `com.example.familymemory`, schema fixes deferred to Phase 2.

**Created**

- Tooling: package.json (scripts: start, lint, typecheck, test, format:check, check, export:android), tsconfig.json (strict), eslint.config.js, .prettierrc/.prettierignore, .gitignore, app.config.ts, eas.json.
- Config: src/config/{env,index}.ts; .env.example (client-only, replaces mixed file); supabase/functions/.env.example (server-only).
- Libs: src/lib/{supabase,sessionStorage,encryptedStorage,ids}.ts.
- Theme: src/theme/{tokens,index}.ts.
- UI: src/components/{Button,PlaceholderNotice,ConfigErrorScreen,ConfigGate,AvatarStage,Composer,DrawerContent}.tsx.
- Routes (src/app): _layout, (drawer)/{_layout,index,account,help}, agent/new, agent/[agentId]/{view,edit}, (auth)/welcome. All are labelled placeholders.
- Tests: tests/{env,encryptedStorage,theme,repoGuards,ids,screens}.
- Docs: docs/14_PHASE1_DEVELOPER_SETUP.md.
- Modified existing file: .env.example (split, per audit C1). No other pack files changed.

**Verified (actual results)**

- `npm run check` (prettier, eslint, tsc, jest): exit 0. Jest: 6 suites, 67 tests, all passing.
- Guard tests mutation-checked: planting a hex colour and a process.env secret reference made 3 guard tests and the ESLint rule fail; restored afterwards.
- `expo export --platform android` (placeholder env): succeeded, 4.6 MB Hermes bundle.
- Bundle scan: 0 occurrences of SUPABASE_SERVICE_ROLE_KEY, AI_PROVIDER_API_KEY, AI_PROVIDER_BASE_URL, REVENUECAT_WEBHOOK; placeholder public URL present (inlining works).
- `expo prebuild --platform android`: manifest removes CAMERA, RECORD_AUDIO, READ/WRITE_EXTERNAL_STORAGE, SYSTEM_ALERT_WINDOW; applicationId = com.example.familymemory. Generated android/ was deleted (gitignored).
- npm audit: 22 moderate, 0 high/critical; all glob/minimatch via Expo CLI and Jest tooling. Not fixed (suggested fix is a breaking downgrade to Expo 52).

**Bug found and fixed during testing**

- aes-js's utf8 helper corrupted non-BMP characters (emoji), which would have invalidated stored sessions for users with such characters in profile metadata. Replaced with own UTF-8 encode/decode, tested against TextEncoder.

**Deviations / additions to approved list (disclose)**

- Added expo-crypto (Expo first-party, secure random for the session key) instead of a random-values polyfill.
- Added react-dom and react-test-renderer pinned to 19.3.0 (peer requirements; exact-match to React), @types/node, @types/jest, @types/aes-js, react-native-worklets (Reanimated 4 requirement).
- EXPO_PUBLIC_APP_ENV (client) added; the pack's APP_ENV stays server-side only.
- Sentry/RevenueCat/Rive/Lottie not installed (still awaiting approval).
- Removed `userInterfaceStyle` from app config (needs expo-system-ui, not approved); app has light tokens only.

**NOT verified**

- Anything on a device or emulator (no Android SDK here): app launch, drawer gestures, Supabase client at runtime, SecureStore/AsyncStorage behaviour, encryption on-device.
- EAS build, eas.json validity, EAS environment variables.
- Expo Router navigation end to end (tests render components directly with a mocked router).
- Screen-reader behaviour on a device (only accessibility labels/roles are asserted in tests).

**External setup still required (not done by me)**: Supabase dev project, Expo account/EAS project, real package ID, app icon/splash.
**Next**: Phase 2 (schema hardening + storage policies + two-user/two-agent RLS tests against real Postgres).
