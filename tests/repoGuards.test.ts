import { readdirSync, readFileSync, statSync } from 'fs';
import { join, relative } from 'path';

const root = join(__dirname, '..');

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(p);
  }
  return out;
}

const srcFiles = walk(join(root, 'src'));
const read = (p: string) => readFileSync(p, 'utf8');

describe('repository guards', () => {
  it('finds source files to scan (guards are not vacuous)', () => {
    expect(srcFiles.length).toBeGreaterThan(10);
  });

  it('keeps raw colour values inside src/theme', () => {
    const offenders = [...srcFiles, join(root, 'app.config.ts')]
      .filter((f) => !relative(root, f).startsWith(join('src', 'theme')))
      .filter((f) => /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/.test(read(f)))
      .map((f) => relative(root, f));
    expect(offenders).toEqual([]);
  });

  it('never references server-only secret names in app code', () => {
    const forbidden = [
      'SUPABASE_SERVICE_ROLE_KEY',
      'AI_PROVIDER_API_KEY',
      'REVENUECAT_WEBHOOK',
      'AI_PROVIDER_BASE_URL',
    ];
    const offenders = [...srcFiles, join(root, 'app.config.ts')]
      .filter((f) => forbidden.some((name) => read(f).includes(name)))
      .map((f) => relative(root, f));
    expect(offenders).toEqual([]);
  });

  it('accesses process.env only inside src/config', () => {
    const offenders = srcFiles
      .filter((f) => !relative(root, f).startsWith(join('src', 'config')))
      .filter((f) => /process\.env/.test(read(f)))
      .map((f) => relative(root, f));
    expect(offenders).toEqual([]);
  });

  it('keeps server secrets out of the client .env.example', () => {
    const client = read(join(root, '.env.example'));
    const names = client
      .split('\n')
      .filter((l) => /^[A-Z0-9_]+=/.test(l))
      .map((l) => l.split('=')[0] as string);
    expect(names.length).toBeGreaterThan(0);
    for (const n of names) expect(n.startsWith('EXPO_PUBLIC_')).toBe(true);
    const server = read(join(root, 'supabase', 'functions', '.env.example'));
    expect(server).toContain('SUPABASE_SERVICE_ROLE_KEY=');
    const serverNames = server
      .split('\n')
      .filter((l) => /^[A-Z0-9_]+=/.test(l))
      .map((l) => l.split('=')[0] as string);
    for (const n of serverNames) expect(n.startsWith('EXPO_PUBLIC_')).toBe(false);
  });

  it('ignores real env files and signing material in git', () => {
    const ignore = read(join(root, '.gitignore'));
    for (const entry of ['.env', '.env.*', '!.env.example', '*.keystore', '*.jks']) {
      expect(ignore.split('\n')).toContain(entry);
    }
  });

  it('blocks microphone and camera permissions at the manifest level', () => {
    const cfg = read(join(root, 'app.config.ts'));
    expect(cfg).toContain('android.permission.RECORD_AUDIO');
    expect(cfg).toContain('android.permission.CAMERA');
  });

  it('never logs from app code (auth objects and tokens must not reach logs)', () => {
    const offenders = srcFiles
      .filter((f) => /\bconsole\.(log|info|debug|warn|error|trace)\b/.test(read(f)))
      .map((f) => relative(root, f));
    expect(offenders).toEqual([]);
  });

  it('creates the Supabase client in exactly one module', () => {
    const offenders = srcFiles
      .filter(
        (f) =>
          /\bcreateClient\s*\(/.test(read(f)) &&
          relative(root, f) !== join('src', 'lib', 'supabase.ts'),
      )
      .map((f) => relative(root, f));
    expect(offenders).toEqual([]);
  });

  it('keeps the privileged-key detector but never a service-role key in app code', () => {
    const offenders = srcFiles
      .filter(
        (f) =>
          /service_role/.test(read(f)) && relative(root, f) !== join('src', 'config', 'env.ts'),
      )
      .map((f) => relative(root, f));
    expect(offenders).toEqual([]);
  });

  it('disables Android backup so session files are never copied off the device', () => {
    expect(read(join(root, 'app.config.ts'))).toContain('allowBackup: false');
  });

  it('does not request audio or camera at runtime in phase 1', () => {
    const offenders = srcFiles
      .filter((f) => /expo-camera|expo-av|expo-audio|requestPermissionsAsync/.test(read(f)))
      .map((f) => relative(root, f));
    expect(offenders).toEqual([]);
  });
});
