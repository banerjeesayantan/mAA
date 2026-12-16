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

## Phase 2 decisions (architecture decision record)

Implemented by `supabase/migrations/0002_hardening_and_isolation.sql` and `0003_private_storage_bucket.sql`. Details and test evidence: `docs/15_PHASE2_DATABASE_SECURITY.md`.

1. **Persona and voice are columns of `agent_settings`, not separate tables.** `agent_personas` and `agent_voice_profiles` listed above are intentionally not created: they are 1:1 with the agent, always loaded together, and jsonb with size and content constraints is sufficient. Revisit if versioned persona history is required.
2. **Created as real tables:** `agent_permissions` (absence of a row means not granted), `guardian_settings`, `agent_memory_sources`, `agent_training_results`, `agent_knowledge_version_memories`.
3. **Client write surface is four columns:** `profiles.display_name` and `agent_settings.language_code`, `persona_config`, `voice_config`. All other writes go through Edge Functions with the service role. `safety_config`, guardian settings, permissions and ownership are never client-writable.
4. **Composite foreign keys** `(child_id, agent_id) -> parent(id, agent_id)` make cross-agent links impossible at the database level.
5. **Authorization helper lives in schema `private`** (not exposed through the API). Agents in `deletion_pending` are unreachable by clients; the agent row itself stays visible so the app can show progress.
6. **Voice cloning is blocked by a CHECK constraint** until consent/authority and legal review exist (docs/09).
7. **Embedding model and dimension are data** (`embedding_model`, `embedding_dims`). The HNSW index is deliberately deferred to Phase 7, once the model is chosen, because pgvector cannot index an unconstrained column.
8. **Published knowledge versions are immutable snapshots:** one published version per agent, only approved memories can enter a version, and a non-building version cannot be changed. Deleting a memory still removes it from every snapshot (privacy deletion wins over immutability).
9. **Storage:** clients have no direct access to `agent-private`; see `supabase/STORAGE_POLICIES.md`.
