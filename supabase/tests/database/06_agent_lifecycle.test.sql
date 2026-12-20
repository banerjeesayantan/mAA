-- Agent lifecycle functions: limits, validation, uniform not-found, two-step deletion, audit.
begin;
select plan(91);

select tests.create_fixture();

-- Extra users (created as table owner) with different entitlements.
insert into auth.users (id, email) values
  ('aaaaaaaa-0000-4000-8000-000000000003', 'free@example.test'),
  ('aaaaaaaa-0000-4000-8000-000000000004', 'plus@example.test'),
  ('aaaaaaaa-0000-4000-8000-000000000005', 'expired@example.test'),
  ('aaaaaaaa-0000-4000-8000-000000000006', 'cancelled@example.test'),
  ('aaaaaaaa-0000-4000-8000-000000000007', 'inactive@example.test'),
  ('aaaaaaaa-0000-4000-8000-000000000008', 'plus2@example.test');
insert into public.subscriptions (user_id, provider, provider_customer_id, product_id, status, current_period_end) values
  ('aaaaaaaa-0000-4000-8000-000000000004', 'test', 'c4', 'family_plus_monthly', 'active', now() + interval '10 days'),
  ('aaaaaaaa-0000-4000-8000-000000000005', 'test', 'c5', 'family_plus_monthly', 'active', now() - interval '1 day'),
  ('aaaaaaaa-0000-4000-8000-000000000006', 'test', 'c6', 'family_plus_annual', 'canceled_pending_expiry', now() + interval '10 days'),
  ('aaaaaaaa-0000-4000-8000-000000000007', 'test', 'c7', 'family_plus_monthly', 'expired', now() + interval '10 days'),
  ('aaaaaaaa-0000-4000-8000-000000000008', 'test', 'c8', 'family_plus_monthly', 'active', now() + interval '10 days');

create function pg_temp.u(n int) returns uuid language sql immutable as $$ select ('aaaaaaaa-0000-4000-8000-00000000000' || n)::uuid $$;

-- ===== limits by plan =====
select is(private.plan_for_user(pg_temp.u(3)), 'free', 'a user with no subscription is on the free plan');
select is(private.plan_for_user(pg_temp.u(4)), 'family_plus', 'an active family_plus subscription maps to family_plus');
select is(private.plan_for_user(pg_temp.u(5)), 'free', 'a lapsed subscription falls back to free');
select is(private.plan_for_user(pg_temp.u(6)), 'family_plus', 'a cancelled-but-paid subscription keeps its plan until expiry');
select is(private.plan_for_user(pg_temp.u(7)), 'free', 'an expired status falls back to free');

select tests.become_service();
select ok(public.agent_create(pg_temp.u(3), 'Mum') is not null, 'free user can create the first agent');
select throws_ok(format($$select public.agent_create(%L, 'Second')$$, pg_temp.u(3)), 'U0001', null, 'free user cannot create a second agent');

select ok(public.agent_create(pg_temp.u(4), 'One') is not null, 'plus user: agent 1');
select ok(public.agent_create(pg_temp.u(4), 'Two') is not null, 'plus user: agent 2');
select ok(public.agent_create(pg_temp.u(4), 'Three') is not null, 'plus user: agent 3');
select throws_ok(format($$select public.agent_create(%L, 'Four')$$, pg_temp.u(4)), 'U0001', null, 'plus user cannot exceed 3 agents');

select ok(public.agent_create(pg_temp.u(5), 'A') is not null, 'lapsed user: first agent');
select throws_ok(format($$select public.agent_create(%L, 'B')$$, pg_temp.u(5)), 'U0001', null, 'lapsed user is limited to the free plan');
select ok(public.agent_create(pg_temp.u(6), 'A') is not null, 'cancelled-but-paid user: agent 1');
select ok(public.agent_create(pg_temp.u(6), 'B') is not null, 'cancelled-but-paid user: agent 2');
select ok(public.agent_create(pg_temp.u(7), 'A') is not null, 'expired-status user: first agent');
select throws_ok(format($$select public.agent_create(%L, 'B')$$, pg_temp.u(7)), 'U0001', null, 'expired-status user is limited to the free plan');

