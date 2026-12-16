-- A client (authenticated role) may change almost nothing. Everything else is server-only.
begin;
select plan(122);

select tests.create_fixture();
select tests.authenticate_as(tests.u1());

-- ---- 1. No inserts, deletes or truncates anywhere (20 tables) ----
select throws_ok(format('insert into public.%I default values', t), '42501', null, 'insert denied on ' || t)
from unnest(array['profiles','agents','agent_settings','agent_conversations','agent_messages','agent_media_assets',
  'agent_training_jobs','agent_training_results','agent_memories','agent_memory_sources','agent_memory_embeddings',
  'agent_knowledge_versions','agent_knowledge_version_memories','agent_permissions','guardian_settings',
  'subscriptions','subscription_events','usage_counters','consent_records','audit_events']) t;

select throws_ok(format('delete from public.%I', t), '42501', null, 'delete denied on ' || t)
from unnest(array['profiles','agents','agent_settings','agent_conversations','agent_messages','agent_media_assets',
  'agent_training_jobs','agent_training_results','agent_memories','agent_memory_sources','agent_memory_embeddings',
  'agent_knowledge_versions','agent_knowledge_version_memories','agent_permissions','guardian_settings',
  'subscriptions','subscription_events','usage_counters','consent_records','audit_events']) t;

select throws_ok(format('truncate public.%I', t), '42501', null, 'truncate denied on ' || t)
from unnest(array['profiles','agents','agent_settings','agent_conversations','agent_messages','agent_media_assets',
  'agent_training_jobs','agent_training_results','agent_memories','agent_memory_sources','agent_memory_embeddings',
  'agent_knowledge_versions','agent_knowledge_version_memories','agent_permissions','guardian_settings',
  'subscriptions','subscription_events','usage_counters','consent_records','audit_events']) t;

-- ---- 2. No updates except the 4 granted columns (18 tables fully denied) ----
select throws_ok(format('update public.%I set %I = %I', v.tbl, v.col, v.col), '42501', null, 'update denied on ' || v.tbl)
from (values
  ('agents','name'),('agent_conversations','title'),('agent_messages','content'),('agent_media_assets','status'),
  ('agent_training_jobs','status'),('agent_training_results','provider'),('agent_memories','content'),
  ('agent_memory_sources','locator'),('agent_memory_embeddings','embedding_model'),('agent_knowledge_versions','status'),
  ('agent_knowledge_version_memories','agent_id'),('agent_permissions','granted'),('guardian_settings','audience'),
  ('subscriptions','status'),('subscription_events','event_type'),('usage_counters','quantity'),
  ('consent_records','status'),('audit_events','event_type')) as v(tbl, col);

-- ---- 3. The granted columns work for the owner ----
select lives_ok($$update public.profiles set display_name = 'Renamed'$$, 'owner can rename own profile');
select is((select display_name from public.profiles), 'Renamed', 'and the change is stored');
select lives_ok(format($$update public.agent_settings set language_code = 'hi' where agent_id = %L$$, tests.a1()), 'owner can change agent language');
select is((select language_code from public.agent_settings where agent_id = tests.a1()), 'hi', 'language change stored');
select lives_ok(format($$update public.agent_settings set persona_config = '{"tone":"warm"}' where agent_id = %L$$, tests.a1()), 'owner can edit persona');

-- ---- 4. Protected columns are denied even on own rows ----
select throws_ok(format($$update public.agent_settings set safety_config = '{"strict":false}' where agent_id = %L$$, tests.a1()), '42501', null, 'safety_config cannot be changed by the client');
select throws_ok(format($$update public.agent_settings set agent_id = %L where agent_id = %L$$, tests.b1(), tests.a1()), '42501', null, 'settings cannot be moved to another agent');
select throws_ok('update public.agent_settings set id = gen_random_uuid()', '42501', null, 'settings id cannot be changed');
select throws_ok('update public.agent_settings set updated_at = now()', '42501', null, 'updated_at cannot be set by the client');
select throws_ok(format('update public.profiles set id = %L', tests.u2()), '42501', null, 'a profile cannot be re-pointed to another user');
select throws_ok($$update public.profiles set created_at = now()$$, '42501', null, 'profile created_at is protected');

-- ---- 5. Rows of other users are untouched (0 rows affected, no error) ----
select is(tests.affected_rows(format($$update public.profiles set display_name = 'hacked' where id = %L$$, tests.u2())),
          0::bigint, 'u1 cannot update u2''s profile');
