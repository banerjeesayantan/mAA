-- Test helpers (also needed when running these tests under `supabase test db`).
create schema if not exists tests;
grant usage on schema tests to authenticated, anon, service_role;

-- Fixed identities: two users, two agents each.
create function tests.u1() returns uuid language sql immutable as $$ select 'aaaaaaaa-0000-4000-8000-000000000001'::uuid $$;
create function tests.u2() returns uuid language sql immutable as $$ select 'aaaaaaaa-0000-4000-8000-000000000002'::uuid $$;
create function tests.a1() returns uuid language sql immutable as $$ select 'a1000000-0000-4000-8000-000000000001'::uuid $$;
create function tests.a2() returns uuid language sql immutable as $$ select 'a1000000-0000-4000-8000-000000000002'::uuid $$;
create function tests.b1() returns uuid language sql immutable as $$ select 'b1000000-0000-4000-8000-000000000001'::uuid $$;
create function tests.b2() returns uuid language sql immutable as $$ select 'b1000000-0000-4000-8000-000000000002'::uuid $$;
-- Deterministic child ids so tests can name rows without lookups.
create function tests.id(kind text, agent uuid) returns uuid language sql immutable as $$
  select md5(kind || ':' || agent::text)::uuid
$$;
create function tests.authenticate_as(user_id uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', user_id, 'role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', user_id::text, true);
  set local role authenticated;
end $$;

create function tests.authenticate_without_subject() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('role', 'authenticated')::text, true);
  perform set_config('request.jwt.claim.sub', '', true);
  set local role authenticated;
end $$;

create function tests.become_anon() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  perform set_config('request.jwt.claim.sub', '', true);
  set local role anon;
end $$;

create function tests.become_service() returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('role', 'service_role')::text, true);
  perform set_config('request.jwt.claim.sub', '', true);
  set local role service_role;
end $$;

create function tests.reset() returns void language plpgsql as $$
begin
  reset role;
  perform set_config('request.jwt.claims', '', true);
  perform set_config('request.jwt.claim.sub', '', true);
end $$;

-- Row counts evaluated as the *current* role, so RLS applies.
create function tests.visible_for_agents(tbl regclass, agents uuid[]) returns bigint
language plpgsql as $$
declare n bigint;
begin
  execute format('select count(*) from %s where agent_id = any($1)', tbl) into n using agents;
  return n;
end $$;

-- Builds a full data set for one agent (run as the table owner, before switching roles).
create function tests.create_agent_data(a uuid, o uuid) returns void language plpgsql as $$
declare
  path text := o::text || '/' || a::text || '/' || tests.id('pathseg', a)::text || '/photo.jpg';
begin
  insert into public.agents (id, owner_user_id, name) values (a, o, 'Agent ' || left(a::text, 4));
  insert into public.agent_conversations (id, agent_id, title) values (tests.id('conversation', a), a, 'Chat');
  insert into public.agent_messages (id, agent_id, conversation_id, role, content)
    values (tests.id('message', a), a, tests.id('conversation', a), 'user', 'hello');
  insert into public.agent_media_assets (id, agent_id, storage_path, original_filename, mime_type, byte_size, checksum, status)
    values (tests.id('asset', a), a, path, 'photo.jpg', 'image/jpeg', 1000, encode(sha256(a::text::bytea), 'hex'), 'ready');
  insert into public.agent_training_jobs (id, agent_id, owner_user_id, media_asset_id, job_type, status, idempotency_key)
    values (tests.id('job', a), a, o, tests.id('asset', a), 'extract', 'ready', 'idem-' || a::text);
  insert into public.agent_training_results (id, agent_id, job_id, result_kind, payload)
    values (tests.id('result', a), a, tests.id('job', a), 'candidate_memories', '{"items":[]}');
  insert into public.agent_memories (id, agent_id, memory_type, content, confidence, approval_status)
    values (tests.id('memory', a), a, 'event', 'Secret memory of ' || a::text, 0.9, 'approved');
  insert into public.agent_memory_sources (id, agent_id, memory_id, source_kind, source_asset_id)
    values (tests.id('source', a), a, tests.id('memory', a), 'media_asset', tests.id('asset', a));
  insert into public.agent_memory_embeddings (id, agent_id, memory_id, embedding, embedding_model, embedding_dims)
    values (tests.id('embedding', a), a, tests.id('memory', a), '[0.1,0.2,0.3]', 'test-model', 3);
  insert into public.agent_knowledge_versions (id, agent_id, version_number, status)
    values (tests.id('version', a), a, 1, 'building');
  insert into public.agent_knowledge_version_memories (version_id, memory_id, agent_id)
    values (tests.id('version', a), tests.id('memory', a), a);
  update public.agent_knowledge_versions set status = 'published', published_at = now() where id = tests.id('version', a);
  insert into public.agent_permissions (agent_id, permission_key, granted) values (a, 'microphone', false);