-- pausing does not free a slot; requesting deletion does
select lives_ok(format($$select public.agent_update(%L, %L, null, null, 'paused')$$, pg_temp.u(3), (select id from public.agents where owner_user_id = pg_temp.u(3))), 'an agent can be paused');
select throws_ok(format($$select public.agent_create(%L, 'Sneaky')$$, pg_temp.u(3)), 'U0001', null, 'a paused agent still counts against the limit');
select lives_ok(format($$select public.agent_request_deletion(%L, %L)$$, pg_temp.u(3), (select id from public.agents where owner_user_id = pg_temp.u(3))), 'deletion can be requested');
select ok(public.agent_create(pg_temp.u(3), 'Replacement') is not null, 'an agent pending deletion no longer counts');

-- ===== new agents start empty and private =====
select is(tests.rows_for_agent((select id from public.agents where owner_user_id = pg_temp.u(4) and name = 'One')), 2::bigint, 'a new agent has only its settings and guardian rows (nothing copied)');
select is((select safety_level || '/' || audience from public.guardian_settings where agent_id = (select id from public.agents where owner_user_id = pg_temp.u(4) and name = 'One')), 'strict/adult', 'strict guardian defaults');
select is((select count(*) from public.agent_permissions where agent_id = (select id from public.agents where owner_user_id = pg_temp.u(4) and name = 'One')), 0::bigint, 'no permissions granted');
select ok(public.agent_create(pg_temp.u(8), '  Dad  ', 'hi', 'warm-1') is not null, 'create with language and avatar');
select is((select name from public.agents where owner_user_id = pg_temp.u(8)), 'Dad', 'the name is trimmed');
select is((select language_code from public.agent_settings where agent_id = (select id from public.agents where owner_user_id = pg_temp.u(8))), 'hi', 'the language is applied');
select is((select avatar_key from public.agents where owner_user_id = pg_temp.u(8)), 'warm-1', 'the avatar is stored');

-- ===== input validation =====
select throws_ok(format('select public.agent_create(%L, %L)', pg_temp.u(8), v.n), 'U0003', null, 'rejected name: ' || v.label)
from (values ('', 'empty'), ('   ', 'blank'), (repeat('x', 81), 'too long'), (E'bad\tname', 'tab'), (E'line\nbreak', 'newline'), (E'nul\u0001ctrl', 'control char')) as v(n, label);
select throws_ok(format('select public.agent_create(%L, null)', pg_temp.u(8)), 'U0003', null, 'rejected name: null');
select throws_ok(format($$select public.agent_create(%L, 'Ok', %L)$$, pg_temp.u(8), v.l), 'U0003', null, 'rejected language: ' || v.l)
from (values ('EN'), ('x'), ('en_US'), (''), ('en-')) as v(l);
select throws_ok(format($$select public.agent_create(%L, 'Ok', 'en', %L)$$, pg_temp.u(8), v.k), 'U0003', null, 'rejected avatar key: ' || v.k)
from (values ('Bad Key'), ('../x'), (repeat('a', 65))) as v(k);
select throws_ok($$select public.agent_create('00000000-0000-4000-8000-00000000dead', 'Ghost')$$, 'U0002', null, 'an unknown user is rejected');

