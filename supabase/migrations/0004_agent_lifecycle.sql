-- Family Memory Companion — Phase 4: agent lifecycle (create, update, deletion workflow)
--
-- Design
--   * Decisions and invariants live in the database so they are atomic and testable:
--     the active-agent limit is enforced under a row lock (no count-then-insert race).
--   * Five functions are exposed ONLY to the service role. Edge Functions verify the user's
--     JWT, then call these with the verified user id. Clients cannot call them at all.
--   * Every function reports failures as stable SQLSTATEs (U0001..U0006) that the Edge
--     Functions translate into API error codes. Foreign and non-existent agents are
--     indistinguishable (U0002).
--   * Audit rows record WHAT happened, never names or other private content.
--
-- Errors:  U0001 limit reached | U0002 not found | U0003 invalid input |
--          U0004 invalid state | U0005 files not yet erased | U0006 server misconfiguration

-- ---------------------------------------------------------------------------
-- Plan limits live in configuration, never in code (docs/08).
-- Numbers below are placeholders from docs/08 and are NOT validated pricing decisions.
-- ---------------------------------------------------------------------------
create table if not exists public.plan_limits (
  plan text primary key check (plan ~ '^[a-z][a-z_]{1,31}$'),
  max_active_agents integer not null check (max_active_agents between 0 and 100),
  product_ids text[] not null default '{}',
  updated_at timestamptz not null default now()
);
alter table public.plan_limits enable row level security;  -- server-only: no policies, no client grants

insert into public.plan_limits (plan, max_active_agents, product_ids) values
  ('free', 1, '{}'),
  ('family_plus', 3, array['family_plus_monthly', 'family_plus_annual'])
on conflict (plan) do nothing;

do $$
begin
  -- 0002's updated_at trigger function is reused.
  drop trigger if exists trg_touch_updated_at on public.plan_limits;
  create trigger trg_touch_updated_at before update on public.plan_limits
    for each row execute function private.touch_updated_at();
end $$;