end $$;

-- Two users, two agents each, with data in every table.
create function tests.create_fixture() returns void language plpgsql as $$
begin
  insert into auth.users (id, email) values (tests.u1(), 'u1@example.test'), (tests.u2(), 'u2@example.test');
  update public.profiles set display_name = 'User One' where id = tests.u1();
  update public.profiles set display_name = 'User Two' where id = tests.u2();
  perform tests.create_agent_data(tests.a1(), tests.u1());
  perform tests.create_agent_data(tests.a2(), tests.u1());
  perform tests.create_agent_data(tests.b1(), tests.u2());
  perform tests.create_agent_data(tests.b2(), tests.u2());
  insert into public.subscriptions (user_id, provider, provider_customer_id, product_id, status)
    values (tests.u1(), 'test', 'cust-1', 'plan', 'active'), (tests.u2(), 'test', 'cust-2', 'plan', 'active');
  insert into public.usage_counters (user_id, metric, period_start, quantity)
    values (tests.u1(), 'chat_turns', date '2026-12-01', 5), (tests.u2(), 'chat_turns', date '2026-12-01', 7);
  insert into public.consent_records (user_id, agent_id, consent_type, status, policy_version)
    values (tests.u1(), tests.a1(), 'likeness', 'granted', 'v1'), (tests.u2(), tests.b1(), 'likeness', 'granted', 'v1');
  insert into public.audit_events (user_id, agent_id, event_type) values (tests.u1(), tests.a1(), 'test'), (tests.u2(), tests.b1(), 'test');
  insert into public.subscription_events (provider, provider_event_id, user_id, event_type)
    values ('test', 'evt-1', tests.u1(), 'x'), ('test', 'evt-2', tests.u2(), 'x');
end $$;

create function tests.total_visible(tbl regclass) returns bigint
language plpgsql as $$
declare n bigint;
begin
  execute format('select count(*) from %s', tbl) into n;
  return n;
end $$;

-- Total rows owned by one agent across every agent-scoped table (run as service role / owner).
create function tests.rows_for_agent(a uuid) returns bigint
language plpgsql as $$
declare t text; n bigint := 0; c bigint;
begin
  foreach t in array array['agent_settings','agent_conversations','agent_messages','agent_media_assets',
    'agent_training_jobs','agent_training_results','agent_memories','agent_memory_sources',
    'agent_memory_embeddings','agent_knowledge_versions','agent_knowledge_version_memories',
    'agent_permissions','guardian_settings','consent_records'] loop
    execute format('select count(*) from public.%I where agent_id = $1', t) into c using a;
    n := n + c;
  end loop;
  return n;
end $$;

-- Runs one statement as the current role and returns how many rows it changed.
create function tests.affected_rows(stmt text) returns bigint
language plpgsql as $$
declare n bigint;
begin
  execute stmt;
  get diagnostics n = row_count;
  return n;
end $$;

grant execute on all functions in schema tests to authenticated, anon, service_role;
