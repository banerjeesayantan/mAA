import { z } from 'zod';

const uuid = z.uuid();

/** Route params are untrusted input. Returns the id when it is a well-formed UUID, else null. */
export function parseAgentId(value: string | string[] | undefined): string | null {
  if (typeof value !== 'string') return null;
  const parsed = uuid.safeParse(value);
  return parsed.success ? parsed.data : null;
}
