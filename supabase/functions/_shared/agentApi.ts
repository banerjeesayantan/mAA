// Request handling for the agent lifecycle Edge Functions.
//
// Runtime-agnostic on purpose (web-standard Request/Response only, no Deno APIs) so the same
// code is unit-tested under Node/Jest and served by Deno in production.
//
// Rules this file enforces:
//   * the acting user ALWAYS comes from the verified token, never from the request body;
//   * unknown body fields are rejected (strict schemas), so nothing can be smuggled through;
//   * database errors are translated to stable codes; raw messages are never returned or logged;
//   * logs contain event names and status codes only, never names or other content.
import { z } from 'zod';

export interface AgentApiDeps {
  /** Returns the authenticated user for a bearer token, or null if the token is not valid. */
  verifyToken(token: string): Promise<{ userId: string } | null>;
  /** Calls a service-role-only database function. */
  rpc(
    name: string,
    args: Record<string, unknown>,
  ): Promise<{ data: unknown; error: { code?: string } | null }>;
  log(entry: { event: string; status: number; code?: string; userId?: string }): void;
}

const MAX_BODY_BYTES = 4096;
const uuid = z.uuid();

const createSchema = z
  .object({
    name: z.string().max(200),
    language: z.string().max(35).optional(),
    avatarKey: z.string().max(64).optional(),
  })
  .strict();

const updateSchema = z
  .object({
    agentId: z.uuid(),
    name: z.string().max(200).optional(),
    avatarKey: z.string().max(64).optional(),
    status: z.enum(['active', 'paused']).optional(),
  })
  .strict();

const deleteSchema = z.object({ agentId: z.uuid() }).strict();

const DB_ERRORS: Record<string, { status: number; code: string; message: string }> = {
  U0001: {
    status: 409,
    code: 'agent_limit_reached',
    message: 'Your plan does not allow more companions.',
  },
  U0002: { status: 404, code: 'not_found', message: 'Companion not found.' },
  U0003: { status: 400, code: 'invalid_input', message: 'Some of the details are not valid.' },
  U0004: {
    status: 409,
    code: 'agent_unavailable',
    message: 'This companion cannot be changed right now.',
  },
};

function respond(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
}
const fail = (status: number, code: string, message: string) =>
  respond(status, { error: { code, message } });

interface Call {
  fn: string;
  args: Record<string, unknown>;
  success(data: unknown): Response;
}

async function handle<S extends z.ZodType>(
  req: Request,
  deps: AgentApiDeps,
  opts: {
    event: string;
    method: 'POST' | 'PATCH';
    schema: S;
    build: (userId: string, input: z.output<S>) => Call;
  },
): Promise<Response> {
  let userId: string | undefined;
  const done = (res: Response, code?: string) => {
    deps.log({ event: opts.event, status: res.status, code, userId });
    return res;
  };

  try {
    if (req.method !== opts.method)
      return done(fail(405, 'method_not_allowed', 'Method not allowed.'), 'method_not_allowed');

    const header = req.headers.get('authorization') ?? '';
    const match = /^Bearer ([A-Za-z0-9._~+/=-]{10,4096})$/.exec(header);
    if (!match?.[1]) return done(fail(401, 'unauthorized', 'Please sign in.'), 'unauthorized');
    const who = await deps.verifyToken(match[1]);
    if (!who) return done(fail(401, 'unauthorized', 'Please sign in.'), 'unauthorized');
    userId = who.userId;

    if (!(req.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) {
      return done(fail(415, 'unsupported_media_type', 'Send JSON.'), 'unsupported_media_type');
    }
    const text = await req.text();
    if (new TextEncoder().encode(text).byteLength > MAX_BODY_BYTES) {
      return done(fail(413, 'payload_too_large', 'Request is too large.'), 'payload_too_large');
    }
    let json: unknown;
    try {
      json = JSON.parse(text);
    } catch {
      return done(fail(400, 'invalid_input', 'Request is not valid JSON.'), 'invalid_input');
    }
    const parsed = opts.schema.safeParse(json);
    if (!parsed.success)
      return done(
        fail(400, 'invalid_input', 'Some of the details are not valid.'),
        'invalid_input',
      );

    const call = opts.build(who.userId, parsed.data);
    const { data, error } = await deps.rpc(call.fn, call.args);
    if (error) {
      const known =
        error.code && Object.prototype.hasOwnProperty.call(DB_ERRORS, error.code)
          ? DB_ERRORS[error.code]
          : undefined;
      if (known) return done(fail(known.status, known.code, known.message), known.code);
      return done(fail(500, 'internal_error', 'Something went wrong.'), 'internal_error');
    }
    return done(call.success(data));
  } catch {
    return done(fail(500, 'internal_error', 'Something went wrong.'), 'internal_error');
  }
}

/** POST: create a companion. The user id comes from the verified token only. */
export function createAgent(req: Request, deps: AgentApiDeps): Promise<Response> {
  return handle(req, deps, {
    event: 'agents-create',
    method: 'POST',
    schema: createSchema,
    build: (userId, input) => ({
      fn: 'agent_create',
      args: {
        p_user: userId,
        p_name: input.name,
        ...(input.language !== undefined && { p_language: input.language }),
        ...(input.avatarKey !== undefined && { p_avatar_key: input.avatarKey }),
      },
      success: (data) =>
        typeof data === 'string' && uuid.safeParse(data).success
          ? respond(201, { agentId: data })
          : fail(500, 'internal_error', 'Something went wrong.'),
    }),
  });
}

/** PATCH: rename, change avatar, pause or resume. */
export function updateAgent(req: Request, deps: AgentApiDeps): Promise<Response> {
  return handle(req, deps, {
    event: 'agents-update',
    method: 'PATCH',
    schema: updateSchema,
    build: (userId, input) => ({
      fn: 'agent_update',
      args: {
        p_user: userId,
        p_agent: input.agentId,
        ...(input.name !== undefined && { p_name: input.name }),
        ...(input.avatarKey !== undefined && { p_avatar_key: input.avatarKey }),
        ...(input.status !== undefined && { p_status: input.status }),
      },
      success: () => respond(200, { ok: true }),
    }),
  });
}

/** POST: start deletion (step 1 of the workflow). Idempotent. */
export function deleteAgent(req: Request, deps: AgentApiDeps): Promise<Response> {
  return handle(req, deps, {
    event: 'agents-delete',
    method: 'POST',
    schema: deleteSchema,
    build: (userId, input) => ({
      fn: 'agent_request_deletion',
      args: { p_user: userId, p_agent: input.agentId },
      success: () => respond(202, { status: 'deletion_pending' }),
    }),
  });
}
