-- Family Memory Companion — Phase 2: hardening and isolation
--
-- Forward migration on top of 0001. Resolves the findings in docs/13_AUDIT_AND_PHASE_PLAN.md
-- (A1–A6, B1–B3, B5–B8, B10). Written to be safe to re-run.
--
-- Security model
--   * The mobile client holds only the `authenticated` role. It may READ its own data and
--     UPDATE a few low-risk columns. Everything else is written by Edge Functions using the
--     service role after authorization, quota and audit checks.
--   * Every agent-owned row carries agent_id, and cross-table references are COMPOSITE
--     (child_id, agent_id) -> parent(id, agent_id), so a row can never point at another
--     agent's parent even if a server bug tries.
--   * Authorization helpers live in schema `private`, which PostgREST does not expose.

-- ---------------------------------------------------------------------------
-- 0. Schemas and extensions
-- ---------------------------------------------------------------------------
create schema if not exists extensions;
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- Keep extension objects out of `public` (they would otherwise be exposed through the API).
do $$
declare ext text;
begin
  foreach ext in array array['vector', 'pgcrypto'] loop
    if exists (
      select 1 from pg_extension e join pg_namespace n on n.oid = e.extnamespace
      where e.extname = ext and n.nspname <> 'extensions'
    ) then
      execute format('alter extension %I set schema extensions', ext);
    end if;
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- 1. Authorization helper (moved out of the exposed `public` schema)
-- ---------------------------------------------------------------------------
-- An agent in `deletion_pending` is no longer reachable by the client: its data is being
-- erased by a server-side workflow. Identical result for foreign and non-existent ids
-- (no existence oracle).
create or replace function private.owns_agent(target_agent_id uuid)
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
      and a.status <> 'deletion_pending'
  );
$$;
revoke all on function private.owns_agent(uuid) from public, anon;
grant execute on function private.owns_agent(uuid) to authenticated;

-- Drop every 0001 policy (they reference public.owns_agent) and the old helper.
drop policy if exists "profile owner select" on public.profiles;
drop policy if exists "profile owner update" on public.profiles;
drop policy if exists "profile owner insert" on public.profiles;
drop policy if exists "agent owner select" on public.agents;
drop policy if exists "agent settings owner select" on public.agent_settings;
drop policy if exists "agent settings owner insert" on public.agent_settings;
drop policy if exists "agent settings owner update" on public.agent_settings;
drop policy if exists "conversations owner select" on public.agent_conversations;
drop policy if exists "messages owner select" on public.agent_messages;
drop policy if exists "media owner select" on public.agent_media_assets;
drop policy if exists "training jobs owner select" on public.agent_training_jobs;
drop policy if exists "memories owner select" on public.agent_memories;
drop policy if exists "knowledge versions owner select" on public.agent_knowledge_versions;
drop function if exists public.owns_agent(uuid);

-- ---------------------------------------------------------------------------
-- 2. Existing tables: constraints and bounds
-- ---------------------------------------------------------------------------
-- Unique constraints that foreign keys depend on cannot be dropped and re-added, so add them
-- only when missing (keeps the migration re-runnable).
create or replace function pg_temp.ensure_unique(tbl regclass, cname text, cols text)
returns void language plpgsql as $$
begin
  if not exists (select 1 from pg_constraint where conrelid = tbl and conname = cname) then
    execute format('alter table %s add constraint %I unique (%s)', tbl, cname, cols);
  end if;
end $$;

alter table public.profiles drop constraint if exists profiles_display_name_len;
alter table public.profiles add constraint profiles_display_name_len
  check (display_name is null or char_length(display_name) <= 80);

-- agents
alter table public.agents add column if not exists deletion_requested_at timestamptz;
do $$ begin perform pg_temp.ensure_unique('public.agents', 'agents_id_owner_key', 'id, owner_user_id'); end $$;
alter table public.agents drop constraint if exists agents_deletion_consistency;
alter table public.agents add constraint agents_deletion_consistency
  check ((status = 'deletion_pending') = (deletion_requested_at is not null));
alter table public.agents drop constraint if exists agents_avatar_key_len;
alter table public.agents add constraint agents_avatar_key_len
  check (avatar_key is null or char_length(avatar_key) <= 64);

-- agent_settings: persona/voice stay jsonb columns (decision recorded in docs/05).
alter table public.agent_settings drop constraint if exists agent_settings_language_format;
alter table public.agent_settings add constraint agent_settings_language_format
  check (language_code ~ '^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$');
