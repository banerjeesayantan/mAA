-- The agent-private bucket is closed to client roles; only the server (service role) uses it.
begin;
select plan(32);

select tests.create_fixture();

-- ---- bucket configuration ----
select is((select public from storage.buckets where id = 'agent-private'), false, 'the bucket is private');
select is((select file_size_limit from storage.buckets where id = 'agent-private'), 26214400::bigint, 'the bucket enforces a 25 MiB hard ceiling');
select is((select array(select unnest(allowed_mime_types) order by 1) from storage.buckets where id = 'agent-private'),
          array['application/pdf','image/jpeg','image/png','image/webp','text/plain'], 'the bucket allows only the expected MIME types');
select is((select count(*) from storage.buckets where public), 0::bigint, 'no bucket is public');

-- The DB's accepted file types match the bucket's (no drift between the two).
select tests.become_service();
select lives_ok(format($$insert into public.agent_media_assets (agent_id, storage_path, original_filename, mime_type, byte_size, checksum, status) values (%L, %L, 'f', %L, 10, encode(sha256(%L::bytea), 'hex'), 'ready')$$,
                       tests.a2(), tests.u1() || '/' || tests.a2() || '/' || tests.id('mime-' || m, tests.a2()) || '/f.bin', m, m),
                'database accepts bucket MIME type ' || m)
from unnest(array['application/pdf','image/jpeg','image/png','image/webp','text/plain']) m;
select tests.reset();

-- ---- path convention matches Supabase's folder parsing ----
select is((storage.foldername((select storage_path from public.agent_media_assets where id = tests.id('asset', tests.a1()))))[1], tests.u1()::text, 'first folder is the owner id');
select is((storage.foldername((select storage_path from public.agent_media_assets where id = tests.id('asset', tests.a1()))))[2], tests.a1()::text, 'second folder is the agent id');

-- ---- fixture objects (inserted as the table owner) ----
insert into storage.buckets (id, name) values ('other', 'other');
insert into storage.objects (bucket_id, name, owner)
  select 'agent-private', storage_path, tests.u1() from public.agent_media_assets where id = tests.id('asset', tests.a1());
insert into storage.objects (bucket_id, name) values ('other', 'misc/readme.txt');

-- ---- the owner of the path has NO direct access ----
select tests.authenticate_as(tests.u1());
select is((select count(*) from storage.objects where bucket_id = 'agent-private'), 0::bigint, 'owner cannot list or read their own object directly');
select is((select count(*) from storage.objects), 0::bigint, 'owner sees no storage objects at all');
select throws_ok(format($$insert into storage.objects (bucket_id, name, owner) values ('agent-private', %L, %L)$$, tests.u1() || '/' || tests.a1() || '/00000000-0000-4000-8000-0000000000d1/new.jpg', tests.u1()),
                 '42501', null, 'owner cannot upload directly');
select is(tests.affected_rows($$update storage.objects set name = name || '-moved' where bucket_id = 'agent-private'$$), 0::bigint, 'owner cannot rename or move objects');
select is(tests.affected_rows($$delete from storage.objects where bucket_id = 'agent-private'$$), 0::bigint, 'owner cannot delete objects');

-- ---- another user and anon ----
select tests.reset();
select tests.authenticate_as(tests.u2());
select is((select count(*) from storage.objects where bucket_id = 'agent-private'), 0::bigint, 'another user cannot see the object');
select throws_ok(format($$insert into storage.objects (bucket_id, name, owner) values ('agent-private', %L, %L)$$, tests.u1() || '/' || tests.a1() || '/00000000-0000-4000-8000-0000000000d2/evil.jpg', tests.u2()),
                 '42501', null, 'another user cannot write into the owner''s namespace');
select tests.reset();
select tests.become_anon();
select is((select count(*) from storage.objects), 0::bigint, 'anon sees nothing');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('agent-private', 'x/y/z/f.jpg')$$, '42501', null, 'anon cannot upload');
select tests.reset();

-- ---- nothing the clients tried changed the data ----
select is((select count(*) from storage.objects where bucket_id = 'agent-private'), 1::bigint, 'the object still exists');
select is((select name from storage.objects where bucket_id = 'agent-private'), (select storage_path from public.agent_media_assets where id = tests.id('asset', tests.a1())), 'and was not renamed');

-- ---- the server can use it ----
select tests.become_service();
select is((select count(*) from storage.objects where bucket_id = 'agent-private'), 1::bigint, 'service role can read the bucket');
select lives_ok(format($$insert into storage.objects (bucket_id, name, owner) values ('agent-private', %L, %L)$$, tests.u1() || '/' || tests.a1() || '/00000000-0000-4000-8000-0000000000d3/server.jpg', tests.u1()), 'service role can write to the bucket');
select tests.reset();

-- ---- tripwire: a careless permissive policy must not open the bucket ----
create policy tmp_open on storage.objects for all to authenticated using (true) with check (true);
select tests.authenticate_as(tests.u1());
select is((select count(*) from storage.objects where bucket_id = 'agent-private'), 0::bigint, 'with a broad permissive policy added, agent-private stays closed (read)');
select is((select count(*) from storage.objects where bucket_id = 'other'), 1::bigint, 'the permissive policy does work for other buckets (so the test is meaningful)');
select throws_ok(format($$insert into storage.objects (bucket_id, name, owner) values ('agent-private', %L, %L)$$, tests.u1() || '/' || tests.a1() || '/00000000-0000-4000-8000-0000000000d4/x.jpg', tests.u1()),
                 '42501', null, 'with a broad permissive policy added, agent-private stays closed (write)');
select is(tests.affected_rows($$delete from storage.objects where bucket_id = 'agent-private'$$), 0::bigint, 'with a broad permissive policy added, agent-private stays closed (delete)');
select lives_ok($$insert into storage.objects (bucket_id, name, owner) values ('other', 'misc/new.txt', null)$$, 'other buckets are still writable under the broad policy');
select tests.reset();
select tests.become_anon();
select is((select count(*) from storage.objects), 0::bigint, 'the authenticated-only policy does not leak to anon');
select tests.reset();

-- ---- the restrictive policy itself ----
select policies_are('storage', 'objects', array['agent-private: server only', 'tmp_open'], 'storage.objects has exactly the expected policies (plus the temporary test policy)');
select is((select permissive from pg_policies where schemaname = 'storage' and policyname = 'agent-private: server only'), 'RESTRICTIVE', 'the bucket policy is restrictive');

select * from finish();
rollback;