-- ---------------------------------------------------------------------------
-- Entitlement -> plan. Phase 11 (billing) will review the status vocabulary; until real
-- subscriptions exist every user resolves to 'free'.
-- ---------------------------------------------------------------------------
create or replace function private.plan_for_user(p_user uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((
    select pl.plan
    from public.subscriptions s
    join public.plan_limits pl on s.product_id = any (pl.product_ids)
    where s.user_id = p_user
      and s.status in ('active', 'trialing', 'grace_period', 'canceled_pending_expiry')
      and (s.current_period_end is null or s.current_period_end > now())
    order by pl.max_active_agents desc
    limit 1
  ), 'free');
$$;

create or replace function private.clean_agent_name(p_name text)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare v text := btrim(p_name);
begin
  if v is null or char_length(v) not between 1 and 80 or v ~ '[[:cntrl:]]' then
    raise exception 'invalid agent name' using errcode = 'U0003';
  end if;
  return v;
end $$;

create or replace function private.check_language(p_language text)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_language is null or p_language !~ '^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$' then
    raise exception 'invalid language' using errcode = 'U0003';
  end if;
end $$;

create or replace function private.check_avatar_key(p_key text)
returns void
language plpgsql
immutable
set search_path = ''
as $$
begin
  if p_key is not null and p_key !~ '^[a-z0-9_-]{1,64}$' then
    raise exception 'invalid avatar' using errcode = 'U0003';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- agent_create: empty private namespace, limit enforced under lock.
-- ---------------------------------------------------------------------------
create or replace function public.agent_create(
  p_user uuid,
  p_name text,
  p_language text default 'en',
  p_avatar_key text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text;
  v_plan text;
  v_max integer;
  v_count integer;
  v_id uuid;
begin
  v_name := private.clean_agent_name(p_name);
  perform private.check_language(p_language);
  perform private.check_avatar_key(p_avatar_key);

  -- Serialises concurrent creates for the same user: the profile row is the lock.
  perform 1 from public.profiles where id = p_user for update;
  if not found then
    raise exception 'user not found' using errcode = 'U0002';
  end if;

  v_plan := private.plan_for_user(p_user);
  select max_active_agents into v_max from public.plan_limits where plan = v_plan;
  if not found then
    raise exception 'plan % is not configured', v_plan using errcode = 'U0006';
  end if;

  -- Paused agents still hold memory and files, so they count; deletion_pending ones do not.
  select count(*) into v_count from public.agents
    where owner_user_id = p_user and status in ('active', 'paused');
  if v_count >= v_max then
    raise exception 'agent limit reached' using errcode = 'U0001';
  end if;

  insert into public.agents (owner_user_id, name, avatar_key)
    values (p_user, v_name, p_avatar_key) returning id into v_id;
  -- settings and strict guardian defaults were created by trigger; apply the language.
  update public.agent_settings set language_code = p_language where agent_id = v_id;

  insert into public.audit_events (user_id, agent_id, event_type, resource_type, resource_id, metadata_safe)
    values (p_user, v_id, 'agent.created', 'agent', v_id, jsonb_build_object('plan', v_plan));
  return v_id;
end $$;

-- ---------------------------------------------------------------------------
-- agent_update: rename, avatar, pause/resume. NULL means "leave unchanged".
-- ---------------------------------------------------------------------------
create or replace function public.agent_update(
  p_user uuid,
  p_agent uuid,
  p_name text default null,
  p_avatar_key text default null,
  p_status text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_status text;
  v_fields text[] := '{}';
begin
  if p_name is null and p_avatar_key is null and p_status is null then
    raise exception 'nothing to update' using errcode = 'U0003';
  end if;
  if p_name is not null then perform private.clean_agent_name(p_name); end if;
  perform private.check_avatar_key(p_avatar_key);
  if p_status is not null and p_status not in ('active', 'paused') then
    raise exception 'invalid status' using errcode = 'U0003';
  end if;

  select status into v_status from public.agents
    where id = p_agent and owner_user_id = p_user for update;
  if not found then
    raise exception 'agent not found' using errcode = 'U0002';
  end if;
  if v_status = 'deletion_pending' then
    raise exception 'agent is being deleted' using errcode = 'U0004';
  end if;

  if p_name is not null then
    update public.agents set name = private.clean_agent_name(p_name) where id = p_agent;
    v_fields := array_append(v_fields, 'name'::text);
  end if;
  if p_avatar_key is not null then
    update public.agents set avatar_key = p_avatar_key where id = p_agent;
    v_fields := array_append(v_fields, 'avatar'::text);
  end if;
  if p_status is not null and p_status <> v_status then
    update public.agents set status = p_status where id = p_agent;
    v_fields := array_append(v_fields, ('status:' || p_status)::text);
  end if;

  insert into public.audit_events (user_id, agent_id, event_type, resource_type, resource_id, metadata_safe)
    values (p_user, p_agent, 'agent.updated', 'agent', p_agent, jsonb_build_object('fields', to_jsonb(v_fields)));
end $$;

-- ---------------------------------------------------------------------------
-- agent_request_deletion: step 1 of the deletion workflow. Idempotent. Hides the agent's data
-- from the client, cancels in-flight work and marks files for erasure. A worker erases the
-- storage objects and marks each asset 'deleted' (Phase 12), then calls agent_finalize_deletion.
-- ---------------------------------------------------------------------------
create or replace function public.agent_request_deletion(p_user uuid, p_agent uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_status text;
begin
  select status into v_status from public.agents
    where id = p_agent and owner_user_id = p_user for update;
  if not found then
    raise exception 'agent not found' using errcode = 'U0002';
  end if;
  if v_status = 'deletion_pending' then
    return;  -- already requested
  end if;

  update public.agents set status = 'deletion_pending', deletion_requested_at = now() where id = p_agent;
  update public.agent_training_jobs set status = 'canceled'
    where agent_id = p_agent and status in ('uploaded', 'queued', 'processing', 'needs_review');
  update public.agent_media_assets set status = 'deletion_pending'
    where agent_id = p_agent and status not in ('deletion_pending', 'deleted');

  insert into public.audit_events (user_id, agent_id, event_type, resource_type, resource_id)
    values (p_user, p_agent, 'agent.deletion_requested', 'agent', p_agent);
end $$;

-- ---------------------------------------------------------------------------
-- agent_finalize_deletion: step 2 (worker only). Refuses until every file is confirmed erased.
-- ---------------------------------------------------------------------------
create or replace function public.agent_finalize_deletion(p_agent uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare v_owner uuid; v_status text;
begin
  select owner_user_id, status into v_owner, v_status from public.agents
    where id = p_agent for update;
  if not found then
    raise exception 'agent not found' using errcode = 'U0002';
  end if;
  if v_status <> 'deletion_pending' then
    raise exception 'deletion was not requested' using errcode = 'U0004';
  end if;
  if exists (select 1 from public.agent_media_assets where agent_id = p_agent and status <> 'deleted') then
    raise exception 'files have not been erased yet' using errcode = 'U0005';
  end if;

  delete from public.agents where id = p_agent;  -- cascades to every agent-owned row
  insert into public.audit_events (user_id, event_type, resource_type, resource_id)
    values (v_owner, 'agent.deleted', 'agent', p_agent);
end $$;

-- ---------------------------------------------------------------------------
-- Privileges: service role only.
-- ---------------------------------------------------------------------------
revoke all on function private.plan_for_user(uuid), private.clean_agent_name(text),
  private.check_language(text), private.check_avatar_key(text) from public, anon, authenticated;

revoke all on function
  public.agent_create(uuid, text, text, text),
  public.agent_update(uuid, uuid, text, text, text),
  public.agent_request_deletion(uuid, uuid),
  public.agent_finalize_deletion(uuid)
  from public, anon, authenticated;
grant execute on function
  public.agent_create(uuid, text, text, text),
  public.agent_update(uuid, uuid, text, text, text),
  public.agent_request_deletion(uuid, uuid),
  public.agent_finalize_deletion(uuid)
  to service_role;
grant all on public.plan_limits to service_role;
