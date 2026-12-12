# 04 — High-Level Design

## Stack

- Expo + React Native + TypeScript.
- Supabase Auth, PostgreSQL, RLS, Storage, Realtime, Edge Functions.
- pgvector for vector retrieval.
- Supabase Queues/pgmq for durable background jobs, subject to current product maturity and operational review.
- RevenueCat for mobile subscription entitlement orchestration.
- Google Play Billing for Play-distributed Android digital subscriptions unless a documented regional/program exception applies.
- Rive or Lottie for avatar.
- Sentry for errors.

## Architecture

Mobile client -> Supabase Auth -> Edge Functions -> Postgres/RLS and private Storage.
Training: upload -> server validation -> job record/queue -> worker -> extraction -> review -> embeddings -> publish knowledge version.
Chat: authenticated request -> resolve owner and agent -> load agent config -> retrieve agent-only memories -> safety checks -> model provider -> response -> conversation persistence.

## Trust boundaries

- Client is untrusted.
- Edge Functions are trusted only after authentication and authorization.
- Supabase service-role key is server-only and must never be embedded in the app.
- AI model output is untrusted; it cannot authorize its own tools.
- Uploaded files and extracted content are untrusted input.
- Billing client SDK is not authoritative for entitlements; backend verifies provider webhooks/state.

## Deployment environments

Separate Supabase projects and app identifiers for development, staging and production. Never use production user data in development. Use synthetic data for tests.

## Future scale path

If processing exceeds Edge Function runtime or resource limits, move heavy media extraction to a separately deployed worker service. Keep queue contracts and storage references stable so this does not require redesigning the app.
