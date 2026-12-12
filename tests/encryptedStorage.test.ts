import { randomBytes } from 'crypto';
import {
  createEncryptedStorage,
  utf8Decode,
  utf8Encode,
  type KeyValueStore,
} from '@/lib/encryptedStorage';

function memoryStore(): KeyValueStore & { map: Map<string, string> } {
  const map = new Map<string, string>();
  return {
    map,
    getItem: async (k) => map.get(k) ?? null,
    setItem: async (k, v) => void map.set(k, v),
    removeItem: async (k) => void map.delete(k),
  };
}
const rnd = (n: number) => new Uint8Array(randomBytes(n));

function setup() {
  const secrets = memoryStore();
  const data = memoryStore();
  const storage = createEncryptedStorage({ secrets, data, randomBytes: rnd });
  return { secrets, data, storage };
}

describe('createEncryptedStorage', () => {
  it('round-trips values including unicode', async () => {
    const { storage } = setup();
    const value = JSON.stringify({ access_token: 'abc', note: 'नमस्ते 🌿' });
    await storage.setItem('session', value);
    expect(await storage.getItem('session')).toBe(value);
  });

  it('never stores plaintext in the data store or the key in the data store', async () => {
    const { storage, data, secrets } = setup();
    await storage.setItem('session', 'super-secret-token');
    const stored = [...data.map.values()].join('|');
    expect(stored).not.toContain('super-secret-token');
    const key = [...secrets.map.values()][0] as string;
    expect(stored).not.toContain(key);
  });

  it('uses a fresh counter for every write', async () => {
    const { storage, data } = setup();
    await storage.setItem('a', 'same');
    await storage.setItem('b', 'same');
    expect(data.map.get('a')).not.toBe(data.map.get('b'));
  });

  it('returns null for missing items', async () => {
    const { storage } = setup();
    expect(await storage.getItem('nope')).toBeNull();
  });

  it('treats a lost key as signed out and removes the dead payload', async () => {
    const { storage, data, secrets } = setup();
    await storage.setItem('session', 'x');
    secrets.map.clear();
    expect(await storage.getItem('session')).toBeNull();
    expect(data.map.has('session')).toBe(false);
  });

  it('rejects and removes malformed payloads', async () => {
    const { storage, data } = setup();
    await storage.setItem('session', 'x');
    for (const bad of ['garbage', 'v1:zz', 'v1:abcd', 'v2:' + '00'.repeat(20)]) {
      data.map.set('session', bad);
      expect(await storage.getItem('session')).toBeNull();
      expect(data.map.has('session')).toBe(false);
      await storage.setItem('session', 'x');
    }
  });

  it('removes items', async () => {
    const { storage } = setup();
    await storage.setItem('session', 'x');
    await storage.removeItem('session');
    expect(await storage.getItem('session')).toBeNull();
  });

  it('fails closed if the random source returns the wrong length', async () => {
    const storage = createEncryptedStorage({
      secrets: memoryStore(),
      data: memoryStore(),
      randomBytes: () => new Uint8Array(4),
    });
    await expect(storage.setItem('session', 'x')).rejects.toThrow();
  });
});

describe('utf8 helpers', () => {
  it.each(['', 'plain', 'é', 'नमस्ते', '🌿', 'mixed 🌿 text é 漢字', '😀😀'])(
    'round-trips %p and matches TextEncoder',
    (text) => {
      const bytes = utf8Encode(text);
      expect(Array.from(new TextEncoder().encode(text))).toEqual(bytes);
      expect(utf8Decode(bytes)).toBe(text);
    },
  );

  it('replaces lone surrogates like TextEncoder does', () => {
    expect(Array.from(new TextEncoder().encode('a\ud800b'))).toEqual(utf8Encode('a\ud800b'));
  });

  it('decodes malformed bytes to U+FFFD instead of throwing', () => {
    expect(utf8Decode([0xff, 0x41, 0xe2, 0x82])).toBe('\ufffdA\ufffd\ufffd');
  });
});
