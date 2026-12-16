-- Two users, two agents each. Each user may read only their own data, in every table.
begin;
select plan(109);

select tests.create_fixture();

-- The 10 agent-scoped tables a client may read (one row per agent in the fixture).
create temp table readable (tbl text);
insert into readable values ('agent_settings'),('agent_conversations'),('agent_messages'),('agent_media_assets'),
  ('agent_training_jobs'),('agent_memories'),('agent_memory_sources'),('agent_knowledge_versions'),
  ('agent_permissions'),('guardian_settings');
grant select on readable to authenticated, anon;

-- ================= user 1 =================
select tests.authenticate_as(tests.u1());

select is((select count(*) from public.agents), 2::bigint, 'u1 sees exactly their 2 agents');
select is((select count(*) from public.agents where id in (tests.b1(), tests.b2())), 0::bigint, 'u1 cannot read u2 agents even by id');
select is((select count(*) from public.agents where owner_user_id = tests.u2()), 0::bigint, 'u1 cannot read agents filtered by u2 owner');
select is((select count(*) from public.profiles), 1::bigint, 'u1 sees exactly one profile');
select is((select display_name from public.profiles), 'User One', 'and it is their own');

select is(tests.visible_for_agents(('public.' || tbl)::regclass, array[tests.a1(), tests.a2()]), 2::bigint, 'u1 sees own rows in ' || tbl) from readable;
select is(tests.visible_for_agents(('public.' || tbl)::regclass, array[tests.b1(), tests.b2()]), 0::bigint, 'u1 sees no u2 rows in ' || tbl) from readable;
select is(tests.total_visible(('public.' || tbl)::regclass), 2::bigint, 'u1 sees nothing else in ' || tbl) from readable;

-- ================= user 2 (symmetry) =================
select tests.reset();
select tests.authenticate_as(tests.u2());

select is((select count(*) from public.agents), 2::bigint, 'u2 sees exactly their 2 agents');
select is((select count(*) from public.agents where id in (tests.a1(), tests.a2())), 0::bigint, 'u2 cannot read u1 agents by id');
select is((select display_name from public.profiles), 'User Two', 'u2 sees only their own profile');
select is(tests.visible_for_agents(('public.' || tbl)::regclass, array[tests.b1(), tests.b2()]), 2::bigint, 'u2 sees own rows in ' || tbl) from readable;
select is(tests.visible_for_agents(('public.' || tbl)::regclass, array[tests.a1(), tests.a2()]), 0::bigint, 'u2 sees no u1 rows in ' || tbl) from readable;

-- ================= server-only tables: no client read, even of own rows =================
select tests.reset();
select tests.authenticate_as(tests.u1());
select throws_ok(format('select count(*) from public.%I', t), '42501', null, 'u1 cannot read server-only table ' || t)
from unnest(array['agent_memory_embeddings','agent_training_results','agent_knowledge_version_memories',
                  'subscriptions','subscription_events','usage_counters','consent_records','audit_events']) t;

-- ================= anon: nothing =================
select tests.reset();
select tests.become_anon();
select throws_ok(format('select count(*) from public.%I', tbl), '42501', null, 'anon cannot read ' || tbl) from readable;
select throws_ok('select count(*) from public.agents', '42501', null, 'anon cannot read agents');
select throws_ok('select count(*) from public.profiles', '42501', null, 'anon cannot read profiles');

-- ================= authenticated token without a subject: nothing =================
select tests.reset();
select tests.authenticate_without_subject();
select is((select count(*) from public.agents), 0::bigint, 'a token with no subject sees no agents');
select is(tests.total_visible(('public.' || tbl)::regclass), 0::bigint, 'a token with no subject sees nothing in ' || tbl) from readable;

-- ================= tombstones are hidden from the client =================
select tests.reset();
update public.agent_memories set approval_status = 'deleted', deleted_at = now() where id = tests.id('memory', tests.a1());
update public.agent_media_assets set status = 'deleted' where id = tests.id('asset', tests.a1());
select tests.authenticate_as(tests.u1());
select is(tests.visible_for_agents('public.agent_memories', array[tests.a1()]), 0::bigint, 'a deleted memory is hidden from its owner');
select is(tests.visible_for_agents('public.agent_media_assets', array[tests.a1()]), 0::bigint, 'a deleted media asset is hidden from its owner');
select is(tests.visible_for_agents('public.agent_memories', array[tests.a2()]), 1::bigint, 'other memories stay visible');

-- ================= deletion_pending: data unreachable, agent row still shown =================
select tests.reset();
update public.agents set status = 'deletion_pending', deletion_requested_at = now() where id = tests.a2();
select tests.authenticate_as(tests.u1());
select is((select count(*) from public.agents), 2::bigint, 'a deletion_pending agent row stays visible so the app can show progress');
select is((select status from public.agents where id = tests.a2()), 'deletion_pending', 'and reports its status');
select is(tests.visible_for_agents(('public.' || tbl)::regclass, array[tests.a2()]), 0::bigint, 'deletion_pending agent data is hidden in ' || tbl) from readable;
select is(tests.visible_for_agents('public.agent_conversations', array[tests.a1()]), 1::bigint, 'the owner''s other agent is unaffected');

-- ================= helper cannot be used as an existence oracle =================
select is(private.owns_agent(tests.a1()), true, 'owns_agent is true for an own active agent');
select is(private.owns_agent(tests.b1()), false, 'owns_agent is false for another user''s agent');
select is(private.owns_agent('00000000-0000-4000-8000-00000000dead'), false, 'owns_agent gives the same false for a non-existent agent');
select is(private.owns_agent(tests.a2()), false, 'owns_agent is false for a deletion_pending agent');

select * from finish();
rollback;