-- ===== update =====
select lives_ok(format($$select public.agent_update(%L, %L, '  Grandpa Joe  ')$$, pg_temp.u(8), (select id from public.agents where owner_user_id = pg_temp.u(8))), 'rename');
select is((select name from public.agents where owner_user_id = pg_temp.u(8)), 'Grandpa Joe', 'the new name is trimmed and stored');
select lives_ok(format($$select public.agent_update(%L, %L, null, 'calm-2', 'paused')$$, pg_temp.u(8), (select id from public.agents where owner_user_id = pg_temp.u(8))), 'avatar and pause in one call');
select is((select status || '/' || avatar_key from public.agents where owner_user_id = pg_temp.u(8)), 'paused/calm-2', 'both applied');
select lives_ok(format($$select public.agent_update(%L, %L, null, null, 'paused')$$, pg_temp.u(8), (select id from public.agents where owner_user_id = pg_temp.u(8))), 'pausing a paused agent is a harmless no-op');
select lives_ok(format($$select public.agent_update(%L, %L, null, null, 'active')$$, pg_temp.u(8), (select id from public.agents where owner_user_id = pg_temp.u(8))), 'resume');
select throws_ok(format('select public.agent_update(%L, %L)', pg_temp.u(8), (select id from public.agents where owner_user_id = pg_temp.u(8))), 'U0003', null, 'an update with nothing to change is rejected');
select throws_ok(format($$select public.agent_update(%L, %L, null, null, 'deletion_pending')$$, pg_temp.u(8), (select id from public.agents where owner_user_id = pg_temp.u(8))), 'U0003', null, 'deletion cannot be started through update');
select throws_ok(format($$select public.agent_update(%L, %L, %L)$$, pg_temp.u(8), (select id from public.agents where owner_user_id = pg_temp.u(8)), repeat('x', 81)), 'U0003', null, 'an overlong rename is rejected');
select is((select count(*) from public.audit_events where event_type = 'agent.updated' and metadata_safe::text like '%Grandpa%'), 0::bigint, 'audit rows never contain the agent name');

-- ===== not-found is uniform =====
select throws_ok(format($$select public.agent_update(%L, %L, 'Hijack')$$, pg_temp.u(3), (select id from public.agents where owner_user_id = pg_temp.u(8))), 'U0002', 'agent not found', 'updating another user''s agent looks like not found');
select throws_ok(format($$select public.agent_update(%L, %L, 'Hijack')$$, pg_temp.u(3), '00000000-0000-4000-8000-00000000dead'), 'U0002', 'agent not found', 'updating a non-existent agent gives the identical error');
select throws_ok(format($$select public.agent_request_deletion(%L, %L)$$, pg_temp.u(3), (select id from public.agents where owner_user_id = pg_temp.u(8))), 'U0002', 'agent not found', 'requesting deletion of another user''s agent looks like not found');
select is((select name from public.agents where owner_user_id = pg_temp.u(8)), 'Grandpa Joe', 'and the foreign agent was not changed');

-- ===== deletion workflow =====
insert into public.agent_training_jobs (agent_id, owner_user_id, job_type, status, idempotency_key)
  values (tests.a1(), tests.u1(), 'extract', 'queued', 'pending-1'), (tests.a1(), tests.u1(), 'extract', 'processing', 'pending-2');
select lives_ok(format($$select public.agent_request_deletion(%L, %L)$$, tests.u1(), tests.a1()), 'owner requests deletion of a1');
select is((select status from public.agents where id = tests.a1()), 'deletion_pending', 'the agent is deletion_pending');
select ok((select deletion_requested_at is not null from public.agents where id = tests.a1()), 'with a request time');
select is((select count(*) from public.agent_training_jobs where agent_id = tests.a1() and status in ('queued', 'processing')), 0::bigint, 'in-flight jobs are cancelled');
select is((select count(*) from public.agent_media_assets where agent_id = tests.a1() and status <> 'deletion_pending'), 0::bigint, 'files are marked for erasure');
select is((select count(*) from public.agent_media_assets where agent_id = tests.a2() and status = 'deletion_pending'), 0::bigint, 'the owner''s other agent is untouched');
select lives_ok(format($$select public.agent_request_deletion(%L, %L)$$, tests.u1(), tests.a1()), 'requesting again is harmless');
select is((select count(*) from public.audit_events where event_type = 'agent.deletion_requested' and resource_id = tests.a1()), 1::bigint, 'and is audited once');
select throws_ok(format($$select public.agent_update(%L, %L, 'Too late')$$, tests.u1(), tests.a1()), 'U0004', null, 'a deleting agent cannot be edited');

