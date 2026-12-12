import { parseConfig, type ConfigResult } from './env';

export type { AppConfig, ConfigIssue, ConfigResult } from './env';

// Expo inlines EXPO_PUBLIC_* only when referenced statically, so each name is spelled out.
// This is the ONLY place in the app allowed to touch process.env.
export const configResult: ConfigResult = parseConfig({
  EXPO_PUBLIC_SUPABASE_URL: process.env.EXPO_PUBLIC_SUPABASE_URL,
  EXPO_PUBLIC_SUPABASE_ANON_KEY: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY,
  EXPO_PUBLIC_APP_ENV: process.env.EXPO_PUBLIC_APP_ENV,
  EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY: process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY,
});
