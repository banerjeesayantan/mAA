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

## 2026-12-12 — Phase 1 published to GitHub

Pushed 64 files (commit 6dcfd7e) to the private repo banerjeesayantan/mAA using a one-off fine-grained token passed only as an HTTP header (not stored in git config, files or remote URL). The token was pasted into the chat and must be deleted by the owner on GitHub. The GitHub connector in this environment is read-only for this repo (writes return 403), so future pushes need a fresh short-lived token or a patch.

## 2026-12-12 — Phase 2: schema hardening, storage policy, RLS test suite

**Created**

- supabase/migrations/0002_hardening_and_isolation.sql, 0003_private_storage_bucket.sql (0001 untouched; forward migrations).
- supabase/tests/support/{00_supabase_shim,01_test_helpers}.sql (test-only; shim refuses to run if auth/storage schemas exist).
- supabase/tests/database/01..05_*.test.sql (pgTAP), scripts/db-test.sh, `npm run db:test`.
- docs/15_PHASE2_DATABASE_SECURITY.md; rewrote supabase/STORAGE_POLICIES.md; appended ADR to docs/05_DATABASE_AND_RLS.md.
- Removed redundant app.json (app.config.ts is the single config; `expo config` verified).

**Environment I had to set up (sandbox only):** PostgreSQL 16.16, pgvector 0.6.0, pgTAP 1.3 + pg_prove via apt. Not Supabase-managed Postgres.

**Verified (actual results)**

- scripts/db-test.sh: migrations 0001-0003 apply; 0002 and 0003 re-apply cleanly; 5 suites, 427 assertions, all pass. (63 grants/structure, 109 read isolation, 122 write isolation, 101 integrity, 32 storage.)
- Mutation check: 10 deliberate security weakenings, 10 caught. One first attempt was "missed" only because my mutation SQL had a wrong parameter name; redone correctly and caught.
- npm run check (format, lint, tsc, jest): exit 0, 67 tests. (Phase 1 code unchanged.)

**Problems found while building (all in my own work, fixed)**

- Re-running 0002 failed: it dropped unique constraints that foreign keys depend on. Now added only when missing.
- Two of my test constructs were invalid (data-modifying WITH inside a scalar subquery; SET ROLE tested from a superuser session, which silently ran later checks as superuser). Replaced with an affected_rows helper and structural role-membership checks.
- No defects in the final schema were revealed by the suites beyond the above; the evidence of the suites' discriminating power is the mutation run, not first-run failures.

**NOT verified**: a real Supabase project (managed Postgres, PostgREST, Storage API, signed URLs, Realtime); policy performance at scale. See docs/15.
**Decisions/open items for owner**: consent records cascade-delete with an agent (legal retention?); audit events lose agent link on delete; Postgres 15+ required.
**External setup still required**: Supabase development project to run `supabase db push` and `supabase test db`; fresh GitHub token to push Phase 2.
**Next**: Phase 3 (authentication) or, if you prefer, first apply Phase 2 to a real Supabase dev project and run the suite there.

## 2026-12-12 — Phase 2 pushed to GitHub

Pushed commit 913f264 (16 files) to banerjeesayantan/mAA on the owner's explicit instruction to reuse the token they had provided (same one-off-header method; no trace of the token in .git, verified). The owner should delete that token.

## 2026-12-12 — Phase 3: Authentication (email + password, PKCE)

**Created**

