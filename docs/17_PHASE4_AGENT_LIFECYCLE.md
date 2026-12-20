# 17 — Phase 4: Agent creation and management

Status: implemented and tested locally. **The Edge Functions have never been deployed or called from a real client**; see "Not verified".

## What was built

| Layer          | Item                                                                                                                                                                                                                                          |
| -------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Database       | `supabase/migrations/0004_agent_lifecycle.sql`: `plan_limits` config table, entitlement helper, `agent_create`, `agent_update`, `agent_request_deletion`, `agent_finalize_deletion` (service-role only)                                       |
| Edge Functions | `supabase/functions/agents-create`, `agents-update`, `agents-delete` (thin) over `_shared/agentApi.ts` (tested logic) and `_shared/runtime.ts` (Deno wiring)                                                                                  |
| App            | agents API client, `AgentsProvider` (list, selection, per-user isolation), screens: New companion, Details (pause/resume), Edit (rename, language, delete), drawer list with a per-companion menu, main screen showing the selected companion |
| Tests          | `06_agent_lifecycle` pgTAP suite, concurrency script, Edge handler tests, API client, provider, screen and real-router tests                                                                                                                  |

## Design decisions

1. **Rules live in the database, atomically.** The limit check runs under a row lock on the user's profile. Without it, 24 simultaneous requests gave a free user 2 agents (limit 1); with it, exactly 1 (measured, see below).
2. **Edge Functions are thin.** They verify the JWT with the auth server, validate the body with strict schemas, call one database function with the _verified_ user id, and translate stable SQLSTATEs (U0001 to U0006) into API codes. Raw database or server messages never reach the client or the logs.
3. **Reads go straight through RLS.** Listing and viewing agents uses the Phase 2 policies; there is no `agents-list/get` function (documented deviation from docs/10: it would add no protection).
4. **Pause is part of `agents-update`** (docs/10 had no separate pause endpoint).
5. **Paused agents count toward the limit** (they still hold memory and files); agents in `deletion_pending` do not. Otherwise pausing would bypass the limit.
6. **Deletion is a two-step workflow.** Step 1 (`agents-delete`) marks the agent `deletion_pending`, cancels in-flight jobs and marks files for erasure; the client can no longer see its data. Step 2 (`agent_finalize_deletion`, worker only) is refused until every file is confirmed erased, then cascades. **The worker that erases files does not exist yet (Phase 12).** Until then, deleted companions stay in "Being deleted" and their data is hidden but not yet erased.
7. **The UI makes deletion deliberate:** the consequences are spelled out and the user must type the companion's exact name.
8. **Audit rows record what happened, never names or content.**
9. **A new companion starts empty:** only its settings and strict guardian defaults exist; nothing is copied from other companions (tested).

## Assumptions that are product decisions, not facts

`plan_limits` is seeded with `free = 1` agent and `family_plus = 3` (from docs/08, which marks them unvalidated). Whether a free tier exists at all, and the real numbers, are yours to decide; change the rows, not code. Until billing exists (Phase 11) every user resolves to `free`.

## Evidence

- Database: 6 suites, **532 assertions pass**; migrations re-apply cleanly.
- Concurrency (real parallel connections, committed data): family_plus user, 24 simultaneous creates: **3 succeed, 21 rejected**. Free user: **1 succeeds, 23 rejected**.
- Mutation checks: 6 database, 3 Edge handler and 4 app weakenings, each caught (see WORKLOG). The concurrency test also fails when the row lock is removed (free user got 2 agents).
- Edge handler: 48+ tests, plus the same module run under real Deno 2.9.9 (`deno check`, `deno lint`, and a smoke run returning 201 / 401 / 400 as expected).
- App: 354 tests in total; real-router tests cover own companion display, deep links to own and foreign ids, and sign-out clearing companions.

## Bugs my own tests caught during this phase

1. In `agent_update`, `text[] || 'literal'` is parsed as array concatenation, so every rename would have failed.
2. A server response code of `constructor` would have looked up `Object.prototype.constructor` (client and handler); fixed with own-property checks and tested.
3. Two weak tests found by mutation: the Edge handler could read unauthenticated bodies unnoticed, and the provider's per-user reset was not tested inside the loading window where the previous user's agents would still show.

## Not verified

- Deploying or invoking the functions on Supabase (`supabase functions deploy`), the platform-provided `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` variables, and gateway JWT settings (`verify_jwt`); check against current Supabase docs.
- `supabase.functions.invoke` with `PATCH`, and how the real SDK surfaces non-2xx responses (tested against fakes built from the SDK's own error classes).
- The embedded select `agent_settings(language_code)` against real PostgREST.
- Create is not idempotent: if a response is lost the user may retry and create a second companion (the plan limit still holds). An idempotency key is future work.
- File erasure, the finalize worker, and any grace or undo period for deletion.
- Behaviour on a real device.

## Open decisions

Free tier and real limits; deletion grace period; whether paused companions should count; persona style and avatar choices (not in the UI yet); whether creation needs a guardian step for child audiences.
