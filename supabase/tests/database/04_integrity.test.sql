-- Server-side integrity: even the service role cannot create cross-agent links, re-point
-- ownership, store unsafe files, or publish an inconsistent knowledge version.
begin;
select plan(101);

select tests.create_fixture();

-- ============ defaults created by triggers (run as table owner) ============
insert into auth.users (id, email) values ('aaaaaaaa-0000-4000-8000-000000000003', 'u3@example.test');
select is((select count(*) from public.profiles where id = 'aaaaaaaa-0000-4000-8000-000000000003'), 1::bigint,
          'signing up creates a profile automatically');

insert into public.agents (id, owner_user_id, name) values ('a3000000-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000003', 'New agent');
select is((select count(*) from public.agent_settings where agent_id = 'a3000000-0000-4000-8000-000000000001'), 1::bigint, 'a new agent gets a settings row');
select is((select language_code from public.agent_settings where agent_id = 'a3000000-0000-4000-8000-000000000001'), 'en', 'with the default language');
select is((select audience || '/' || safety_level from public.guardian_settings where agent_id = 'a3000000-0000-4000-8000-000000000001'),
          'adult/strict', 'a new agent gets strict guardian defaults');
select is((select count(*) from public.agent_permissions where agent_id = 'a3000000-0000-4000-8000-000000000001'), 0::bigint,
          'a new agent has no permissions granted (default deny)');

update public.agents set name = 'Renamed' where id = tests.a1();
select is((select updated_at > created_at from public.agents where id = tests.a1()), true, 'updated_at is maintained by the database');

-- ============ from here on: the service role ============
select tests.become_service();

select lives_ok(format($$insert into public.agent_conversations (agent_id, title) values (%L, 'ok')$$, tests.a1()), 'service role can write normally (positive control)');

-- ---- composite foreign keys: no cross-agent references ----
select throws_ok(format($$insert into public.agent_messages (agent_id, conversation_id, role, content) values (%L, %L, 'user', 'x')$$, tests.a1(), tests.id('conversation', tests.b1())),
  '23503', null, 'message cannot point at another agent''s conversation');
select throws_ok(format($$insert into public.agent_training_jobs (agent_id, owner_user_id, media_asset_id, job_type, idempotency_key) values (%L, %L, %L, 'extract', 'k1')$$, tests.a1(), tests.u1(), tests.id('asset', tests.b1())),
  '23503', null, 'job cannot reference another agent''s file');
select throws_ok(format($$insert into public.agent_training_jobs (agent_id, owner_user_id, job_type, idempotency_key) values (%L, %L, 'extract', 'k2')$$, tests.a1(), tests.u2()),
  '23503', null, 'job owner must match the agent''s owner');
select throws_ok(format($$insert into public.agent_memory_sources (agent_id, memory_id, source_kind) values (%L, %L, 'user_entry')$$, tests.a1(), tests.id('memory', tests.b1())),
  '23503', null, 'memory source cannot link another agent''s memory');
select throws_ok(format($$insert into public.agent_memory_sources (agent_id, memory_id, source_kind, source_asset_id) values (%L, %L, 'media_asset', %L)$$, tests.a1(), tests.id('memory', tests.a1()), tests.id('asset', tests.b1())),
  '23503', null, 'memory source cannot cite another agent''s file');
select throws_ok(format($$insert into public.agent_memory_sources (agent_id, memory_id, source_kind, source_message_id) values (%L, %L, 'conversation', %L)$$, tests.a1(), tests.id('memory', tests.a1()), tests.id('message', tests.b1())),
  '23503', null, 'memory source cannot cite another agent''s message');
select throws_ok(format($$insert into public.agent_memory_sources (agent_id, memory_id, source_kind) values (%L, %L, 'media_asset')$$, tests.a1(), tests.id('memory', tests.a1())),
  '23514', null, 'a media_asset source must name its file');
select throws_ok(format($$insert into public.agent_memory_embeddings (agent_id, memory_id, embedding, embedding_model, embedding_dims) values (%L, %L, '[1,2,3]', 'm', 3)$$, tests.a1(), tests.id('memory', tests.b1())),
  '23503', null, 'embedding cannot attach to another agent''s memory');
select throws_ok(format($$insert into public.agent_training_results (agent_id, job_id, result_kind) values (%L, %L, 'ocr')$$, tests.a1(), tests.id('job', tests.b1())),
  '23503', null, 'training result cannot attach to another agent''s job');