- src/features/auth/{types,validation,errors,callbackParams,redirect,routeAccess,supabaseAuthService,AuthProvider}; src/features/profile/{profileService,AccountScreen}.
- Screens: src/app/(auth)/{_layout,welcome,sign-in,sign-up,forgot-password}, src/app/reset-password, src/app/auth/callback, real src/app/(drawer)/account. Root layout rewritten with Stack.Protected guards.
- Components: TextField, FormMessage, Checkbox, FormScreen, LoadingScreen; hooks/useCooldown.
- Tests: tests/auth/* (9 files) + tests/helpers/fakeAuthService.tsx; added 4 guards to tests/repoGuards.test.ts.
- docs/16_PHASE3_AUTHENTICATION.md. Modified: src/lib/supabase.ts (flowType pkce), app.config.ts (allowBackup false), src/app/_layout.tsx, welcome screen (replaces placeholder).
- No new dependencies.

**Verified (actual results)**

- npm run check (prettier, eslint, tsc, jest): exit 0, 15 suites, 236 tests passing (final run).
- Real-router tests (expo-router testing library on the real src/app tree, real root layout, provider, service and guards; only the Supabase SDK, config and the drawer layout are faked): 11 passing, incl. signed-out redirect to Welcome, protected deep links, recovery lock, full link -> reset -> app flow.
- Mutation check: 9 deliberate auth weakenings, 9 caught (recovery opens app, callback accepts any code, sign-up reveals existing account, unknown account distinguishable, password visible, code exchanged twice, app routes unprotected, sign-out defaults to all devices, server text leaks). One run first showed "missed"; the cause was my script mis-parsing jest output, not a test gap (direct run failed as expected).
- expo export (android) succeeds, 5.3 MB; bundle has no server-only secret names and no token-like strings; redirect string and pkce present.
- expo prebuild manifest: familymemory scheme intent filter present; CAMERA, RECORD_AUDIO, storage and overlay permissions removed; allowBackup false. (The https entry is a <queries> declaration, not a link-claiming filter.)
- Database suite not re-run this phase (no SQL changed).

**Problems found while building (fixed)**: signed-out landing on Sign in instead of Welcome; Linking.createURL unsuitable for a fixed allow-listed redirect; recovery lock depended on a screen; Android backup enabled. Also my own test-writing errors (async handler deadlock in a double-press test; jest.fn generics; React-compiler lint on setState in effect).

**NOT verified**: everything that needs a Supabase project, email delivery, or a device (see docs/16). **Unfinished by design**: consent recording, Terms/Privacy text, MFA, social login, account deletion/export, App Links.
**Setup still required**: Supabase dev project and dashboard checklist (docs/16), SMTP provider (needs approval), real Android package ID.
**Next**: apply Phases 2-3 to a real Supabase dev project and verify there (recommended), or Phase 4 (agent creation Edge Functions).

## 2026-12-12 — Phase 3 pushed to GitHub

Pushed ff09644 (40 files) on the owner's instruction (same one-off header method; no token trace in .git). Owner should delete the token.

## 2026-12-12 — Phase 4: agent creation and management

**Created**

- supabase/migrations/0004_agent_lifecycle.sql; supabase/tests/database/06_agent_lifecycle.test.sql (91 assertions); scripts/db-concurrency-test.sh (run by scripts/db-test.sh).
- supabase/functions/{deno.json, _shared/agentApi.ts, _shared/runtime.ts, agents-create|agents-update|agents-delete/index.ts}.
- src/features/agents/{types,errors,languages,supabaseAgentsApi,AgentsProvider,LanguageChoice}; src/components/ChoiceRow; screens agent/new, agent/[agentId]/view and edit (real), DrawerContent (real list + menu), (drawer)/index (selected companion); root layout wiring.
- Tests: tests/functions/agentApi, tests/agents/{supabaseAgentsApi,AgentsProvider,screens}, tests/helpers/fakeAgents, navigation additions; updated 01_schema_and_grants for the new function surface; removed obsolete Phase 1 placeholder tests.
- Docs: docs/17_PHASE4_AGENT_LIFECYCLE.md; note appended to docs/10_API_CONTRACTS.md. Tooling: Deno installed in the sandbox only (not a repo dependency) to type-check the functions.
- No new npm dependencies.

**Verified (actual results)**

- npm run check: exit 0, 19 suites, 354 tests.
- scripts/db-test.sh: 6 suites, 532 assertions pass; migrations re-apply; concurrency test PASS (plus-plan 24 parallel: 3 OK/21 U0001; free 24 parallel: 1 OK/23 U0001).
- Removing the profile row lock: free user ended with 2 agents (limit 1), concurrency test FAILED as it should; restored.
- deno check and deno lint clean (5 files); handler smoke run under Deno: 201/401/400.
- Mutation checks, all caught: DB (paused not counted, client execute grant, finalize skips erased-files check, update ignores ownership, deletion leaves files/jobs, audit stores name) = 6/6; handler (body smuggling, DB error text leaks, body read before auth) = 3/3; app (delete without typed name, no per-user reset, deleting agent selectable, prototype-key lookup) = 4/4. Two of these first showed as MISSED, exposing weak tests; strengthened and re-run.
- Android export builds (5.35 MB), no server secret names, secrets scan clean.

**Bugs found by tests (fixed):** text[] || literal in agent_update; prototype-key lookups (client and handler); two weak tests (above).
**NOT verified:** deployed Edge Functions, real SDK/PostgREST behaviour, real device; file-erasure worker (Phase 12) does not exist so deleted companions stay in "Being deleted"; create is not idempotent.
**Decisions needed:** free tier and real plan limits (seeded free=1, family_plus=3 as placeholders), deletion grace period, guardian step for child audiences.
**Next:** Phase 5 (upload init, private storage, signed URLs, quotas), ideally after applying Phases 2 to 4 to a real Supabase dev project.
