export type CallbackParse = { kind: 'code'; code: string } | { kind: 'error' } | { kind: 'empty' };

type Param = string | string[] | undefined;

// PKCE authorization codes are short opaque tokens. Anything else is rejected before it
// reaches the SDK, so arbitrary deep-link content is never passed along.
const CODE = /^[A-Za-z0-9._~-]{8,512}$/;

const first = (v: Param): string | undefined => (Array.isArray(v) ? v[0] : v);

/** Validates deep-link parameters for `familymemory://auth/callback`. Never returns raw error text. */
export function parseAuthCallback(params: Record<string, Param>): CallbackParse {
  if (first(params.error) || first(params.error_code) || first(params.error_description)) {
    return { kind: 'error' };
  }
  const code = first(params.code);
  if (code === undefined) return { kind: 'empty' };
  return CODE.test(code) ? { kind: 'code', code } : { kind: 'error' };
}
