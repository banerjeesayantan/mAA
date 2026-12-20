// Deno wiring: builds the real dependencies from the Edge runtime environment.
// SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are provided by the platform to Edge Functions.
// The service-role key stays inside this runtime and is never sent to a client.
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { AgentApiDeps } from './agentApi.ts';

let admin: SupabaseClient | null = null;

function client() {
  if (admin) return admin;
  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) throw new Error('Edge Function environment is not configured.');
  admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return admin;
}

export function runtimeDeps(): AgentApiDeps {
  return {
    async verifyToken(token) {
      const { data, error } = await client().auth.getUser(token);
      return error || !data.user ? null : { userId: data.user.id };
    },
    async rpc(name, args) {
      const { data, error } = await client().rpc(name, args);
      return { data, error: error ? { code: error.code } : null };
    },
    log(entry) {
      // Structured, content-free: event, status and code only.
      console.log(JSON.stringify(entry));
    },
  };
}
