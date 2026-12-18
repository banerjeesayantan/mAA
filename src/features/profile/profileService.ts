import type { SupabaseClient } from '@supabase/supabase-js';
import { displayNameSchema } from '@/features/auth/validation';

export type ProfileResult<T = void> =
  { ok: true; value: T } | { ok: false; reason: 'invalid' | 'failed' };

export interface ProfileService {
  getDisplayName(): Promise<ProfileResult<string | null>>;
  updateDisplayName(userId: string, name: string): Promise<ProfileResult>;
}

/**
 * Reads and updates the signed-in user's own profile. Authorization is enforced by RLS (Phase 2):
 * a user can only see and change their own row, and only the display_name column.
 */
export function createProfileService(db: Pick<SupabaseClient, 'from'>): ProfileService {
  return {
    async getDisplayName() {
      try {
        const { data, error } = await db.from('profiles').select('display_name').maybeSingle();
        if (error) return { ok: false, reason: 'failed' };
        return { ok: true, value: (data?.display_name as string | null | undefined) ?? null };
      } catch {
        return { ok: false, reason: 'failed' };
      }
    },

    async updateDisplayName(userId, name) {
      const parsed = displayNameSchema.safeParse(name);
      if (!parsed.success) return { ok: false, reason: 'invalid' };
      try {
        const { error } = await db
          .from('profiles')
          .update({ display_name: parsed.data })
          .eq('id', userId);
        return error ? { ok: false, reason: 'failed' } : { ok: true, value: undefined };
      } catch {
        return { ok: false, reason: 'failed' };
      }
    },
  };
}
