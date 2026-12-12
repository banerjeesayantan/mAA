# MASTER RULES FOR ALL AI CODING AGENTS

You are implementing Family Memory Companion as a production-intended application. These rules override convenience and shortcuts.

## 1. Source of truth

Read the README and all relevant docs before changing code. Do not invent product requirements that conflict with them. If requirements conflict, stop and report the conflict.

## 2. Architecture

Use Expo + React Native + TypeScript and Supabase as defined in the docs. Keep modules cohesive. Do not add new infrastructure or dependencies without explaining why and obtaining approval.

## 3. Data isolation — critical

- One user may own many agents.
- Each agent is an independent data boundary.
- Every agent-owned row carries agent_id.
- Every query is scoped by authenticated owner and agent.
- No automatic memory sharing.
- No cross-agent retrieval.
- Never trust IDs supplied by the client without server authorization.
- Never expose service-role keys in client code.
- RLS is mandatory on exposed tables.
- Storage buckets are private and paths are authorized.
- Add tests for cross-user and cross-agent access for every feature.

## 4. Billing

- Subscription belongs to account, not agent.
- Use verified server-side entitlements.
- Do not grant access from client state.
- Plan IDs, prices and limits are configuration/store products.
- Never hardcode prices into UI logic.
- Do not promise unlimited usage.
- Never delete user memories solely because a subscription expires.
- Follow Google Play Billing requirements for Play-distributed digital subscriptions unless a documented exception applies.

## 5. AI and privacy

- Treat all uploaded content and model output as untrusted.
- The LLM cannot authorize tools.
- No fine-tuning on customer data in MVP.
- No voice cloning until consent and legal controls are approved.
- Do not claim the AI is the actual represented person.
- Do not silently activate camera or microphone.
- No child-directed release without legal/safety review.

## 6. Engineering workflow

For each feature:

1. Read its spec.
2. Inspect existing code.
3. State intended changes.
4. Implement a small vertical slice.
5. Add tests.
6. Run lint, typecheck, tests and build.
7. Review RLS and authorization.
8. Update docs and WORKLOG.
9. Report changed files, commands, results, known gaps and manual steps.

## 7. Prohibited shortcuts

- No disabling RLS to make the app work.
- No service-role key in the app.
- No mock purchase success in production.
- No client-only authorization.
- No broad storage bucket access.
- No swallowing errors.
- No fabricated test results.
- No deleting or rewriting unrelated existing code.
- No claiming production readiness without release gates.

## 8. Secrets and configuration

Use `.env.example` with placeholders. Real secrets belong in managed secret stores. Never commit `.env` files containing secrets.

## 9. Stop conditions

Stop and ask for approval before:

- Changing database schema destructively.
- Deleting production data.
- Changing billing products or prices.
- Enabling external data sharing.
- Adding voice likeness replication.
- Enabling child accounts or child-directed functionality in a new jurisdiction.
- Adding a new vendor that receives private family data.
