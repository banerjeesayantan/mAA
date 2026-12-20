/** @jest-environment node */
import {
  createAgent,
  deleteAgent,
  updateAgent,
  type AgentApiDeps,
} from '../../supabase/functions/_shared/agentApi';

const USER = '11111111-1111-4111-8111-111111111111';
const AGENT = '22222222-2222-4222-8222-222222222222';
const TOKEN = 'valid.jwt.token-value';

function deps(over: Partial<AgentApiDeps> = {}) {
  const d = {
    verifyToken: jest.fn<
      ReturnType<AgentApiDeps['verifyToken']>,
      Parameters<AgentApiDeps['verifyToken']>
    >(async (t) => (t === TOKEN ? { userId: USER } : null)),
    rpc: jest.fn<ReturnType<AgentApiDeps['rpc']>, Parameters<AgentApiDeps['rpc']>>(async () => ({
      data: AGENT,
      error: null,
    })),
    log: jest.fn<void, Parameters<AgentApiDeps['log']>>(),
    ...over,
  };
  return d as typeof d & AgentApiDeps;
}

function req(method: string, body: unknown, headers: Record<string, string> = {}) {
  return new Request('https://x.test/fn', {
    method,
    headers: { authorization: `Bearer ${TOKEN}`, 'content-type': 'application/json', ...headers },
    body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
  });
}
const json = async (r: Response) =>
  (await r.json()) as { error?: { code: string; message: string }; [k: string]: unknown };

describe('agents-create', () => {
  it('creates an agent for the verified user and returns only its id', async () => {
    const d = deps();
    const res = await createAgent(
      req('POST', { name: 'Mum', language: 'hi', avatarKey: 'warm-1' }),
      d,
    );
    expect(res.status).toBe(201);
    expect(await json(res)).toEqual({ agentId: AGENT });
    expect(d.rpc).toHaveBeenCalledWith('agent_create', {
      p_user: USER,
      p_name: 'Mum',
      p_language: 'hi',
      p_avatar_key: 'warm-1',
    });
  });

  it('omits optional fields rather than sending nulls', async () => {
    const d = deps();
    await createAgent(req('POST', { name: 'Mum' }), d);
    expect(d.rpc).toHaveBeenCalledWith('agent_create', { p_user: USER, p_name: 'Mum' });
  });

  it('sets no-store and JSON headers', async () => {
    const res = await createAgent(req('POST', { name: 'Mum' }), deps());
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(res.headers.get('content-type')).toBe('application/json');
  });

  it('refuses to trust a user id supplied in the body', async () => {
    const d = deps();
    const res = await createAgent(
      req('POST', { name: 'Mum', userId: 'someone-else', p_user: 'x', owner_user_id: 'y' }),
      d,
    );
    expect(res.status).toBe(400);
    expect(d.rpc).not.toHaveBeenCalled();
  });

  it.each([
    ['missing name', {}],
    ['name not a string', { name: 5 }],
    ['name too long', { name: 'x'.repeat(201) }],
    ['language too long', { name: 'a', language: 'x'.repeat(36) }],
    ['avatar too long', { name: 'a', avatarKey: 'x'.repeat(65) }],
    ['array body', []],
    ['null body', null],
    ['string body', '"hi"'],
  ])('rejects %s without touching the database', async (_label, body) => {
    const d = deps();
    const res = await createAgent(req('POST', body as never), d);
    expect(res.status).toBe(400);
    expect((await json(res)).error?.code).toBe('invalid_input');
    expect(d.rpc).not.toHaveBeenCalled();
  });

  it('returns a generic 500 if the database returns something that is not an id', async () => {
    const d = deps({ rpc: jest.fn(async () => ({ data: 'not-a-uuid', error: null })) });
    const res = await createAgent(req('POST', { name: 'Mum' }), d);
    expect(res.status).toBe(500);
  });
});

