import { readFileSync } from 'fs';
import { join } from 'path';
import { APP_SCHEME, getAuthRedirectUrl } from '@/features/auth/redirect';

describe('auth redirect URL', () => {
  it('is the fixed deep link that must be allow-listed in Supabase', () => {
    expect(getAuthRedirectUrl()).toBe('familymemory://auth/callback');
  });
  it('uses the same scheme as the app config', () => {
    const cfg = readFileSync(join(__dirname, '../../app.config.ts'), 'utf8');
    expect(cfg).toContain(`scheme: '${APP_SCHEME}'`);
  });
  it('points at a route that exists', () => {
    const path = join(__dirname, '../../src/app/auth/callback.tsx');
    expect(() => readFileSync(path, 'utf8')).not.toThrow();
  });
});
