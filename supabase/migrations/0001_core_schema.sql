-- Family Memory Companion — initial schema baseline
-- Review with a database/security engineer before production.
create extension if not exists pgcrypto;
create extension if not exists vector;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.agents (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  status text not null default 'active' check (status in ('active','paused','deletion_pending')),
  avatar_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists agents_owner_idx on public.agents(owner_user_id);

create table if not exists public.agent_settings (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null unique references public.agents(id) on delete cascade,
  language_code text not null default 'en',
  persona_config jsonb not null default '{}'::jsonb,
  voice_config jsonb not null default '{}'::jsonb,
  safety_config jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.agent_conversations (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.agents(id) on delete cascade,
  title text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists conversations_agent_idx on public.agent_conversations(agent_id, created_at desc);

create table if not exists public.agent_messages (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.agents(id) on delete cascade,
  conversation_id uuid not null references public.agent_conversations(id) on delete cascade,
  role text not null check (role in ('user','assistant','system')),
  content text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists messages_agent_conversation_idx on public.agent_messages(agent_id, conversation_id, created_at);

create table if not exists public.agent_media_assets (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.agents(id) on delete cascade,
  storage_path text not null unique,
  original_filename text,
  mime_type text not null,
  byte_size bigint not null check (byte_size >= 0),
  checksum text,
  status text not null default 'uploaded' check (status in ('uploaded','queued','processing','needs_review','ready','failed','deletion_pending','deleted')),
  created_at timestamptz not null default now()
);
create index if not exists media_agent_idx on public.agent_media_assets(agent_id, created_at desc);

create table if not exists public.agent_training_jobs (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.agents(id) on delete cascade,
  media_asset_id uuid references public.agent_media_assets(id) on delete set null,
  job_type text not null,
  status text not null default 'queued' check (status in ('queued','processing','needs_review','ready','failed','canceled','deletion_pending','deleted')),
  attempts integer not null default 0,
  idempotency_key text not null unique,
  error_code text,
  error_message_safe text,
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists training_agent_status_idx on public.agent_training_jobs(agent_id, status, created_at);

create table if not exists public.agent_memories (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.agents(id) on delete cascade,
  memory_type text not null,
  content text not null,
  source_asset_id uuid references public.agent_media_assets(id) on delete set null,
  confidence numeric(4,3) check (confidence >= 0 and confidence <= 1),
  approval_status text not null default 'needs_review' check (approval_status in ('needs_review','approved','rejected','deleted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists memories_agent_approval_idx on public.agent_memories(agent_id, approval_status);

create table if not exists public.agent_memory_embeddings (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.agents(id) on delete cascade,
  memory_id uuid not null unique references public.agent_memories(id) on delete cascade,
  embedding vector(1536),
  created_at timestamptz not null default now()
);
create index if not exists memory_embeddings_agent_idx on public.agent_memory_embeddings(agent_id);

create table if not exists public.agent_knowledge_versions (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.agents(id) on delete cascade,
  version_number bigint not null,
  status text not null check (status in ('building','published','retired')),
  published_at timestamptz,
  created_at timestamptz not null default now(),
  unique(agent_id, version_number)
);

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  provider text not null,
  provider_customer_id text,
  provider_entitlement_id text,
  product_id text,
  billing_period text check (billing_period in ('monthly','annual')),
  status text not null default 'inactive',
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null default false,
  updated_at timestamptz not null default now(),
  unique(provider, provider_customer_id, provider_entitlement_id)
);
create index if not exists subscriptions_user_idx on public.subscriptions(user_id);

create table if not exists public.subscription_events (
  id uuid primary key default gen_random_uuid(),
  provider text not null,
  provider_event_id text not null unique,
  user_id uuid references auth.users(id) on delete set null,
  event_type text not null,
  payload_safe jsonb not null default '{}'::jsonb,
  received_at timestamptz not null default now(),
  processed_at timestamptz
);

create table if not exists public.usage_counters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  metric text not null,
  period_start date not null,
  quantity numeric not null default 0 check (quantity >= 0),
  updated_at timestamptz not null default now(),
  unique(user_id, metric, period_start)
);

create table if not exists public.consent_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  agent_id uuid references public.agents(id) on delete cascade,
  consent_type text not null,
  status text not null check (status in ('granted','withdrawn','pending')),
  policy_version text not null,
  recorded_at timestamptz not null default now()
);

create table if not exists public.audit_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  agent_id uuid references public.agents(id) on delete set null,
  event_type text not null,
  resource_type text,
  resource_id uuid,
  metadata_safe jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_user_created_idx on public.audit_events(user_id, created_at desc);

-- Helper function: verify current user owns the agent.
create or replace function public.owns_agent(target_agent_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.agents a
    where a.id = target_agent_id
      and a.owner_user_id = (select auth.uid())
  );
$$;
revoke all on function public.owns_agent(uuid) from public;
grant execute on function public.owns_agent(uuid) to authenticated;

-- RLS on all user-facing tables.
alter table public.profiles enable row level security;
alter table public.agents enable row level security;
alter table public.agent_settings enable row level security;
alter table public.agent_conversations enable row level security;
alter table public.agent_messages enable row level security;
alter table public.agent_media_assets enable row level security;
alter table public.agent_training_jobs enable row level security;
alter table public.agent_memories enable row level security;
alter table public.agent_memory_embeddings enable row level security;
alter table public.agent_knowledge_versions enable row level security;
alter table public.subscriptions enable row level security;
alter table public.subscription_events enable row level security;
alter table public.usage_counters enable row level security;
alter table public.consent_records enable row level security;
alter table public.audit_events enable row level security;

create policy "profile owner select" on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy "profile owner update" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "profile owner insert" on public.profiles for insert to authenticated with check (id = (select auth.uid()));


create policy "agent owner select" on public.agents
for select to authenticated
using (owner_user_id = (select auth.uid()));

-- Agent creation and lifecycle mutations should go through Edge Functions.
-- This prevents clients from assigning ownership or bypassing plan limits.
-- No direct client INSERT/UPDATE/DELETE policies are created for agents.

-- Agent settings can be read and edited by the owner.
create policy "agent settings owner select" on public.agent_settings
for select to authenticated using (public.owns_agent(agent_id));
create policy "agent settings owner insert" on public.agent_settings
for insert to authenticated with check (public.owns_agent(agent_id));
create policy "agent settings owner update" on public.agent_settings
for update to authenticated using (public.owns_agent(agent_id))
with check (public.owns_agent(agent_id));

-- Sensitive records are read-only from the mobile client.
-- Writes must go through authenticated Edge Functions that validate owner,
-- agent status, quotas, content approval and audit requirements.
create policy "conversations owner select" on public.agent_conversations
for select to authenticated using (public.owns_agent(agent_id));
create policy "messages owner select" on public.agent_messages
for select to authenticated using (public.owns_agent(agent_id));
create policy "media owner select" on public.agent_media_assets
for select to authenticated using (public.owns_agent(agent_id));
create policy "training jobs owner select" on public.agent_training_jobs
for select to authenticated using (public.owns_agent(agent_id));
create policy "memories owner select" on public.agent_memories
for select to authenticated using (public.owns_agent(agent_id));
create policy "knowledge versions owner select" on public.agent_knowledge_versions
for select to authenticated using (public.owns_agent(agent_id));

-- Embeddings are not exposed to the client. Retrieval runs server-side only.
-- No authenticated-client policies are created for agent_memory_embeddings.
-- Intentionally no client policies for subscription_events. Webhook/service role only.
-- Never grant client writes to subscriptions or usage counters. Server/webhook controls these.

-- NOTE: Add Storage policies separately after creating private buckets.
-- Example bucket: agent-private. Path convention: <user_uuid>/<agent_uuid>/<random_object_id>.
-- A storage policy must verify both path owner and ownership of the referenced agent.