describe('agents-update', () => {
  it('sends only the provided fields', async () => {
    const d = deps();
    const res = await updateAgent(req('PATCH', { agentId: AGENT, status: 'paused' }), d);
    expect(res.status).toBe(200);
    expect(d.rpc).toHaveBeenCalledWith('agent_update', {
      p_user: USER,
      p_agent: AGENT,
      p_status: 'paused',
    });
  });

  it.each([
    ['bad agent id', { agentId: "1' or '1'='1", name: 'x' }],
    ['unknown status', { agentId: AGENT, status: 'deletion_pending' }],
    ['unknown field', { agentId: AGENT, name: 'x', owner: USER }],
    ['missing agent id', { name: 'x' }],
  ])('rejects %s', async (_label, body) => {
    const d = deps();
    expect((await updateAgent(req('PATCH', body), d)).status).toBe(400);
    expect(d.rpc).not.toHaveBeenCalled();
  });

  it('only accepts PATCH', async () => {
    const d = deps();
    expect((await updateAgent(req('POST', { agentId: AGENT, name: 'x' }), d)).status).toBe(405);
    expect(d.rpc).not.toHaveBeenCalled();
  });
});

describe('agents-delete', () => {
  it('starts deletion and reports it as accepted', async () => {
    const d = deps({ rpc: jest.fn(async () => ({ data: null, error: null })) });
    const res = await deleteAgent(req('POST', { agentId: AGENT }), d);
    expect(res.status).toBe(202);
    expect(await json(res)).toEqual({ status: 'deletion_pending' });
    expect(d.rpc).toHaveBeenCalledWith('agent_request_deletion', { p_user: USER, p_agent: AGENT });
  });
  it('rejects a malformed id', async () => {
    const d = deps();
    expect((await deleteAgent(req('POST', { agentId: 'nope' }), d)).status).toBe(400);
  });
});

describe('authentication', () => {
  it.each([
    ['no header', undefined],
    ['wrong scheme', 'Basic dXNlcjpwYXNz'],
    ['empty bearer', 'Bearer '],
    ['two tokens', 'Bearer abcdefghij klmnopqrst'],
    ['too short', 'Bearer abc'],
    ['injection characters', 'Bearer abcdefghij"; drop'],
  ])('rejects %s before verifying anything', async (_label, header) => {
    const d = deps();
    const r = new Request('https://x.test/fn', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(header ? { authorization: header } : {}) },
      body: JSON.stringify({ name: 'Mum' }),
    });
    const res = await createAgent(r, d);
    expect(res.status).toBe(401);
    expect(d.verifyToken).not.toHaveBeenCalled();
    expect(d.rpc).not.toHaveBeenCalled();
  });

  it('does not read or clone the body for an unauthenticated caller', async () => {
    const d = deps();
    const r = req('POST', { name: 'Mum' }, { authorization: 'Bearer some-other-token-1234' });
    const text = jest.spyOn(r, 'text');
    const clone = jest.spyOn(r, 'clone');
    const json = jest.spyOn(r, 'json');
    expect((await createAgent(r, d)).status).toBe(401);
    expect(text).not.toHaveBeenCalled();
    expect(clone).not.toHaveBeenCalled();
    expect(json).not.toHaveBeenCalled();
  });

  it('rejects a token the auth server does not accept', async () => {
    const d = deps();
    const res = await createAgent(
      req('POST', { name: 'Mum' }, { authorization: 'Bearer some-other-token-1234' }),
      d,
    );
    expect(res.status).toBe(401);
    expect(d.rpc).not.toHaveBeenCalled();
  });

  it('authenticates before reading or validating the body', async () => {
    const d = deps();
    const res = await createAgent(
      req('POST', 'not json at all', { authorization: 'Bearer some-other-token-1234' }),
      d,
    );
    expect(res.status).toBe(401);
  });

  it('reports a verification outage as a generic 500, not as success', async () => {
    const d = deps({
      verifyToken: jest.fn(async () => {
        throw new Error('auth server down: secret detail');
      }),
    });
    const res = await createAgent(req('POST', { name: 'Mum' }), d);
    expect(res.status).toBe(500);
    expect(JSON.stringify(await json(res))).not.toContain('secret detail');
  });
});

