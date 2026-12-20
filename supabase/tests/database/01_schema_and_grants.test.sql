-- Structural security guarantees: RLS everywhere, minimal grants, locked-down functions.
begin;
select plan(77);

-- Every table that exists in `public`, so a new table without RLS/policy review fails here.
select tables_are('public', array[
  'profiles','agents','agent_settings','agent_conversations','agent_messages','agent_media_assets',
  'agent_training_jobs','agent_training_results','agent_memories','agent_memory_sources',
  'agent_memory_embeddings','agent_knowledge_versions','agent_knowledge_version_memories',
  'agent_permissions','guardian_settings','subscriptions','subscription_events','usage_counters',
  'consent_records','audit_events','plan_limits'], 'public contains exactly the expected tables');

select is((select count(*) from pg_class c where c.relnamespace = 'public'::regnamespace
           and c.relkind in ('r','p') and not c.relrowsecurity), 0::bigint,
          'row level security is enabled on every public table');

select functions_are('public', array['agent_create','agent_update','agent_request_deletion','agent_finalize_deletion'],
  'public contains only the reviewed service-only lifecycle functions');
select is((select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
           and (has_function_privilege('anon', p.oid, 'EXECUTE') or has_function_privilege('authenticated', p.oid, 'EXECUTE'))),
          0::bigint, 'no client role can execute any public function');
select is((select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
           and has_function_privilege('service_role', p.oid, 'EXECUTE')),
          4::bigint, 'service_role can execute all four lifecycle functions');
select is((select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and not p.prosecdef),
          0::bigint, 'every public function is SECURITY DEFINER with a fixed search_path');
select is((select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace
           and not ('search_path=""' = any (coalesce(p.proconfig, '{}')))), 0::bigint,
          'every public function pins an empty search_path');
select is((select n.nspname::text from pg_extension e join pg_namespace n on n.oid = e.extnamespace where e.extname = 'vector'),
          'extensions', 'pgvector lives outside public');
select is((select n.nspname::text from pg_extension e join pg_namespace n on n.oid = e.extnamespace where e.extname = 'pgcrypto'),
          'extensions', 'pgcrypto lives outside public');

-- anon: nothing at all.
select is((select count(*) from pg_class c cross join (values ('SELECT'),('INSERT'),('UPDATE'),('DELETE'),('TRUNCATE'),('REFERENCES'),('TRIGGER')) p(priv)
           where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and has_table_privilege('anon', c.oid, p.priv)),
          0::bigint, 'anon holds no table privileges');
select is((select count(*) from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
           and has_any_column_privilege('anon', c.oid, 'SELECT,INSERT,UPDATE,REFERENCES')),
          0::bigint, 'anon holds no column privileges');

-- authenticated: SELECT on 12 tables, nothing else at table level.
select is((select coalesce(array_agg(c.relname::text || ':' || p.priv order by c.relname, p.priv), '{}')
           from pg_class c cross join (values ('SELECT'),('INSERT'),('UPDATE'),('DELETE'),('TRUNCATE'),('REFERENCES'),('TRIGGER')) p(priv)
           where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and has_table_privilege('authenticated', c.oid, p.priv)),
          array['agent_conversations:SELECT','agent_knowledge_versions:SELECT','agent_media_assets:SELECT',
                'agent_memories:SELECT','agent_memory_sources:SELECT','agent_messages:SELECT','agent_permissions:SELECT',
                'agent_settings:SELECT','agent_training_jobs:SELECT','agents:SELECT','guardian_settings:SELECT','profiles:SELECT'],
          'authenticated has table-level SELECT on exactly the 12 client-readable tables and nothing else');

select is((select coalesce(array_agg(c.relname::text || '.' || a.attname::text order by c.relname, a.attname), '{}')
           from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
           where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
             and has_column_privilege('authenticated', c.oid, a.attnum, 'UPDATE')),
          array['agent_settings.language_code','agent_settings.persona_config','agent_settings.voice_config','profiles.display_name'],
          'the only client-writable columns are language, persona, voice and display name');

select is((select count(*) from pg_class c join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
           where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
             and has_column_privilege('authenticated', c.oid, a.attnum, 'INSERT')),
          0::bigint, 'authenticated can insert into no column of any table');

select is(has_any_column_privilege('authenticated', ('public.' || t)::regclass, 'SELECT'), false,
          t || ' is server-only (no client SELECT)')