alter table public.agent_settings drop constraint if exists agent_settings_persona_size;
alter table public.agent_settings add constraint agent_settings_persona_size
  check (octet_length(persona_config::text) <= 16000);
alter table public.agent_settings drop constraint if exists agent_settings_voice_size;
alter table public.agent_settings add constraint agent_settings_voice_size
  check (octet_length(voice_config::text) <= 16000);
-- docs/09: voice cloning stays disabled until consent/authority and legal review exist.
alter table public.agent_settings drop constraint if exists agent_settings_no_voice_cloning;
alter table public.agent_settings add constraint agent_settings_no_voice_cloning
  check ((voice_config -> 'cloning_enabled') is null or (voice_config -> 'cloning_enabled') = 'false'::jsonb);

-- conversations / messages
do $$ begin perform pg_temp.ensure_unique('public.agent_conversations', 'conversations_id_agent_key', 'id, agent_id'); end $$;
alter table public.agent_conversations drop constraint if exists conversations_title_len;
alter table public.agent_conversations add constraint conversations_title_len
  check (title is null or char_length(title) <= 200);

do $$ begin perform pg_temp.ensure_unique('public.agent_messages', 'messages_id_agent_key', 'id, agent_id'); end $$;
alter table public.agent_messages drop constraint if exists agent_messages_conversation_id_fkey;
alter table public.agent_messages drop constraint if exists messages_conversation_agent_fk;
alter table public.agent_messages add constraint messages_conversation_agent_fk
  foreign key (conversation_id, agent_id)
  references public.agent_conversations (id, agent_id) on delete cascade;
alter table public.agent_messages drop constraint if exists messages_content_len;
alter table public.agent_messages add constraint messages_content_len
  check (char_length(content) between 1 and 32000);

-- media assets
do $$ begin perform pg_temp.ensure_unique('public.agent_media_assets', 'media_id_agent_key', 'id, agent_id'); end $$;
alter table public.agent_media_assets drop constraint if exists media_mime_allowed;
alter table public.agent_media_assets add constraint media_mime_allowed
  check (mime_type in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'text/plain'));
alter table public.agent_media_assets drop constraint if exists media_size_cap;
alter table public.agent_media_assets add constraint media_size_cap
  check (byte_size between 1 and 26214400);
alter table public.agent_media_assets drop constraint if exists media_checksum_format;
alter table public.agent_media_assets add constraint media_checksum_format
  check (checksum is null or checksum ~ '^[0-9a-f]{64}$');
alter table public.agent_media_assets drop constraint if exists media_filename_len;
alter table public.agent_media_assets add constraint media_filename_len
  check (original_filename is null or char_length(original_filename) <= 255);
