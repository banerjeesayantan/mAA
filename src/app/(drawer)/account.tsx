import { useMemo } from 'react';
import { AccountScreen } from '@/features/profile/AccountScreen';
import { createProfileService } from '@/features/profile/profileService';
import { getSupabase } from '@/lib/supabase';

export default function AccountRoute() {
  const profileService = useMemo(() => createProfileService(getSupabase()), []);
  return <AccountScreen profileService={profileService} />;
}
