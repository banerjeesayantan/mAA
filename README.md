# Family Memory Companion — Production Project Pack

This repository is the source of truth for product requirements, architecture, security, monetization, and implementation rules.

## Product invariant

One authenticated user account can own multiple independent AI agents. Each agent has separate identity, settings, files, training jobs, knowledge, memories, conversations, voice configuration, permissions, and activity. Agents never share memory by default.

The user account owns subscription and billing data. Subscription entitlements may control the number of agents and usage limits, but billing records never become agent memory and agent data never becomes shared account memory.

## Read order

1. `docs/00_PRODUCT_CHARTER.md`
2. `docs/01_PRD.md`
3. `docs/02_UX_FLOWS.md`
4. `docs/03_DESIGN_SYSTEM.md`
5. `docs/04_HLD.md`
6. `docs/05_DATABASE_AND_RLS.md`
7. `docs/06_AI_AND_MEMORY.md`
8. `docs/07_TRAINING_PIPELINE.md`
9. `docs/08_BILLING_AND_MONETIZATION.md`
10. `docs/09_SECURITY_PRIVACY_CHILD_SAFETY.md`
11. `docs/10_API_CONTRACTS.md`
12. `docs/11_TESTING_AND_RELEASE.md`
13. `docs/12_OPERATIONS_AND_COST_CONTROLS.md`
14. `MASTER_RULES.md`

## Technology baseline

- Expo + React Native + TypeScript
- Supabase Auth, PostgreSQL, RLS, Storage, Realtime, Edge Functions
- Supabase Queues/pgmq where available and operationally appropriate
- pgvector for agent-scoped retrieval
- RevenueCat for Google Play subscription integration
- Rive or Lottie for 2D avatar animation
- Sentry for application error monitoring

Do not assume free-tier service limits are production guarantees. Before launch, verify current pricing, regional availability, data-processing terms, retention, backup, support, and platform policies.

## Configuration

All plan limits, prices, model names, provider endpoints, feature flags, quotas and retention periods must be configuration-driven. Do not hardcode commercial values into UI or business logic.

## Required environment variables

See `.env.example`. Never commit real secrets, service-role keys, payment secrets, or provider API keys.