select throws_ok(format($$insert into public.consent_records (user_id, agent_id, consent_type, status, policy_version) values (%L, %L, 'likeness', 'granted', 'v1')$$, tests.u1(), tests.b1()),
  '23503', null, 'consent cannot reference an agent the user does not own');
select throws_ok(format($$insert into public.guardian_settings (agent_id) values (%L)$$, '00000000-0000-4000-8000-00000000dead'), '23503', null, 'guardian settings need a real agent');

-- ---- ownership keys are immutable, even for the service role ----
select throws_ok(format('update public.%I set %s where %s', v.tbl, v.setc, v.wherec), '23514', null, 'immutable: ' || v.tbl || ' ' || v.setc)
from (values
  ('agent_messages', format('agent_id = %L', tests.b1()), format('id = %L', tests.id('message', tests.a1()))),
  ('agent_messages', format('conversation_id = %L', tests.id('conversation', tests.a2())), format('id = %L', tests.id('message', tests.a1()))),
  ('agents', format('owner_user_id = %L', tests.u2()), format('id = %L', tests.a1())),
  ('agent_media_assets', format($$storage_path = '%s/%s/00000000-0000-4000-8000-0000000000aa/other.jpg'$$, tests.u1(), tests.a1()), format('id = %L', tests.id('asset', tests.a1()))),
  ('agent_memories', format('agent_id = %L', tests.b1()), format('id = %L', tests.id('memory', tests.a1()))),
  ('agent_memory_embeddings', format('agent_id = %L', tests.b1()), format('id = %L', tests.id('embedding', tests.a1()))),
  ('agent_memory_sources', format('agent_id = %L', tests.b1()), format('id = %L', tests.id('source', tests.a1()))),
  ('agent_training_jobs', format('owner_user_id = %L', tests.u2()), format('id = %L', tests.id('job', tests.a1()))),
  ('agent_training_results', format('agent_id = %L', tests.b1()), format('id = %L', tests.id('result', tests.a1()))),
  ('agent_settings', format('agent_id = %L', tests.b1()), format('agent_id = %L', tests.a1())),
  ('agent_permissions', $$permission_key = 'camera'$$, format('agent_id = %L', tests.a1())),
  ('guardian_settings', format('agent_id = %L', tests.b1()), format('agent_id = %L', tests.a1())),
  ('agent_conversations', format('agent_id = %L', tests.b1()), format('id = %L', tests.id('conversation', tests.a1()))),
  ('agent_knowledge_versions', format('agent_id = %L', tests.b1()), format('id = %L', tests.id('version', tests.a1()))),
  ('profiles', format('id = %L', tests.u2()), format('id = %L', tests.u1())),
  ('consent_records', format('user_id = %L', tests.u2()), format('user_id = %L', tests.u1())),
  ('subscriptions', format('user_id = %L', tests.u2()), format('user_id = %L', tests.u1())),
  ('usage_counters', format('user_id = %L', tests.u2()), format('user_id = %L', tests.u1()))
) as v(tbl, setc, wherec);

