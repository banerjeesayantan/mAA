import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { configResult } from '@/config';
import { encryptedSessionStorage } from './sessionStorage';

let client: SupabaseClient | null = null;

/**
 * Lazily creates the single Supabase client using the public URL and anon key only.
 * Authorization is enforced by RLS and Edge Functions, never by this client.
 * Auth flows and foreground token-refresh handling arrive in Phase 3.
 */
export function getSupabase(): SupabaseClient {
  if (client) return client;
  if (!configResult.ok) {
    throw new Error('App configuration is invalid; the Supabase client cannot be created.');
  }
  client = createClient(configResult.config.supabaseUrl, configResult.config.supabaseAnonKey, {
    auth: {
      storage: encryptedSessionStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
      // PKCE: email links carry a one-time code that only this device can redeem.
      flowType: 'pkce',
    },
  });
  return client;
}