-- <owner-uuid>/<agent-uuid>/<object-uuid>/<safe-filename>; no slashes or dot-only names.
alter table public.agent_media_assets drop constraint if exists media_path_format;
alter table public.agent_media_assets add constraint media_path_format
  check (storage_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[A-Za-z0-9][A-Za-z0-9._-]{0,127}$');
-- Same file twice for the same agent is a duplicate (docs/07: checksum de-duplication).
create unique index if not exists media_agent_checksum_uidx
  on public.agent_media_assets (agent_id, checksum)
  where checksum is not null and status not in ('deletion_pending', 'deleted');

-- training jobs: owner revalidation (docs/07), composite media link, 'uploaded' state.
alter table public.agent_training_jobs add column if not exists owner_user_id uuid;
update public.agent_training_jobs j set owner_user_id = a.owner_user_id
  from public.agents a where a.id = j.agent_id and j.owner_user_id is null;
alter table public.agent_training_jobs alter column owner_user_id set not null;
do $$ begin perform pg_temp.ensure_unique('public.agent_training_jobs', 'training_jobs_id_agent_key', 'id, agent_id'); end $$;
alter table public.agent_training_jobs drop constraint if exists training_jobs_owner_fk;
alter table public.agent_training_jobs add constraint training_jobs_owner_fk
  foreign key (agent_id, owner_user_id) references public.agents (id, owner_user_id) on delete cascade;
alter table public.agent_training_jobs drop constraint if exists agent_training_jobs_media_asset_id_fkey;
alter table public.agent_training_jobs drop constraint if exists training_jobs_media_agent_fk;
-- Column-list SET NULL (PostgreSQL 15+): deleting the asset must not null the NOT NULL agent_id.
alter table public.agent_training_jobs add constraint training_jobs_media_agent_fk
  foreign key (media_asset_id, agent_id)
  references public.agent_media_assets (id, agent_id) on delete set null (media_asset_id);
alter table public.agent_training_jobs drop constraint if exists agent_training_jobs_status_check;
alter table public.agent_training_jobs drop constraint if exists training_jobs_status_check;
alter table public.agent_training_jobs add constraint training_jobs_status_check
  check (status in ('uploaded','queued','processing','needs_review','ready','failed','canceled','deletion_pending','deleted'));
alter table public.agent_training_jobs drop constraint if exists training_jobs_attempts_nonneg;
alter table public.agent_training_jobs add constraint training_jobs_attempts_nonneg check (attempts >= 0);

-- memories: sources move to agent_memory_sources; add tombstone + type vocabulary (docs/06).
alter table public.agent_memories drop column if exists source_asset_id;
alter table public.agent_memories add column if not exists deleted_at timestamptz;
do $$ begin perform pg_temp.ensure_unique('public.agent_memories', 'memories_id_agent_key', 'id, agent_id'); end $$;
alter table public.agent_memories drop constraint if exists memories_deleted_consistency;
alter table public.agent_memories add constraint memories_deleted_consistency
  check ((approval_status = 'deleted') = (deleted_at is not null));
alter table public.agent_memories drop constraint if exists memories_type_allowed;
alter table public.agent_memories add constraint memories_type_allowed
  check (memory_type in ('identity_fact','relationship','preference','event','story','routine',
                         'important_date','location_reference','conversation_candidate','correction'));
alter table public.agent_memories drop constraint if exists memories_content_len;
alter table public.agent_memories add constraint memories_content_len
  check (char_length(content) between 1 and 8000);

-- embeddings: model/dimension are data, not schema (A2). HNSW index is created in Phase 7
-- once the embedding model (and therefore the dimension) is decided; pgvector cannot index
-- an unconstrained column.
alter table public.agent_memory_embeddings alter column embedding type extensions.vector;
alter table public.agent_memory_embeddings alter column embedding set not null;
alter table public.agent_memory_embeddings add column if not exists embedding_model text not null default 'unspecified';
alter table public.agent_memory_embeddings alter column embedding_model drop default;
alter table public.agent_memory_embeddings add column if not exists embedding_dims integer not null default 0;
alter table public.agent_memory_embeddings alter column embedding_dims drop default;
alter table public.agent_memory_embeddings drop constraint if exists embeddings_dims_match;
alter table public.agent_memory_embeddings add constraint embeddings_dims_match
  check (embedding_dims > 0 and embedding_dims = extensions.vector_dims(embedding));
alter table public.agent_memory_embeddings drop constraint if exists agent_memory_embeddings_memory_id_fkey;
alter table public.agent_memory_embeddings drop constraint if exists agent_memory_embeddings_memory_id_key;
alter table public.agent_memory_embeddings drop constraint if exists embeddings_memory_agent_fk;
alter table public.agent_memory_embeddings add constraint embeddings_memory_agent_fk
  foreign key (memory_id, agent_id) references public.agent_memories (id, agent_id) on delete cascade;
alter table public.agent_memory_embeddings drop constraint if exists embeddings_memory_model_key;
alter table public.agent_memory_embeddings add constraint embeddings_memory_model_key unique (memory_id, embedding_model);
create index if not exists memory_embeddings_agent_model_idx
  on public.agent_memory_embeddings (agent_id, embedding_model);

-- knowledge versions: one published version per agent; items are immutable snapshots (A3).
do $$ begin perform pg_temp.ensure_unique('public.agent_knowledge_versions', 'knowledge_versions_id_agent_key', 'id, agent_id'); end $$;
alter table public.agent_knowledge_versions drop constraint if exists knowledge_versions_number_positive;
alter table public.agent_knowledge_versions add constraint knowledge_versions_number_positive check (version_number > 0);
alter table public.agent_knowledge_versions drop constraint if exists knowledge_versions_published_consistency;
alter table public.agent_knowledge_versions add constraint knowledge_versions_published_consistency
  check ((status = 'building') = (published_at is null));
create unique index if not exists knowledge_versions_one_published_uidx
  on public.agent_knowledge_versions (agent_id) where status = 'published';

-- consent: the agent must belong to the same user.
alter table public.consent_records drop constraint if exists consent_agent_owner_fk;
alter table public.consent_records add constraint consent_agent_owner_fk
  foreign key (agent_id, user_id) references public.agents (id, owner_user_id) on delete cascade;

-- ---------------------------------------------------------------------------
-- 3. New tables
-- ---------------------------------------------------------------------------
create table if not exists public.agent_memory_sources (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.agents (id) on delete cascade,
  memory_id uuid not null,
  source_kind text not null check (source_kind in ('media_asset', 'conversation', 'user_entry')),
  source_asset_id uuid,
  source_message_id uuid,
  locator text check (locator is null or char_length(locator) <= 200),
  created_at timestamptz not null default now(),
  constraint memory_sources_memory_fk foreign key (memory_id, agent_id)
    references public.agent_memories (id, agent_id) on delete cascade,
  -- Deleting the source removes the link; the deletion workflow decides the memory's fate.
  constraint memory_sources_asset_fk foreign key (source_asset_id, agent_id)
    references public.agent_media_assets (id, agent_id) on delete cascade,
  constraint memory_sources_message_fk foreign key (source_message_id, agent_id)
    references public.agent_messages (id, agent_id) on delete cascade,
  constraint memory_sources_kind_matches check (
    (source_kind = 'media_asset' and source_asset_id is not null and source_message_id is null) or
    (source_kind = 'conversation' and source_message_id is not null and source_asset_id is null) or
    (source_kind = 'user_entry' and source_asset_id is null and source_message_id is null)
  )
);
create index if not exists memory_sources_agent_memory_idx on public.agent_memory_sources (agent_id, memory_id);

create table if not exists public.agent_training_results (
  id uuid primary key default gen_random_uuid(),
  agent_id uuid not null references public.agents (id) on delete cascade,
  job_id uuid not null,
  result_kind text not null check (result_kind in ('text_extraction','ocr','transcript','candidate_memories')),
  payload jsonb not null default '{}'::jsonb,
  provider text,
  model_version text,
  created_at timestamptz not null default now(),
  constraint training_results_job_fk foreign key (job_id, agent_id)
    references public.agent_training_jobs (id, agent_id) on delete cascade
);
create index if not exists training_results_agent_job_idx on public.agent_training_results (agent_id, job_id);

create table if not exists public.agent_knowledge_version_memories (
  version_id uuid not null,
  memory_id uuid not null,
  agent_id uuid not null references public.agents (id) on delete cascade,
  primary key (version_id, memory_id),
  constraint version_memories_version_fk foreign key (version_id, agent_id)
    references public.agent_knowledge_versions (id, agent_id) on delete cascade,
  constraint version_memories_memory_fk foreign key (memory_id, agent_id)
    references public.agent_memories (id, agent_id) on delete cascade
);
create index if not exists version_memories_agent_idx on public.agent_knowledge_version_memories (agent_id, version_id);

-- Absence of a row means NOT granted (default deny).
create table if not exists public.agent_permissions (
  agent_id uuid not null references public.agents (id) on delete cascade,
  permission_key text not null check (permission_key in ('microphone','camera','contacts','calls','external_actions')),
  granted boolean not null default false,
  granted_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (agent_id, permission_key)
);

create table if not exists public.guardian_settings (
  agent_id uuid primary key references public.agents (id) on delete cascade,
  audience text not null default 'adult' check (audience in ('adult', 'child')),
  safety_level text not null default 'strict' check (safety_level in ('standard', 'strict')),
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.agent_memory_sources enable row level security;
alter table public.agent_training_results enable row level security;
alter table public.agent_knowledge_version_memories enable row level security;
alter table public.agent_permissions enable row level security;
alter table public.guardian_settings enable row level security;

-- ---------------------------------------------------------------------------
-- 4. Trigger functions (never executable by API roles)
-- ---------------------------------------------------------------------------
create or replace function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := clock_timestamp();
  return new;
end $$;

-- Ownership columns can never be re-pointed after insert, by anyone.
create or replace function private.forbid_column_change() returns trigger
language plpgsql set search_path = '' as $$
declare col text;
begin
  foreach col in array tg_argv loop
    if (to_jsonb(new) -> col) is distinct from (to_jsonb(old) -> col) then
      raise exception 'column % of % is immutable', col, tg_table_name using errcode = '23514';
    end if;
  end loop;
  return new;
end $$;

-- Storage path must sit in the owner/agent namespace of the row it belongs to.
create or replace function private.check_media_path() returns trigger
language plpgsql set search_path = '' as $$
declare v_owner uuid;
begin
  select a.owner_user_id into v_owner from public.agents a where a.id = new.agent_id;
  if v_owner is null then
    return new; -- the foreign key reports the missing agent
  end if;
  if split_part(new.storage_path, '/', 1) <> v_owner::text
     or split_part(new.storage_path, '/', 2) <> new.agent_id::text then
    raise exception 'storage_path must start with <owner>/<agent>/' using errcode = '23514';
  end if;
  return new;
end $$;

-- A published snapshot never changes and only approved memories may enter a snapshot.
create or replace function private.guard_version_memories() returns trigger
language plpgsql set search_path = '' as $$
declare v_status text; m_status text;
begin
  select status into v_status from public.agent_knowledge_versions
    where id = new.version_id and agent_id = new.agent_id;
  if v_status is not null and v_status <> 'building' then
    raise exception 'knowledge version % is not open for changes', new.version_id using errcode = '23514';
  end if;
  select approval_status into m_status from public.agent_memories
    where id = new.memory_id and agent_id = new.agent_id;
  if m_status is not null and m_status <> 'approved' then
    raise exception 'only approved memories can enter a knowledge version' using errcode = '23514';
  end if;
  return new;
end $$;

-- Every agent starts with settings and strict guardian defaults; no permissions granted.
create or replace function private.init_agent_defaults() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.agent_settings (agent_id) values (new.id) on conflict do nothing;
  insert into public.guardian_settings (agent_id) values (new.id) on conflict do nothing;
  return new;
end $$;

create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end $$;

revoke all on function
  private.touch_updated_at(), private.forbid_column_change(), private.check_media_path(),
  private.guard_version_memories(), private.init_agent_defaults(), private.handle_new_user()
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 5. Triggers
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['profiles','agents','agent_settings','agent_conversations','agent_memories',
                           'subscriptions','usage_counters','agent_permissions','guardian_settings'] loop
    execute format('drop trigger if exists trg_touch_updated_at on public.%I', t);
    execute format('create trigger trg_touch_updated_at before update on public.%I
                    for each row execute function private.touch_updated_at()', t);
  end loop;
end $$;

do $$
declare rec record;
begin
  for rec in select * from (values
    ('profiles', 'id'), ('agents', 'owner_user_id'), ('agent_settings', 'agent_id'),
    ('agent_conversations', 'agent_id'), ('agent_messages', 'agent_id,conversation_id'),
    ('agent_media_assets', 'agent_id,storage_path'), ('agent_training_jobs', 'agent_id,owner_user_id'),
    ('agent_training_results', 'agent_id,job_id'), ('agent_memories', 'agent_id'),
    ('agent_memory_sources', 'agent_id,memory_id'), ('agent_memory_embeddings', 'agent_id,memory_id'),
    ('agent_knowledge_versions', 'agent_id'), ('agent_knowledge_version_memories', 'agent_id,version_id,memory_id'),
    ('agent_permissions', 'agent_id,permission_key'), ('guardian_settings', 'agent_id'),
    ('consent_records', 'user_id,agent_id'), ('subscriptions', 'user_id'), ('usage_counters', 'user_id')
  ) as v(tbl, cols) loop
    execute format('drop trigger if exists trg_immutable_keys on public.%I', rec.tbl);
    execute format('create trigger trg_immutable_keys before update on public.%I
                    for each row execute function private.forbid_column_change(%s)',
                   rec.tbl, (select string_agg(quote_literal(c), ',') from unnest(string_to_array(rec.cols, ',')) c));
  end loop;
end $$;

drop trigger if exists trg_media_path on public.agent_media_assets;
create trigger trg_media_path before insert or update on public.agent_media_assets
  for each row execute function private.check_media_path();

drop trigger if exists trg_guard_version_memories on public.agent_knowledge_version_memories;
create trigger trg_guard_version_memories before insert or update on public.agent_knowledge_version_memories
  for each row execute function private.guard_version_memories();

drop trigger if exists trg_agents_init on public.agents;
create trigger trg_agents_init after insert on public.agents
  for each row execute function private.init_agent_defaults();

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- Backfill for anything created before these triggers existed.
insert into public.profiles (id) select id from auth.users on conflict do nothing;
insert into public.agent_settings (agent_id) select id from public.agents on conflict do nothing;
insert into public.guardian_settings (agent_id) select id from public.agents on conflict do nothing;

-- ---------------------------------------------------------------------------
-- 6. Row Level Security policies (all `to authenticated`; anon gets nothing)
-- ---------------------------------------------------------------------------
drop policy if exists "profiles: owner can read" on public.profiles;
create policy "profiles: owner can read" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
drop policy if exists "profiles: owner can update" on public.profiles;
create policy "profiles: owner can update" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- The row stays visible while `deletion_pending` so the app can show "deleting".
drop policy if exists "agents: owner can read" on public.agents;
create policy "agents: owner can read" on public.agents
  for select to authenticated using (owner_user_id = (select auth.uid()));

drop policy if exists "agent_settings: owner can read" on public.agent_settings;
create policy "agent_settings: owner can read" on public.agent_settings
  for select to authenticated using (private.owns_agent(agent_id));
drop policy if exists "agent_settings: owner can update" on public.agent_settings;
create policy "agent_settings: owner can update" on public.agent_settings
  for update to authenticated using (private.owns_agent(agent_id)) with check (private.owns_agent(agent_id));

drop policy if exists "conversations: owner can read" on public.agent_conversations;
create policy "conversations: owner can read" on public.agent_conversations
  for select to authenticated using (private.owns_agent(agent_id));
drop policy if exists "messages: owner can read" on public.agent_messages;
create policy "messages: owner can read" on public.agent_messages
  for select to authenticated using (private.owns_agent(agent_id));
drop policy if exists "media: owner can read" on public.agent_media_assets;
create policy "media: owner can read" on public.agent_media_assets
  for select to authenticated using (private.owns_agent(agent_id) and status <> 'deleted');
drop policy if exists "training_jobs: owner can read" on public.agent_training_jobs;
create policy "training_jobs: owner can read" on public.agent_training_jobs
  for select to authenticated using (private.owns_agent(agent_id));
drop policy if exists "memories: owner can read" on public.agent_memories;
create policy "memories: owner can read" on public.agent_memories
  for select to authenticated using (private.owns_agent(agent_id) and approval_status <> 'deleted');
drop policy if exists "memory_sources: owner can read" on public.agent_memory_sources;
create policy "memory_sources: owner can read" on public.agent_memory_sources
  for select to authenticated using (private.owns_agent(agent_id));
drop policy if exists "knowledge_versions: owner can read" on public.agent_knowledge_versions;
create policy "knowledge_versions: owner can read" on public.agent_knowledge_versions
  for select to authenticated using (private.owns_agent(agent_id));
drop policy if exists "permissions: owner can read" on public.agent_permissions;
create policy "permissions: owner can read" on public.agent_permissions
  for select to authenticated using (private.owns_agent(agent_id));
drop policy if exists "guardian_settings: owner can read" on public.guardian_settings;
create policy "guardian_settings: owner can read" on public.guardian_settings
  for select to authenticated using (private.owns_agent(agent_id));

-- Deliberately NO client policies or grants (server-only, service role):
--   agent_memory_embeddings, agent_training_results, agent_knowledge_version_memories,
--   subscriptions, subscription_events, usage_counters, consent_records, audit_events.
-- Clients get plan/usage/consent views through server endpoints in later phases.

-- ---------------------------------------------------------------------------
-- 7. Privileges: deny by default, then grant the minimum (last, so new tables are covered)
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
alter default privileges for role postgres in schema public revoke all on tables from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on sequences from anon, authenticated;
alter default privileges for role postgres in schema public revoke all on functions from public, anon, authenticated;
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'supabase_admin') then
    alter default privileges for role supabase_admin in schema public revoke all on tables from anon, authenticated;
    alter default privileges for role supabase_admin in schema public revoke all on sequences from anon, authenticated;
    alter default privileges for role supabase_admin in schema public revoke all on functions from public, anon, authenticated;
  end if;
end $$;

grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

grant select on
  public.profiles, public.agents, public.agent_settings, public.agent_conversations,
  public.agent_messages, public.agent_media_assets, public.agent_training_jobs,
  public.agent_memories, public.agent_memory_sources, public.agent_knowledge_versions,
  public.agent_permissions, public.guardian_settings
  to authenticated;
-- The only client-writable columns in the whole schema. safety_config, ownership and every
-- other column are server-controlled.
grant update (display_name) on public.profiles to authenticated;
grant update (language_code, persona_config, voice_config) on public.agent_settings to authenticated;
