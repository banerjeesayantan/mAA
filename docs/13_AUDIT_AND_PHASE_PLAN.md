# 13 — Repository Audit and Phased Plan

Audit date: 2026-12-12. Status: **plan only, awaiting human approval. No application code exists yet.**

## 1. Repository state

Documentation-only pack (20 files): MASTER_RULES, README, .env.example, docs 00–12, two prompts, one SQL migration, storage policy notes.
Not present: package.json, Expo app, Edge Functions, tests, CI, git history, lint/TS config, Supabase config, storage policy migration, seed/test data.
Verified: nothing has been executed. No tests, builds or migrations have been run.

## 2. Findings

### A. Conflicts between documents and the SQL migration (MASTER_RULES §1: stop and report)

| #   | Finding                                                                                                                                                                                                                                          | Doc reference | Proposed resolution                                                                                                                                                                       |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A1  | Tables required by doc 05 are missing: `agent_personas`, `agent_voice_profiles`, `agent_permissions`, `agent_memory_sources`, `agent_training_results`, `guardian_settings`. Persona/voice/safety are jsonb columns in `agent_settings` instead. | 05 vs 0001    | Decide: add the tables, or amend doc 05 to say jsonb is intentional. Recommend real tables for `agent_permissions`, `guardian_settings`, `agent_memory_sources`; jsonb for persona/voice. |
| A2  | `embedding vector(1536)` is hardcoded, but model names must be configuration-driven.                                                                                                                                                             | README, 06    | Embedding model/dimension is a documented, versioned decision; store `embedding_model` per row.                                                                                           |
| A3  | Memories are not linked to a knowledge version, so "publish atomically" (06) cannot be implemented.                                                                                                                                              | 06, 07        | Add `knowledge_version_id` / publication join.                                                                                                                                            |
| A4  | Doc 07 says each job holds `owner_user_id`; the table has only `agent_id`.                                                                                                                                                                       | 07            | Add column or amend doc (worker can derive via agents; doc wants revalidation).                                                                                                           |
| A5  | Memory fields in doc 06 (source IDs, verification status, retention/deletion state) are only partly present (single `source_asset_id`).                                                                                                          | 06            | Covered by `agent_memory_sources` + `deleted_at`.                                                                                                                                         |
| A6  | Docs list 3 job-state sets that differ slightly (`uploaded` exists on media, not jobs).                                                                                                                                                          | 07            | Clarify which table owns which state.                                                                                                                                                     |

### B. Security and integrity gaps in 0001_core_schema.sql

| #   | Finding                                                                                                                                                                                                                                                                                                                                                  | Severity          |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- |
| B1  | **No cross-agent referential integrity.** `agent_messages.agent_id` is not tied to its conversation's `agent_id`; same for `training_jobs.media_asset_id`, `memories.source_asset_id`, `embeddings.memory_id`. Today only the server writes these, but a single server bug could silently join A1's data to A2. Fix with composite FKs `(id, agent_id)`. | High              |
| B2  | `agent_settings` allows client INSERT/UPDATE of every column, including `safety_config`. A child using the device could weaken their own safety settings. Safety/guardian config must be server- or guardian-controlled.                                                                                                                                 | High              |
| B3  | Default Supabase grants give `anon`/`authenticated` full table privileges; only RLS blocks them. Should `REVOKE` explicitly and grant minimum columns (defense in depth).                                                                                                                                                                                | Medium            |
| B4  | RLS enabled with zero policies on `subscriptions`, `usage_counters`, `consent_records`, `audit_events`. Deny-by-default is safe, but the app has no read path until `entitlements` and consent functions exist. Intentional; must be documented and tested.                                                                                              | Info              |
| B5  | `owns_agent` ignores agent `status` (`deletion_pending` agents stay readable).                                                                                                                                                                                                                                                                           | Medium            |
| B6  | `owns_agent` is a SECURITY DEFINER function in `public`, so it is callable as an RPC. It returns the same `false` for foreign and nonexistent IDs (no existence leak), but should move to a non-exposed schema.                                                                                                                                          | Low               |
| B7  | No vector index (HNSW/IVFFlat) and no `(agent_id)`-prefiltered retrieval function; retrieval must be a server-side function that always takes `agent_id` from verified ownership.                                                                                                                                                                        | Medium            |
| B8  | No `updated_at` triggers; policies are not idempotent (`create policy` without drop); no deletion-workflow tables (`deletion_pending` / retention).                                                                                                                                                                                                      | Medium            |
| B9  | No storage policy migration yet. `STORAGE_POLICIES.md` itself says to verify path parsing against current Supabase docs.                                                                                                                                                                                                                                 | High (until done) |
| B10 | No profile-creation trigger on signup.                                                                                                                                                                                                                                                                                                                   | Low               |

### C. Configuration and process issues

| #   | Finding                                                                                                                                                                                                                                                                            |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1  | `.env.example` mixes public client vars and server-only secrets (incl. `SUPABASE_SERVICE_ROLE_KEY`) in one file, which invites copying a secret into the app's `.env`. Recommend splitting: root `.env.example` (client only) and `supabase/functions/.env.example` (server only). |
| C2  | `SENTRY_DSN` lacks the `EXPO_PUBLIC_` prefix, so the app cannot read it as written. Sentry also receives data about users, so it counts as a vendor needing approval (MASTER_RULES §9) and PII scrubbing.                                                                          |
| C3  | Prior chat discussed Clerk, Better Auth and Convex. The pack standardises on **Supabase Auth**. I treat the pack as the source of truth unless you say otherwise.                                                                                                                  |
| C4  | Doc 04 makes pgmq/Supabase Queues "subject to maturity". An early spike is needed before the pipeline phase (fallback: jobs table + `FOR UPDATE SKIP LOCKED` + pg_cron).                                                                                                           |
| C5  | RevenueCat and Sentry receive user-linked data. Both need explicit approval and a data-processing review before integration. Use opaque UUIDs as RevenueCat app user IDs.                                                                                                          |
| C6  | Pricing in doc 08 (₹499 / ₹4,999) and allowances (3 agents, 5 GB, 300 turns, 60 min) are unvalidated hypotheses. They will live only in config tables, never in UI code.                                                                                                           |