describe('request hygiene', () => {
  it('requires a JSON content type', async () => {
    const d = deps();
    expect(
      (await createAgent(req('POST', { name: 'x' }, { 'content-type': 'text/plain' }), d)).status,
    ).toBe(415);
  });
  it('rejects malformed JSON', async () => {
    const d = deps();
    const res = await createAgent(req('POST', '{ not json'), d);
    expect(res.status).toBe(400);
    expect(d.rpc).not.toHaveBeenCalled();
  });
  it('rejects oversized bodies, measured in bytes', async () => {
    const d = deps();
    const res = await createAgent(req('POST', JSON.stringify({ name: '🌿'.repeat(1100) })), d);
    expect(res.status).toBe(413);
    expect(d.rpc).not.toHaveBeenCalled();
  });
  it('rejects the wrong method', async () => {
    expect((await createAgent(req('GET', undefined), deps())).status).toBe(405);
  });
});

describe('error translation', () => {
  it.each([
    ['U0001', 409, 'agent_limit_reached'],
    ['U0002', 404, 'not_found'],
    ['U0003', 400, 'invalid_input'],
    ['U0004', 409, 'agent_unavailable'],
  ])('maps %s to %s', async (sqlstate, status, code) => {
    const d = deps({ rpc: jest.fn(async () => ({ data: null, error: { code: sqlstate } })) });
    const res = await createAgent(req('POST', { name: 'Mum' }), d);
    expect(res.status).toBe(status);
    expect((await json(res)).error?.code).toBe(code);
  });

  it.each([
    'U0005',
    'U0006',
    '42501',
    '23505',
    'XX000',
    'constructor',
    '__proto__',
    'toString',
    undefined,
  ])('hides internal failure %p behind a generic 500', async (sqlstate) => {
    const d = deps({
      rpc: jest.fn(async () => ({
        data: null,
        error: { code: sqlstate, message: 'secret table detail' } as never,
      })),
    });
    const res = await createAgent(req('POST', { name: 'Mum' }), d);
    expect(res.status).toBe(500);
    const text = JSON.stringify(await json(res));
    expect(text).not.toContain('secret');
    expect(text).toContain('internal_error');
  });

  it('turns a thrown database error into a generic 500', async () => {
    const d = deps({
      rpc: jest.fn(async () => {
        throw new TypeError('fetch failed: secret host');
      }),
    });
    const res = await createAgent(req('POST', { name: 'Mum' }), d);
    expect(res.status).toBe(500);
    expect(JSON.stringify(await json(res))).not.toContain('secret');
  });

  it('gives a foreign agent and a missing one the identical response', async () => {
    const d = deps({ rpc: jest.fn(async () => ({ data: null, error: { code: 'U0002' } })) });
    const a = await updateAgent(req('PATCH', { agentId: AGENT, name: 'x' }), d);
    const b = await updateAgent(
      req('PATCH', { agentId: '33333333-3333-4333-8333-333333333333', name: 'x' }),
      d,
    );
    expect(a.status).toBe(b.status);
    expect(await a.text()).toBe(await b.text());
  });
});

describe('logging', () => {
  it('logs outcome and user, never request content', async () => {
    const d = deps();
    await createAgent(req('POST', { name: 'Grandma Rose' }), d);
    expect(d.log).toHaveBeenCalledTimes(1);
    expect(d.log).toHaveBeenCalledWith({
      event: 'agents-create',
      status: 201,
      code: undefined,
      userId: USER,
    });
    expect(JSON.stringify((d.log as jest.Mock).mock.calls)).not.toContain('Grandma');
  });
  it('logs rejections with a code and no user when unauthenticated', async () => {
    const d = deps();
    await createAgent(
      req('POST', { name: 'x' }, { authorization: 'Bearer some-other-token-1234' }),
      d,
    );
    expect(d.log).toHaveBeenCalledWith({
      event: 'agents-create',
      status: 401,
      code: 'unauthorized',
      userId: undefined,
    });
  });
});