select is(tests.affected_rows(format($$update public.agent_settings set language_code = 'xx' where agent_id = %L$$, tests.b1())),
          0::bigint, 'u1 cannot update u2''s agent settings');
select tests.reset();
select is((select display_name from public.profiles where id = tests.u2()), 'User Two', 'u2 profile is unchanged');
select is((select language_code from public.agent_settings where agent_id = tests.b1()), 'en', 'u2 agent settings are unchanged');
select tests.authenticate_as(tests.u1());

-- ---- 6. Database constraints still bound the writable columns ----
select throws_ok(format($$update public.agent_settings set voice_config = '{"cloning_enabled": true}' where agent_id = %L$$, tests.a1()), '23514', null, 'voice cloning cannot be switched on (boolean)');
select throws_ok(format($$update public.agent_settings set voice_config = '{"cloning_enabled": "true"}' where agent_id = %L$$, tests.a1()), '23514', null, 'voice cloning cannot be switched on (string)');
select throws_ok(format($$update public.agent_settings set voice_config = '{"cloning_enabled": null}' where agent_id = %L$$, tests.a1()), '23514', null, 'voice cloning flag cannot be nulled to sneak past');
select lives_ok(format($$update public.agent_settings set voice_config = '{"cloning_enabled": false, "voice": "synthetic-1"}' where agent_id = %L$$, tests.a1()), 'a synthetic voice with cloning explicitly off is allowed');
select throws_ok(format($$update public.agent_settings set persona_config = jsonb_build_object('x', repeat('a', 20000)) where agent_id = %L$$, tests.a1()), '23514', null, 'oversized persona config is rejected');
select throws_ok(format($$update public.agent_settings set language_code = 'EN_us' where agent_id = %L$$, tests.a1()), '23514', null, 'malformed language code is rejected');
select throws_ok($$update public.profiles set display_name = repeat('x', 81)$$, '23514', null, 'overlong display name is rejected');

-- ---- 7. Internal functions are not callable ----
select throws_ok('select ' || f, '42501', null, 'client cannot call ' || f)
from unnest(array['private.touch_updated_at()','private.forbid_column_change()','private.check_media_path()',
                  'private.guard_version_memories()','private.init_agent_defaults()','private.handle_new_user()']) f;

-- ---- 8. No privilege escalation, DDL or tampering with security objects ----
-- NOTE: `SET ROLE` is checked against the *session* user, and this test session is a superuser,
-- so it cannot be tested by trying it. The structural guarantee is role membership/attributes.
-- (In Supabase, clients never get raw SQL; never expose an RPC that runs arbitrary SQL.)
select is(pg_has_role('authenticated', 'service_role', 'MEMBER'), false, 'authenticated is not a member of service_role');
select is(pg_has_role('authenticated', 'postgres', 'MEMBER'), false, 'authenticated is not a member of postgres');
select is(pg_has_role('anon', 'authenticated', 'MEMBER'), false, 'anon is not a member of authenticated');
select is(pg_has_role('anon', 'service_role', 'MEMBER'), false, 'anon is not a member of service_role');
select is((select rolsuper or rolbypassrls or rolcreaterole or rolcreatedb or rolreplication from pg_roles where rolname = 'authenticated'),
          false, 'authenticated has no dangerous role attributes');
select is((select rolsuper or rolbypassrls or rolcreaterole or rolcreatedb or rolreplication from pg_roles where rolname = 'anon'),
          false, 'anon has no dangerous role attributes');
select is((select rolbypassrls and not rolsuper from pg_roles where rolname = 'service_role'),
          true, 'service_role bypasses RLS but is not a superuser');
select throws_ok('create table public.evil (x int)', '42501', null, 'client cannot create tables in public');
select throws_ok('create table private.evil (x int)', '42501', null, 'client cannot create tables in private');
select throws_ok('create schema evil', '42501', null, 'client cannot create schemas');
select throws_ok('create function public.evil() returns int language sql as $$ select 1 $$', '42501', null, 'client cannot create functions in public');
select throws_ok('alter table public.agents disable row level security', '42501', null, 'client cannot disable RLS');
select throws_ok('create policy evil on public.agents for all to authenticated using (true)', '42501', null, 'client cannot add policies');
select throws_ok('drop policy "agents: owner can read" on public.agents', '42501', null, 'client cannot drop policies');
select throws_ok('drop table public.agents', '42501', null, 'client cannot drop tables');
select throws_ok('select * from auth.users', '42501', null, 'client cannot read auth.users');

select * from finish();
rollback;