-- ---- media records: safe paths, types, sizes, checksums ----
create temp table m_ins (label text, path text, mime text, size int, checksum text, code text);
insert into m_ins values
  ('wrong owner prefix', tests.u2() || '/' || tests.a1() || '/00000000-0000-4000-8000-0000000000b1/f.jpg', 'image/jpeg', 10, repeat('1', 64), '23514'),
  ('wrong agent segment', tests.u1() || '/' || tests.b1() || '/00000000-0000-4000-8000-0000000000b2/f.jpg', 'image/jpeg', 10, repeat('2', 64), '23514'),
  ('path traversal', tests.u1() || '/' || tests.a1() || '/00000000-0000-4000-8000-0000000000b3/../../x', 'image/jpeg', 10, repeat('3', 64), '23514'),
  ('hidden filename', tests.u1() || '/' || tests.a1() || '/00000000-0000-4000-8000-0000000000b4/.hidden', 'image/jpeg', 10, repeat('4', 64), '23514'),
  ('overlong filename', tests.u1() || '/' || tests.a1() || '/00000000-0000-4000-8000-0000000000b5/' || repeat('a', 129), 'image/jpeg', 10, repeat('5', 64), '23514'),
  ('uppercase uuid', upper(tests.u1()::text) || '/' || tests.a1() || '/00000000-0000-4000-8000-0000000000b6/f.jpg', 'image/jpeg', 10, repeat('6', 64), '23514'),
  ('empty filename', tests.u1() || '/' || tests.a1() || '/00000000-0000-4000-8000-0000000000b7/', 'image/jpeg', 10, repeat('7', 64), '23514'),
  ('html upload', tests.u1() || '/' || tests.a1() || '/00000000-0000-4000-8000-0000000000b8/f.html', 'text/html', 10, repeat('8', 64), '23514'),
  ('svg upload', tests.u1() || '/' || tests.a1() || '/00000000-0000-4000-8000-0000000000b9/f.svg', 'image/svg+xml', 10, repeat('9', 64), '23514'),
  ('executable upload', tests.u1() || '/' || tests.a1() || '/00000000-0000-4000-8000-0000000000ba/f.exe', 'application/x-msdownload', 10, repeat('a', 64), '23514'),
  ('zero size', tests.u1() || '/' || tests.a1() || '/00000000-0000-4000-8000-0000000000bb/f.jpg', 'image/jpeg', 0, repeat('b', 64), '23514'),
  ('over size cap', tests.u1() || '/' || tests.a1() || '/00000000-0000-4000-8000-0000000000bc/f.jpg', 'image/jpeg', 26214401, repeat('c', 64), '23514'),
  ('short checksum', tests.u1() || '/' || tests.a1() || '/00000000-0000-4000-8000-0000000000bd/f.jpg', 'image/jpeg', 10, 'abc123', '23514'),
  ('uppercase checksum', tests.u1() || '/' || tests.a1() || '/00000000-0000-4000-8000-0000000000be/f.jpg', 'image/jpeg', 10, repeat('A', 64), '23514'),
  ('duplicate checksum, same agent', tests.u1() || '/' || tests.a1() || '/00000000-0000-4000-8000-0000000000bf/f.jpg', 'image/jpeg', 10, encode(sha256(tests.a1()::text::bytea), 'hex'), '23505'),
  ('duplicate path', (select storage_path from public.agent_media_assets where id = tests.id('asset', tests.a1())), 'image/jpeg', 10, repeat('d', 64), '23505');
grant select on m_ins to service_role;
select throws_ok(format($$insert into public.agent_media_assets (agent_id, storage_path, original_filename, mime_type, byte_size, checksum, status) values (%L, %L, 'f', %L, %s, %L, 'ready')$$,
                        tests.a1(), path, mime, size, checksum), code, null, 'media rejected: ' || label)
from m_ins;

select lives_ok(format($$insert into public.agent_media_assets (agent_id, storage_path, original_filename, mime_type, byte_size, checksum, status) values (%L, %L, 'ok.jpg', 'image/jpeg', 26214400, repeat('e', 64), 'ready')$$,
                       tests.a1(), tests.u1() || '/' || tests.a1() || '/00000000-0000-4000-8000-0000000000c1/ok.jpg'), 'a valid file at the maximum size is accepted');
select lives_ok(format($$insert into public.agent_media_assets (agent_id, storage_path, original_filename, mime_type, byte_size, checksum, status) values (%L, %L, 'same.jpg', 'image/jpeg', 10, encode(sha256(%L::bytea), 'hex'), 'ready')$$,
                       tests.a2(), tests.u1() || '/' || tests.a2() || '/00000000-0000-4000-8000-0000000000c2/same.jpg', tests.a1()::text),
          'the same checksum is allowed for a different agent');
update public.agent_media_assets set status = 'deleted' where id = tests.id('asset', tests.a1());
select lives_ok(format($$insert into public.agent_media_assets (agent_id, storage_path, original_filename, mime_type, byte_size, checksum, status) values (%L, %L, 'again.jpg', 'image/jpeg', 10, encode(sha256(%L::bytea), 'hex'), 'ready')$$,
                       tests.a1(), tests.u1() || '/' || tests.a1() || '/00000000-0000-4000-8000-0000000000c3/again.jpg', tests.a1()::text),
          'a file can be re-uploaded after the original was deleted');

