import { isPrivilegedSupabaseKey, parseConfig, type RawEnv } from '@/config/env';

const b64url = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
const jwt = (role: string) =>
  `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url({ role })}.signature`;

const valid: RawEnv = {
  EXPO_PUBLIC_SUPABASE_URL: 'https://abcd.supabase.co',
  EXPO_PUBLIC_SUPABASE_ANON_KEY: jwt('anon'),
  EXPO_PUBLIC_APP_ENV: 'development',
};

describe('parseConfig', () => {
  it('accepts a valid configuration', () => {
    const r = parseConfig(valid);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.config.supabaseUrl).toBe('https://abcd.supabase.co');
      expect(r.config.appEnv).toBe('development');
      expect(r.config.revenueCatAndroidApiKey).toBeUndefined();
    }
  });

  it('accepts a new-style publishable key', () => {
    expect(
      parseConfig({ ...valid, EXPO_PUBLIC_SUPABASE_ANON_KEY: 'sb_publishable_abc123' }).ok,
    ).toBe(true);
  });

  it.each(['EXPO_PUBLIC_SUPABASE_URL', 'EXPO_PUBLIC_SUPABASE_ANON_KEY', 'EXPO_PUBLIC_APP_ENV'])(
    'rejects when %s is missing, empty or whitespace',
    (name) => {
      for (const value of [undefined, '', '   ']) {
        const r = parseConfig({ ...valid, [name]: value });
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.issues.map((i) => i.variable)).toContain(name);
      }
    },
  );

  it('rejects an unknown app environment', () => {
    expect(parseConfig({ ...valid, EXPO_PUBLIC_APP_ENV: 'prod' }).ok).toBe(false);
  });

  it('rejects a malformed URL', () => {
    expect(parseConfig({ ...valid, EXPO_PUBLIC_SUPABASE_URL: 'not a url' }).ok).toBe(false);
  });

  it('rejects remote http in every environment', () => {
    for (const env of ['development', 'staging', 'production']) {
      const r = parseConfig({
        ...valid,
        EXPO_PUBLIC_APP_ENV: env,
        EXPO_PUBLIC_SUPABASE_URL: 'http://abcd.supabase.co',
      });
      expect(r.ok).toBe(false);
    }
  });

  it('allows http for local hosts in development only', () => {
    for (const host of ['localhost', '127.0.0.1', '10.0.2.2']) {
      const url = `http://${host}:54321`;
      expect(parseConfig({ ...valid, EXPO_PUBLIC_SUPABASE_URL: url }).ok).toBe(true);
      expect(
        parseConfig({ ...valid, EXPO_PUBLIC_APP_ENV: 'production', EXPO_PUBLIC_SUPABASE_URL: url })
          .ok,
      ).toBe(false);
      expect(
        parseConfig({ ...valid, EXPO_PUBLIC_APP_ENV: 'staging', EXPO_PUBLIC_SUPABASE_URL: url }).ok,
      ).toBe(false);
    }
  });

  it('rejects a service-role JWT as the client key', () => {
    const r = parseConfig({ ...valid, EXPO_PUBLIC_SUPABASE_ANON_KEY: jwt('service_role') });
    expect(r.ok).toBe(false);
  });

  it('rejects a new-style secret key as the client key', () => {
    expect(parseConfig({ ...valid, EXPO_PUBLIC_SUPABASE_ANON_KEY: 'sb_secret_abc' }).ok).toBe(
      false,
    );
  });

  it('never echoes supplied values in issues', () => {
    const secret = jwt('service_role');
    const r = parseConfig({
      ...valid,
      EXPO_PUBLIC_SUPABASE_ANON_KEY: secret,
      EXPO_PUBLIC_SUPABASE_URL: 'http://evil.example',
    });
    expect(r.ok).toBe(false);
    if (!r.ok) {
      const text = JSON.stringify(r.issues);
      expect(text).not.toContain(secret);
      expect(text).not.toContain('evil.example');
    }
  });
});

describe('isPrivilegedSupabaseKey', () => {
  it('does not flag ordinary strings or malformed JWTs', () => {
    expect(isPrivilegedSupabaseKey('plain')).toBe(false);
    expect(isPrivilegedSupabaseKey('a.b.c')).toBe(false);
    expect(isPrivilegedSupabaseKey(jwt('authenticated'))).toBe(false);
  });
});
