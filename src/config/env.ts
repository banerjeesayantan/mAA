import { z } from 'zod';

export const APP_ENVS = ['development', 'staging', 'production'] as const;
export type AppEnv = (typeof APP_ENVS)[number];

/** Raw values as read from the bundler. Empty / whitespace-only values count as missing. */
export type RawEnv = Record<string, string | undefined>;

export interface AppConfig {
  appEnv: AppEnv;
  supabaseUrl: string;
  supabaseAnonKey: string;
  revenueCatAndroidApiKey: string | undefined;
}

/** Never contains values, so it is safe to render or log. */
export interface ConfigIssue {
  variable: string;
  problem: string;
}

export type ConfigResult = { ok: true; config: AppConfig } | { ok: false; issues: ConfigIssue[] };

// Hosts where plain http is tolerated in development only (local Supabase, Android emulator).
const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '10.0.2.2']);

function base64UrlDecode(input: string): string | null {
  try {
    const padded = input
      .replace(/-/g, '+')
      .replace(/_/g, '/')
      .padEnd(Math.ceil(input.length / 4) * 4, '=');
    if (typeof atob !== 'function') return null;
    return atob(padded);
  } catch {
    return null;
  }
}

/**
 * True when the key is a privileged Supabase key that must never ship in a client bundle:
 * a new-style secret key (`sb_secret_...`) or a legacy JWT whose role is `service_role`.
 */
export function isPrivilegedSupabaseKey(key: string): boolean {
  if (key.startsWith('sb_secret_')) return true;
  const parts = key.split('.');
  if (parts.length !== 3 || !parts[1]) return false;
  const json = base64UrlDecode(parts[1]);
  if (!json) return false;
  try {
    const payload: unknown = JSON.parse(json);
    return (
      typeof payload === 'object' &&
      payload !== null &&
      (payload as { role?: unknown }).role === 'service_role'
    );
  } catch {
    return false;
  }
}

const present = (v: string | undefined): string | undefined => {
  const t = v?.trim();
  return t ? t : undefined;
};

const schema = z
  .object({
    EXPO_PUBLIC_SUPABASE_URL: z.string({ error: 'is required' }),
    EXPO_PUBLIC_SUPABASE_ANON_KEY: z.string({ error: 'is required' }),
    EXPO_PUBLIC_APP_ENV: z.enum(APP_ENVS, { error: 'must be development, staging or production' }),
    EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY: z.string().optional(),
  })
  .superRefine((env, ctx) => {
    let url: URL | null = null;
    try {
      url = new URL(env.EXPO_PUBLIC_SUPABASE_URL);
    } catch {
      ctx.addIssue({
        code: 'custom',
        path: ['EXPO_PUBLIC_SUPABASE_URL'],
        message: 'is not a valid URL',
      });
    }
    if (url) {
      const isHttps = url.protocol === 'https:';
      const isLocalDevHttp =
        url.protocol === 'http:' &&
        env.EXPO_PUBLIC_APP_ENV === 'development' &&
        LOCAL_HOSTS.has(url.hostname);
      if (!isHttps && !isLocalDevHttp) {
        ctx.addIssue({
          code: 'custom',
          path: ['EXPO_PUBLIC_SUPABASE_URL'],
          message: 'must use https (http is allowed only for localhost in development)',
        });
      }
    }
    if (isPrivilegedSupabaseKey(env.EXPO_PUBLIC_SUPABASE_ANON_KEY)) {
      ctx.addIssue({
        code: 'custom',
        path: ['EXPO_PUBLIC_SUPABASE_ANON_KEY'],
        message: 'is a privileged (service-role/secret) key and must never be used in the app',
      });
    }
  });

/** Validate raw environment values. Issues never echo the supplied values. */
export function parseConfig(raw: RawEnv): ConfigResult {
  const parsed = schema.safeParse({
    EXPO_PUBLIC_SUPABASE_URL: present(raw.EXPO_PUBLIC_SUPABASE_URL),
    EXPO_PUBLIC_SUPABASE_ANON_KEY: present(raw.EXPO_PUBLIC_SUPABASE_ANON_KEY),
    EXPO_PUBLIC_APP_ENV: present(raw.EXPO_PUBLIC_APP_ENV),
    EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY: present(raw.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY),
  });
  if (!parsed.success) {
    return {
      ok: false,
      issues: parsed.error.issues.map((i) => ({
        variable: String(i.path[0] ?? 'configuration'),
        problem: i.message,
      })),
    };
  }
  const e = parsed.data;
  return {
    ok: true,
    config: {
      appEnv: e.EXPO_PUBLIC_APP_ENV,
      supabaseUrl: e.EXPO_PUBLIC_SUPABASE_URL,
      supabaseAnonKey: e.EXPO_PUBLIC_SUPABASE_ANON_KEY,
      revenueCatAndroidApiKey: e.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY,
    },
  };
}