-- ---- memories ----
select throws_ok(format($$insert into public.agent_memories (agent_id, memory_type, content, confidence, approval_status) values (%L, 'gossip', 'x', 0.5, 'needs_review')$$, tests.a1()), '23514', null, 'unknown memory type rejected');
select throws_ok(format($$insert into public.agent_memories (agent_id, memory_type, content, confidence, approval_status) values (%L, 'event', '', 0.5, 'needs_review')$$, tests.a1()), '23514', null, 'empty memory rejected');
select throws_ok(format($$insert into public.agent_memories (agent_id, memory_type, content, confidence, approval_status) values (%L, 'event', 'x', 0.5, 'deleted')$$, tests.a1()), '23514', null, 'a deleted memory needs a deletion time');
select throws_ok(format($$insert into public.agent_memories (agent_id, memory_type, content, confidence, approval_status, deleted_at) values (%L, 'event', 'x', 0.5, 'approved', now())$$, tests.a1()), '23514', null, 'a live memory cannot carry a deletion time');
select throws_ok(format($$insert into public.agent_memories (agent_id, memory_type, content, confidence, approval_status) values (%L, 'event', 'x', 1.5, 'needs_review')$$, tests.a1()), '23514', null, 'confidence above 1 rejected');
select throws_ok(format($$insert into public.agent_memories (agent_id, memory_type, content, confidence, approval_status) values (%L, 'event', repeat('x', 8001), 0.5, 'needs_review')$$, tests.a1()), '23514', null, 'oversized memory rejected');
select lives_ok(format($$insert into public.agent_memories (id, agent_id, memory_type, content, confidence, approval_status) values (%L, %L, 'story', 'unreviewed', 0.4, 'needs_review')$$, tests.id('memory-unapproved', tests.a1()), tests.a1()), 'a needs_review memory can be stored');

-- ---- embeddings: model and dimension are data ----
select throws_ok(format($$insert into public.agent_memory_embeddings (agent_id, memory_id, embedding, embedding_model, embedding_dims) values (%L, %L, '[1,2,3]', 'm2', 4)$$, tests.a1(), tests.id('memory', tests.a1())), '23514', null, 'declared dimension must match the vector');
select throws_ok(format($$insert into public.agent_memory_embeddings (agent_id, memory_id, embedding, embedding_model, embedding_dims) values (%L, %L, '[1,2,3]', 'test-model', 3)$$, tests.a1(), tests.id('memory', tests.a1())), '23505', null, 'one embedding per memory and model');
select lives_ok(format($$insert into public.agent_memory_embeddings (agent_id, memory_id, embedding, embedding_model, embedding_dims) values (%L, %L, '[1,2,3,4,5]', 'model-b', 5)$$, tests.a1(), tests.id('memory', tests.a1())), 'a second model with a different dimension can coexist');
select is((select count(*) from public.agent_memory_embeddings where memory_id = tests.id('memory', tests.a1())), 2::bigint, 'both embeddings are stored');

-- ---- knowledge versions: one published, immutable snapshots ----
select throws_ok(format($$insert into public.agent_knowledge_versions (agent_id, version_number, status, published_at) values (%L, 2, 'published', now())$$, tests.a1()), '23505', null, 'only one published version per agent');
select throws_ok(format($$insert into public.agent_knowledge_versions (agent_id, version_number, status, published_at) values (%L, 2, 'building', now())$$, tests.a1()), '23514', null, 'a building version cannot have a publish time');
select throws_ok(format($$insert into public.agent_knowledge_versions (agent_id, version_number, status) values (%L, 2, 'retired')$$, tests.a1()), '23514', null, 'a retired version must have been published');
select throws_ok(format($$insert into public.agent_knowledge_versions (agent_id, version_number, status) values (%L, 0, 'building')$$, tests.a1()), '23514', null, 'version numbers start at 1');
select throws_ok(format($$insert into public.agent_knowledge_versions (agent_id, version_number, status) values (%L, 1, 'building')$$, tests.a1()), '23505', null, 'version numbers are unique per agent');