from unnest(array['agent_memory_embeddings','agent_training_results','agent_knowledge_version_memories',
                  'subscriptions','subscription_events','usage_counters','consent_records','audit_events','plan_limits']) t;

select is((select count(*) from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'
           and not has_table_privilege('service_role', c.oid, 'SELECT,INSERT,UPDATE,DELETE')),
          0::bigint, 'service_role keeps full access to every table');

-- Future tables must not be auto-granted to API roles.
create table public.zz_probe (id int);
select is(has_table_privilege('authenticated', 'public.zz_probe', 'SELECT'), false, 'new tables are not auto-granted to authenticated');
select is(has_table_privilege('anon', 'public.zz_probe', 'SELECT'), false, 'new tables are not auto-granted to anon');
select is(has_table_privilege('service_role', 'public.zz_probe', 'SELECT'), true, 'new tables stay accessible to service_role');

-- Private helpers: only owns_agent is callable, and only by authenticated.
select is(has_function_privilege('authenticated', 'private.owns_agent(uuid)', 'EXECUTE'), true, 'authenticated can execute owns_agent (needed by policies)');
select is(has_function_privilege('anon', 'private.owns_agent(uuid)', 'EXECUTE'), false, 'anon cannot execute owns_agent');
select is(has_function_privilege(r, f, 'EXECUTE'), false, r || ' cannot execute ' || f)
from unnest(array['anon','authenticated']) r
cross join unnest(array['private.touch_updated_at()','private.forbid_column_change()','private.check_media_path()',
                        'private.guard_version_memories()','private.init_agent_defaults()','private.handle_new_user()',
                        'private.plan_for_user(uuid)','private.clean_agent_name(text)','private.check_language(text)','private.check_avatar_key(text)']) f;

-- Policy inventory: exact set per table, all TO authenticated, none unconditional.
select is((select coalesce(array_agg(policyname::text order by policyname), '{}') from pg_policies
           where schemaname = 'public' and tablename = v.tbl), v.expected, v.tbl || ' has exactly the expected policies')
from (values
  ('profiles', array['profiles: owner can read','profiles: owner can update']),
  ('agents', array['agents: owner can read']),
  ('agent_settings', array['agent_settings: owner can read','agent_settings: owner can update']),
  ('agent_conversations', array['conversations: owner can read']),
  ('agent_messages', array['messages: owner can read']),
  ('agent_media_assets', array['media: owner can read']),
  ('agent_training_jobs', array['training_jobs: owner can read']),
  ('agent_memories', array['memories: owner can read']),
  ('agent_memory_sources', array['memory_sources: owner can read']),
  ('agent_knowledge_versions', array['knowledge_versions: owner can read']),
  ('agent_permissions', array['permissions: owner can read']),
  ('guardian_settings', array['guardian_settings: owner can read']),
  ('agent_memory_embeddings', array[]::text[]),
  ('agent_training_results', array[]::text[]),
  ('agent_knowledge_version_memories', array[]::text[]),
  ('subscriptions', array[]::text[]),
  ('subscription_events', array[]::text[]),
  ('usage_counters', array[]::text[]),
  ('consent_records', array[]::text[]),
  ('audit_events', array[]::text[]),
  ('plan_limits', array[]::text[])
) as v(tbl, expected);

select is((select count(*) from pg_policies where schemaname = 'public' and roles <> array['authenticated']::name[]),
          0::bigint, 'every public policy applies to authenticated only');
select is((select count(*) from pg_policies where schemaname = 'public' and (qual = 'true' or with_check = 'true')),
          0::bigint, 'no policy is unconditionally true');

-- Triggers that carry security guarantees.
select has_trigger('public', 'agent_media_assets', 'trg_media_path', 'media path trigger exists');
select has_trigger('public', 'agents', 'trg_agents_init', 'agent defaults trigger exists');
select has_trigger('public', 'agent_knowledge_version_memories', 'trg_guard_version_memories', 'snapshot guard trigger exists');
select has_trigger('auth', 'users', 'on_auth_user_created', 'profile creation trigger exists');
select is((select count(*) from pg_trigger t join pg_class c on c.oid = t.tgrelid
           where c.relnamespace = 'public'::regnamespace and t.tgname = 'trg_immutable_keys'),
          18::bigint, 'ownership-key immutability trigger is installed on 18 tables');

select * from finish();
rollback;