## 3. Missing infrastructure and credentials (all require your action; I will not create or accept anything)

1. Supabase **development** project (separate staging/prod later); free-tier limits are not production guarantees.
2. Expo account and EAS project (for Android development builds).
3. Android package ID and app name (permanent once published; **I need your value**).
4. Google Play Console developer account (for billing phase).
5. RevenueCat project (billing phase, after approval).
6. Sentry project (after approval).
7. AI provider account and a confirmed no-training / DPA position (before any real family data; synthetic data only until then).

## 4. Sandbox limits (what I can and cannot verify)

Node 22 and npm are available, so I can run lint, typecheck, Jest and `expo export`. There is no Android SDK or emulator, so I **cannot** produce or run an Android binary or test on a device; the EAS build must be run by you. Docker/Supabase local is unconfirmed; RLS tests need a real Postgres, which I will try to provision in Phase 2 and will report honestly if I cannot.

## 5. Phased plan (one phase at a time; stop after each)

| Phase | Scope                                                                                                                                                       |
| ----- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1     | Expo + TS foundation, env validation, Supabase client config, navigation skeleton, design tokens, lint/typecheck/test scripts, EAS/Android dev-build config |
| 2     | Schema hardening migration (fix A and B above), storage bucket + policies, **two-user/two-agent RLS test suite** against real Postgres                      |
| 3     | Auth (sign up/in/out, recovery, session storage), profile trigger                                                                                           |
| 4     | Agent CRUD Edge Functions (create/list/get/update/delete workflow), plan-limit enforcement from config                                                      |
| 5     | Upload-init, private storage, signed URLs, quota checks                                                                                                     |
| 6     | Job queue and workers (after pgmq spike), retries, idempotency, Realtime status                                                                             |
| 7     | Memory extraction, review/correction, embeddings, agent-scoped retrieval, knowledge versions                                                                |
| 8     | Chat Edge Function, provider adapter, safety checks, AI isolation tests                                                                                     |
| 9     | Avatar (Rive/Lottie) and user-initiated voice                                                                                                               |
| 10    | Guardian and child-safety controls (legal review gate before child-directed release)                                                                        |
| 11    | RevenueCat + verified webhooks, entitlements, usage counters                                                                                                |
| 12    | Export/deletion, observability, cost controls, release gates                                                                                                |

## 6. Phase 1 plan

**User outcome:** a developer can clone, install, run lint/typecheck/tests, and start an Android development build that shows a navigable skeleton with correct design tokens and fails loudly on bad configuration.

**In scope**

- Expo (current stable SDK, version checked at install time) + React Native + strict TypeScript.
- Expo Router for navigation (built on React Navigation): groups for auth (stub), main companion screen, agent view/edit stubs, account stub, drawer.
- Env validation with zod: required public vars checked at startup; a config-error screen on failure; a test asserting no server-only variable name (service role, AI key, webhook secret) can appear in client config.
- Supabase client module using only the URL and anon key. Session persistence: Supabase sessions exceed SecureStore's value-size limit, so use the encrypted-storage pattern (random key in SecureStore, encrypted data in AsyncStorage). Wired but unused until Phase 3.
- Design tokens (color, type, spacing, radius, elevation, motion, icon sizes) in one module; no raw hex outside it (enforced by a lint rule or test).
- Scripts: `lint`, `typecheck`, `test`, `format:check`, `check` (all of them), `export:android` (bundle verification).
- `app.config.ts`, `eas.json` (development / preview / production profiles). **No cloud resource is created.**
- Placeholder screens clearly labelled "Not implemented yet". No fake data, no mock auth.
- Split `.env.example` files (C1). `.gitignore` excluding `.env*` secrets.

**Out of scope:** auth, database changes, Edge Functions, RevenueCat, Sentry, Rive, voice, any real data.

**Proposed dependencies (need your approval, MASTER_RULES §2)**

- Runtime: expo, expo-router, react-native, react, @supabase/supabase-js, expo-secure-store, @react-native-async-storage/async-storage, react-native-reanimated, react-native-gesture-handler, @react-navigation/drawer, react-native-safe-area-context, react-native-screens, expo-constants, expo-linking, zod, and an AES library for the storage encryption pattern.
- Dev: typescript, eslint (+ expo config), prettier, jest-expo, @testing-library/react-native.
- Deferred, pending approval: Sentry, RevenueCat, Rive/Lottie.

**Acceptance tests:** env validation (valid/missing/malformed/leaked-secret cases), token coverage, navigation smoke render, no-hardcoded-hex check, `typecheck` and `lint` clean, `expo export --platform android` succeeds. Android install on a device/emulator is **manual and unverified by me**.

**Security checks:** no secret in client bundle (grep of exported bundle), `.env` ignored, `npm audit` result reported as-is.

## 7. Decisions needed before Phase 1

1. Confirm **Supabase Auth** (pack) instead of Clerk/Better Auth/Convex.
2. Approve **Expo Router** and the dependency list above.
3. Give the **Android package ID and app name** (or approve a clearly temporary placeholder, e.g. `com.example.familymemory`, to be changed before any store upload).
4. Confirm that resolutions A1–A6 and B1–B10 will be handled in Phase 2 (or tell me which to change).