select lives_ok(format($$insert into public.agent_knowledge_versions (id, agent_id, version_number, status) values (%L, %L, 2, 'building')$$, tests.id('version2', tests.a1()), tests.a1()), 'a new building version can be created');
select throws_ok(format($$insert into public.agent_knowledge_version_memories (version_id, memory_id, agent_id) values (%L, %L, %L)$$, tests.id('version2', tests.a1()), tests.id('memory', tests.b1()), tests.a1()), '23503', null, 'a version cannot include another agent''s memory');
select throws_ok(format($$insert into public.agent_knowledge_version_memories (version_id, memory_id, agent_id) values (%L, %L, %L)$$, tests.id('version', tests.b1()), tests.id('memory', tests.a1()), tests.a1()), '23503', null, 'a memory cannot join another agent''s version');
select throws_ok(format($$insert into public.agent_knowledge_version_memories (version_id, memory_id, agent_id) values (%L, %L, %L)$$, tests.id('version2', tests.a1()), tests.id('memory-unapproved', tests.a1()), tests.a1()), '23514', null, 'only approved memories can enter a version');
select throws_ok(format($$insert into public.agent_knowledge_version_memories (version_id, memory_id, agent_id) values (%L, %L, %L)$$, tests.id('version', tests.a1()), tests.id('memory', tests.a1()), tests.a1()), '23514', null, 'a published version cannot be modified (insert)');
select lives_ok(format($$insert into public.agent_knowledge_version_memories (version_id, memory_id, agent_id) values (%L, %L, %L)$$, tests.id('version2', tests.a1()), tests.id('memory', tests.a1()), tests.a1()), 'an approved memory can join a building version');
select lives_ok(format($$update public.agent_knowledge_versions set status = 'retired' where id = %L$$, tests.id('version', tests.a1())), 'the old version can be retired');
select lives_ok(format($$update public.agent_knowledge_versions set status = 'published', published_at = now() where id = %L$$, tests.id('version2', tests.a1())), 'the new version can then be published');
select is((select count(*) from public.agent_knowledge_versions where agent_id = tests.a1() and status = 'published'), 1::bigint, 'exactly one version is published');
select is((select version_number from public.agent_knowledge_versions where agent_id = tests.a1() and status = 'published'), 2::bigint, 'and it is the new one');
select throws_ok(format($$update public.agent_knowledge_version_memories set memory_id = memory_id where version_id = %L$$, tests.id('version2', tests.a1())), '23514', null, 'a published version cannot be modified (update)');

-- ---- permissions / guardian vocabulary ----
select throws_ok(format($$insert into public.agent_permissions (agent_id, permission_key, granted) values (%L, 'root_access', true)$$, tests.a1()), '23514', null, 'unknown permission key rejected');
select throws_ok(format($$update public.guardian_settings set audience = 'toddler' where agent_id = %L$$, tests.a1()), '23514', null, 'unknown audience rejected');
select throws_ok(format($$update public.guardian_settings set safety_level = 'off' where agent_id = %L$$, tests.a1()), '23514', null, 'safety cannot be set to an unknown level');

-- ---- agent lifecycle consistency ----
select throws_ok(format($$update public.agents set status = 'deletion_pending' where id = %L$$, tests.a1()), '23514', null, 'deletion_pending needs a request time');
select throws_ok(format($$update public.agents set deletion_requested_at = now() where id = %L$$, tests.a1()), '23514', null, 'an active agent cannot carry a deletion request time');

-- ---- deletion cleanup ----
select lives_ok(format($$delete from public.agent_media_assets where id = %L$$, tests.id('asset', tests.a2())), 'a source file can be deleted');
select is((select count(*) from public.agent_memory_sources where source_asset_id = tests.id('asset', tests.a2())), 0::bigint, 'its memory-source links are removed');
select is((select media_asset_id is null and agent_id = tests.a2() from public.agent_training_jobs where id = tests.id('job', tests.a2())), true, 'the job survives, its file link is cleared and it stays on the same agent');

select lives_ok(format($$delete from public.agent_memories where id = %L$$, tests.id('memory', tests.a2())), 'a memory can be deleted');
select is((select count(*) from public.agent_memory_embeddings where memory_id = tests.id('memory', tests.a2())), 0::bigint, 'its embeddings are removed (not retrievable)');
select is((select count(*) from public.agent_knowledge_version_memories where memory_id = tests.id('memory', tests.a2())), 0::bigint, 'it is removed from knowledge snapshots, even published ones');

select is(tests.rows_for_agent(tests.b2()), 13::bigint, 'b2 has its fixture rows before deletion');
select is(tests.rows_for_agent(tests.b1()), 14::bigint, 'b1 has its fixture rows before deletion');
select lives_ok(format($$delete from public.agents where id = %L$$, tests.b2()), 'an agent can be deleted');
select is(tests.rows_for_agent(tests.b2()), 0::bigint, 'every row of the deleted agent is gone');
select is(tests.rows_for_agent(tests.b1()), 14::bigint, 'the same user''s other agent is untouched');
select is((select count(*) from public.agents where owner_user_id = tests.u2()), 1::bigint, 'the owner still has the other agent');
select is((select count(*) from public.profiles where id = tests.u2()), 1::bigint, 'the profile is not deleted with an agent');
select is((select count(*) from public.subscriptions where user_id = tests.u2()), 1::bigint, 'billing data is not deleted with an agent');

select * from finish();
rollback;
