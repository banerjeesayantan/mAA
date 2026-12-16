# 15 — Phase 2: Database Security and Isolation

Status: implemented and tested **locally on plain PostgreSQL with a Supabase emulation shim**. Not yet applied to a real Supabase project.

## What was built

| Item                                                   | File                                                   |
| ------------------------------------------------------ | ------------------------------------------------------ |
| Hardening migration                                    | `supabase/migrations/0002_hardening_and_isolation.sql` |
| Private bucket and tripwire policy                     | `supabase/migrations/0003_private_storage_bucket.sql`  |
| Supabase emulation (scratch DBs only)                  | `supabase/tests/support/00_supabase_shim.sql`          |
| Test helpers and fixtures                              | `supabase/tests/support/01_test_helpers.sql`           |
| 5 pgTAP suites, 427 assertions                         | `supabase/tests/database/*.test.sql`                   |
| Runner (refuses non-local hosts, drops its scratch DB) | `scripts/db-test.sh` (`npm run db:test`)               |

## Security model in one paragraph

The client holds only the `authenticated` role. It can read its own rows (12 tables) and change four columns. Everything else is written by Edge Functions with the service role. Each agent-owned row carries `agent_id` and references parents through composite keys, so cross-agent links cannot exist. Ownership columns are immutable. Authorization helpers live in a private schema. API roles get no default privileges on future tables.

## Audit findings: status

| ID  | Finding                                  | Status                                                                                                                         |
| --- | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| A1  | Missing tables                           | **Resolved**: 5 tables added; persona/voice kept as jsonb (ADR in doc 05)                                                      |
| A2  | Hard-coded 1536 dimension                | **Resolved**: model and dimension stored per row                                                                               |
| A3  | No memory-to-version link                | **Resolved**: snapshot table plus guard trigger plus one-published-version index                                               |
| A4  | Job `owner_user_id`                      | **Resolved**, enforced by composite FK                                                                                         |
| A5  | Memory sources/deletion state            | **Resolved**: `agent_memory_sources`, `deleted_at`                                                                             |
| A6  | Job states                               | **Resolved**: `uploaded` added                                                                                                 |
| B1  | Cross-agent integrity                    | **Resolved**: composite FKs                                                                                                    |
| B2  | Client-writable safety config            | **Resolved**: column-level grants                                                                                              |
| B3  | Default grants                           | **Resolved**, including default privileges for future tables                                                                   |
| B4  | No client read path for billing/consent  | **Intentional** (tested); read paths arrive via server endpoints                                                               |
| B5  | `deletion_pending` still readable        | **Resolved**                                                                                                                   |
| B6  | Helper exposed as RPC                    | **Resolved**: moved to `private`                                                                                               |
| B7  | Vector index and retrieval               | **Partly**: index deferred to Phase 7 (needs the model decision); retrieval function is Phase 7                                |
| B8  | Triggers, idempotency, deletion workflow | **Partly**: `updated_at`, immutability and idempotent migrations done; deletion-request workflow/retention tables are Phase 12 |
| B9  | Storage policies                         | **Resolved** (server-only model) with caveat below                                                                             |
| B10 | Profile on signup                        | **Resolved** by trigger                                                                                                        |

## Test evidence (run on this build)

- `scripts/db-test.sh`: migrations applied, then 0002 and 0003 re-applied (idempotency), then 5 suites: **427 assertions, all passing**.
- **Mutation check:** 10 deliberate weakenings (re-granting INSERT/UPDATE to clients, opening a policy with `using (true)`, dropping the `deletion_pending` check, weakening a composite FK, disabling the path trigger, dropping the storage tripwire, granting anon read, and others) were each caught by at least one suite.
- Coverage: structure and grants (63), read isolation between two users (109), write isolation (122), server-side integrity and cascade deletion (101), storage (32).

## Not verified (be honest before launch)

1. **A real Supabase project.** Tests ran on PostgreSQL 16.16 with pgvector 0.6.0 and pgTAP 1.3 plus a shim, not Supabase's managed Postgres, PostgREST, GoTrue or Storage API. Real default grants, extension placement and `storage` ownership can differ. Apply to a development project and run the suite with `supabase test db`.
2. Signed upload/download URL behaviour and the Storage API's handling of the restrictive policy.
3. JWT handling and `auth.uid()` under PostgREST (the shim reads the same claim settings, but that is an emulation).
4. Realtime: no table is published to Realtime yet; channel authorization must be designed and tested in Phase 6.
5. Performance of policies at scale (no load testing).
6. `SET ROLE` escalation cannot be tested from a superuser session; the suite checks role membership and attributes instead. Never expose an RPC that executes arbitrary SQL.

## Open questions for you / legal review

- **Consent records are deleted with their agent** (cascade). Legal retention rules may require keeping proof of consent; decide before launch.
- Audit events keep their rows but lose the agent link on agent deletion. Confirm that matches your retention policy.
- Minimum PostgreSQL version is 15 (column-list `ON DELETE SET NULL`). Supabase projects meet this; confirm your project's version.