select tests.reset();
select tests.authenticate_as(tests.u1());
select is(tests.visible_for_agents('public.agent_conversations', array[tests.a1()]), 0::bigint, 'the client can no longer see the deleting agent''s data');
select is((select status from public.agents where id = tests.a1()), 'deletion_pending', 'but still sees its status');
select tests.reset();
select tests.become_service();

-- finalize
select throws_ok(format('select public.agent_finalize_deletion(%L)', tests.a2()), 'U0004', null, 'an agent that was not marked for deletion cannot be finalized');
select throws_ok($$select public.agent_finalize_deletion('00000000-0000-4000-8000-00000000dead')$$, 'U0002', null, 'finalizing an unknown agent is not found');
select throws_ok(format('select public.agent_finalize_deletion(%L)', tests.a1()), 'U0005', null, 'finalization is refused while files are not erased');
select is((select count(*) from public.agents where id = tests.a1()), 1::bigint, 'and nothing was deleted');
select tests.reset();
update public.agent_media_assets set status = 'deleted' where agent_id = tests.a1();
select tests.become_service();
select is(tests.rows_for_agent(tests.a2()), 13::bigint, 'a2 has its rows before the finalize');
select lives_ok(format('select public.agent_finalize_deletion(%L)', tests.a1()), 'finalization succeeds once files are erased');
select is(tests.rows_for_agent(tests.a1()), 0::bigint, 'every row of the agent is gone');
select is((select count(*) from public.agents where id = tests.a1()), 0::bigint, 'the agent row is gone');
select is(tests.rows_for_agent(tests.a2()), 13::bigint, 'the owner''s other agent is untouched');
select is(tests.rows_for_agent(tests.b1()), 14::bigint, 'another user''s agent is untouched');
select is((select count(*) from public.audit_events where event_type = 'agent.deleted' and resource_id = tests.a1() and user_id = tests.u1() and agent_id is null), 1::bigint, 'the deletion is recorded without a dangling agent link');
select throws_ok(format('select public.agent_finalize_deletion(%L)', tests.a1()), 'U0002', null, 'finalizing twice is not found');

-- ===== audit privacy =====
select is((select count(*) from public.audit_events where event_type = 'agent.created' and metadata_safe::text ~* '(mum|dad|one|two|three)'), 0::bigint, 'creation audit rows hold no names');

-- ===== misconfiguration is reported, not guessed =====
select tests.reset();
delete from public.plan_limits where plan = 'free';
select tests.become_service();
select throws_ok(format($$select public.agent_create(%L, 'X')$$, pg_temp.u(7)), 'U0006', null, 'a missing plan configuration is a server error, not an unlimited plan');

-- ===== clients cannot call any of it =====
select tests.reset();
select tests.authenticate_as(tests.u1());
select throws_ok(sql, '42501', null, 'authenticated cannot call: ' || left(sql, 28))
from unnest(array[
  $$select public.agent_create(tests.u1(), 'Hack')$$,
  $$select public.agent_update(tests.u1(), tests.a2(), 'Hack')$$,
  $$select public.agent_request_deletion(tests.u1(), tests.a2())$$,
  $$select public.agent_finalize_deletion(tests.a2())$$]) as sql;
select tests.reset();
select tests.become_anon();
select throws_ok(sql, '42501', null, 'anon cannot call: ' || left(sql, 28))
from unnest(array[
  $$select public.agent_create(tests.u1(), 'Hack')$$,
  $$select public.agent_update(tests.u1(), tests.a2(), 'Hack')$$,
  $$select public.agent_request_deletion(tests.u1(), tests.a2())$$,
  $$select public.agent_finalize_deletion(tests.a2())$$]) as sql;

select * from finish();
rollback;
