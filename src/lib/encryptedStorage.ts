import * as aesjs from 'aes-js';

/** Minimal async key-value contract shared by SecureStore and AsyncStorage. */
export interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

export interface EncryptedStorageDeps {
  /** Holds the small encryption key (hardware-backed on Android). */
  secrets: KeyValueStore;
  /** Holds the larger encrypted payload (Supabase sessions exceed SecureStore's size limit). */
  data: KeyValueStore;
  randomBytes: (length: number) => Uint8Array;
}

const KEY_NAME = 'fmc.session.key.v1';
const FORMAT = 'v1:';
const HEX = /^[0-9a-f]+$/;

/**
 * UTF-8 helpers. aes-js's own utf8 utilities corrupt characters outside the Basic Multilingual
 * Plane (emoji, some scripts), which would silently invalidate stored sessions. Lone surrogates
 * become U+FFFD, matching TextEncoder.
 */
export function utf8Encode(text: string): number[] {
  const out: number[] = [];
  for (const ch of text) {
    let cp = ch.codePointAt(0) as number;
    if (cp >= 0xd800 && cp <= 0xdfff) cp = 0xfffd;
    if (cp < 0x80) out.push(cp);
    else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 63));
    else if (cp < 0x10000) out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 63), 0x80 | (cp & 63));
    else
      out.push(
        0xf0 | (cp >> 18),
        0x80 | ((cp >> 12) & 63),
        0x80 | ((cp >> 6) & 63),
        0x80 | (cp & 63),
      );
  }
  return out;
}

export function utf8Decode(bytes: ArrayLike<number>): string {
  let out = '';
  let i = 0;
  while (i < bytes.length) {
    const b = bytes[i] as number;
    let cp = 0xfffd;
    let len = 1;
    if (b < 0x80) {
      cp = b;
    } else if (b >= 0xc2 && b < 0xe0) {
      len = 2;
      cp = b & 0x1f;
    } else if (b >= 0xe0 && b < 0xf0) {
      len = 3;
      cp = b & 0x0f;
    } else if (b >= 0xf0 && b < 0xf5) {
      len = 4;
      cp = b & 0x07;
    }
    if (len > 1) {
      let valid = i + len <= bytes.length;
      for (let k = 1; valid && k < len; k++) {
        const c = bytes[i + k] as number;
        if ((c & 0xc0) !== 0x80) valid = false;
        else cp = (cp << 6) | (c & 0x3f);
      }
      if (!valid || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) {
        cp = 0xfffd;
        len = 1;
      }
    }
    out += String.fromCodePoint(cp);
    i += len;
  }
  return out;
}

const toHex = (bytes: Uint8Array): string => aesjs.utils.hex.fromBytes(Array.from(bytes));

/**
 * Session storage for supabase-js: AES-256-CTR with a random per-write counter; the key lives
 * in the secure store, the ciphertext in regular storage.
 *
 * Limits (be honest in reviews): this gives confidentiality at rest only. CTR mode has no
 * integrity check, so tampered data decrypts to garbage and is rejected by the JSON parse in
 * the caller. It does not protect against malware running as the app or a rooted device.
 */
export function createEncryptedStorage(deps: EncryptedStorageDeps): KeyValueStore {
  async function getKey(createIfMissing: boolean): Promise<Uint8Array | null> {
    const existing = await deps.secrets.getItem(KEY_NAME);
    if (existing && existing.length === 64 && HEX.test(existing)) {
      return Uint8Array.from(aesjs.utils.hex.toBytes(existing));
    }
    if (!createIfMissing) return null;
    const key = deps.randomBytes(32);
    if (key.length !== 32) throw new Error('Secure random source returned the wrong length');
    await deps.secrets.setItem(KEY_NAME, toHex(key));
    return key;
  }

  return {
    async getItem(name) {
      const stored = await deps.data.getItem(name);
      if (stored === null) return null;
      const key = await getKey(false);
      if (!key || !stored.startsWith(FORMAT)) {
        // Unreadable (key lost, unknown format): treat as signed out and drop the dead payload.
        await deps.data.removeItem(name);
        return null;
      }
      const body = stored.slice(FORMAT.length);
      if (body.length < 34 || body.length % 2 !== 0 || !HEX.test(body)) {
        await deps.data.removeItem(name);
        return null;
      }
      const bytes = aesjs.utils.hex.toBytes(body);
      const counter = bytes.slice(0, 16);
      const cipher = bytes.slice(16);
      const ctr = new aesjs.ModeOfOperation.ctr(Array.from(key), new aesjs.Counter(counter));
      return utf8Decode(ctr.decrypt(cipher));
    },

    async setItem(name, value) {
      const key = await getKey(true);
      if (!key) throw new Error('Encryption key unavailable');
      const counter = deps.randomBytes(16);
      if (counter.length !== 16) throw new Error('Secure random source returned the wrong length');
      const ctr = new aesjs.ModeOfOperation.ctr(
        Array.from(key),
        new aesjs.Counter(Array.from(counter)),
      );
      const cipher = ctr.encrypt(utf8Encode(value));
      await deps.data.setItem(name, FORMAT + toHex(counter) + aesjs.utils.hex.fromBytes(cipher));
    },

    async removeItem(name) {
      await deps.data.removeItem(name);
    },
  };
}
