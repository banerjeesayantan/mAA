# 05 — Database Model and RLS Policy

## Data ownership model

`auth.users` is the identity root. `profiles` is one-to-one with the authenticated user. `agents.owner_user_id` identifies the owner. Every agent-owned table has `agent_id`. Billing tables are user/account scoped, never agent-memory scoped.

## Required tables

- profiles
- agents
- agent_settings
- agent_personas
- agent_voice_profiles
- agent_permissions
- agent_conversations
- agent_messages
- agent_media_assets
- agent_training_jobs
- agent_training_results
- agent_memories
- agent_memory_sources
- agent_memory_embeddings
- agent_knowledge_versions
- subscriptions
- subscription_events
- usage_counters
- consent_records
- guardian_settings
- audit_events

## SQL migration baseline

The companion migration file `../supabase/migrations/0001_core_schema.sql` creates the initial schema and RLS policies. It is a starting migration, not a substitute for a security review. Review indexes, constraints, RPC permissions, storage policies and Supabase Security Advisor findings before production.

## RLS requirements

- Enable RLS on every exposed table.
- Use authenticated user identity from `auth.uid()`.
- Never trust owner IDs supplied by the client.
- Agent-owned rows must be accessible only if the agent belongs to the authenticated user.
- Use `WITH CHECK` for inserts and updates.
- Restrict deletes to the owner and apply deletion workflow where required.
- Do not expose service-role credentials to clients.
- Do not expose queue internals directly to mobile clients.
- Restrict function execution grants.
- Storage object paths must include an immutable owner/agent namespace and policies must verify database ownership.
- Realtime subscriptions must not leak cross-user or cross-agent events. Prefer authorized Broadcast/private channels for sensitive events; verify current Supabase Realtime semantics.

## Important

The supplied SQL intentionally avoids creating a broad public policy. Before launch, run adversarial tests using two users and at least two agents per user.
