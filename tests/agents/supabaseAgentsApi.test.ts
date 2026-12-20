/** @jest-environment node */
import {
  FunctionsFetchError,
  FunctionsHttpError,
  FunctionsRelayError,
} from '@supabase/supabase-js';
import { createSupabaseAgentsApi, type AgentsClient } from '@/features/agents/supabaseAgentsApi';

/** CONTRACT-LEVEL tests against a fake client; they do not prove a deployed function behaves this way. */
const ID = '3f2b8c1e-5d4a-4b6c-9e7f-0a1b2c3d4e5f';

function makeClient() {
  const order = jest.fn();
  const select = jest.fn(() => ({ order }));
  const eq = jest.fn();
  const update = jest.fn(() => ({ eq }));
  const from = jest.fn((table: string) => (table === 'agents' ? { select } : { update }));
  const invoke = jest.fn();
  const client = { from, functions: { invoke } } as unknown as AgentsClient;
  return { client, from, select, order, update, eq, invoke, api: createSupabaseAgentsApi(client) };
}
const httpError = (status: number, body: unknown) =>
  new FunctionsHttpError(
    new Response(typeof body === 'string' ? body : JSON.stringify(body), { status }),
  );

describe('list', () => {
  it('asks only for the needed columns, ordered, and parses rows', async () => {
    const c = makeClient();
    c.order.mockResolvedValue({
      data: [
        {
          id: ID,
          name: 'Mum',
          status: 'active',
          avatar_key: 'warm-1',
          created_at: '2026-01-01',
          agent_settings: [{ language_code: 'hi' }],
        },
        {
          id: ID.replace('3f', '4f'),
          name: 'Dad',
          status: 'paused',
          avatar_key: null,
          created_at: '2026-01-02',
          agent_settings: { language_code: 'en' },
        },
      ],
      error: null,
    });
    const r = await c.api.list();
    expect(c.from).toHaveBeenCalledWith('agents');
    expect(c.select).toHaveBeenCalledWith(
      'id,name,status,avatar_key,created_at,agent_settings(language_code)',
    );
    expect(c.order).toHaveBeenCalledWith('created_at', { ascending: true });
    expect(r.ok && r.value.map((a) => [a.name, a.status, a.languageCode, a.avatarKey])).toEqual([
      ['Mum', 'active', 'hi', 'warm-1'],
      ['Dad', 'paused', 'en', null],
    ]);
  });

  it('drops malformed rows instead of trusting them', async () => {
    const c = makeClient();
    c.order.mockResolvedValue({
      data: [
        { id: 'not-a-uuid', name: 'x', status: 'active' },
        { id: ID, name: 5, status: 'active' },
        { id: ID, name: 'Bad status', status: 'root' },
        null,
        'string',
        { id: ID, name: 'Good', status: 'active', created_at: 'x' },
      ],
      error: null,
    });
    const r = await c.api.list();
    expect(r.ok && r.value.map((a) => a.name)).toEqual(['Good']);
  });

  it.each([
    ['an error', { data: null, error: { message: 'secret' } }],
    ['a non-array', { data: {}, error: null }],
  ])('reports %s as unknown without leaking it', async (_l, response) => {
    const c = makeClient();
    c.order.mockResolvedValue(response);
    expect(await c.api.list()).toEqual({ ok: false, kind: 'unknown' });
  });

  it('reports a thrown network error', async () => {
    const c = makeClient();
    c.order.mockRejectedValue(new TypeError('Network request failed'));
    expect(await c.api.list()).toEqual({ ok: false, kind: 'network' });
  });
});

describe('create', () => {
  it('posts only name and language (never a user id) and returns the id', async () => {
    const c = makeClient();
    c.invoke.mockResolvedValue({ data: { agentId: ID }, error: null });
    const r = await c.api.create({ name: 'Mum', language: 'hi' });
    expect(c.invoke).toHaveBeenCalledWith('agents-create', {
      method: 'POST',
      body: { name: 'Mum', language: 'hi' },
    });
    expect(r).toEqual({ ok: true, value: { agentId: ID } });
  });

  it.each([[{ agentId: 'nope' }], [{}], [null], ['text']])(
    'rejects an unexpected success body %p',
    async (data) => {
      const c = makeClient();
      c.invoke.mockResolvedValue({ data, error: null });
      expect(await c.api.create({ name: 'a', language: 'en' })).toEqual({
        ok: false,
        kind: 'unknown',
      });
    },
  );

  it.each([
    ['agent_limit_reached', 'limit_reached'],
    ['not_found', 'not_found'],
    ['invalid_input', 'invalid'],
    ['agent_unavailable', 'unavailable'],
    ['unauthorized', 'unauthorized'],
    ['internal_error', 'unknown'],
    ['something_new', 'unknown'],
  ])('maps API code %s to %s', async (code, kind) => {
    const c = makeClient();
    c.invoke.mockResolvedValue({
      data: null,
      error: httpError(409, { error: { code, message: 'server wording' } }),
    });
    expect(await c.api.create({ name: 'a', language: 'en' })).toEqual({ ok: false, kind });
  });

  it('handles non-JSON error bodies and prototype-key tricks', async () => {
    const c = makeClient();
    c.invoke.mockResolvedValue({ data: null, error: httpError(502, '<html>bad gateway</html>') });
    expect(await c.api.create({ name: 'a', language: 'en' })).toEqual({
      ok: false,
      kind: 'unknown',
    });
    c.invoke.mockResolvedValue({
      data: null,
      error: httpError(400, { error: { code: 'constructor' } }),
    });
    expect(await c.api.create({ name: 'a', language: 'en' })).toEqual({
      ok: false,
      kind: 'unknown',
    });
  });

  it('treats fetch and relay failures, and thrown TypeErrors, as network problems', async () => {
    const c = makeClient();
    c.invoke.mockResolvedValue({ data: null, error: new FunctionsFetchError(new Error('x')) });
    expect(await c.api.create({ name: 'a', language: 'en' })).toEqual({
      ok: false,
      kind: 'network',
    });
    c.invoke.mockResolvedValue({ data: null, error: new FunctionsRelayError(new Error('x')) });
    expect(await c.api.create({ name: 'a', language: 'en' })).toEqual({
      ok: false,
      kind: 'network',
    });
    c.invoke.mockRejectedValue(new TypeError('Network request failed'));
    expect(await c.api.create({ name: 'a', language: 'en' })).toEqual({
      ok: false,
      kind: 'network',
    });
  });
});

describe('update, language and deletion', () => {
  it('updates with PATCH', async () => {
    const c = makeClient();
    c.invoke.mockResolvedValue({ data: { ok: true }, error: null });
    expect(await c.api.update({ agentId: ID, name: 'New' })).toEqual({
      ok: true,
      value: undefined,
    });
    expect(c.invoke).toHaveBeenCalledWith('agents-update', {
      method: 'PATCH',
      body: { agentId: ID, name: 'New' },
    });
  });
  it('reports a state conflict', async () => {
    const c = makeClient();
    c.invoke.mockResolvedValue({
      data: null,
      error: httpError(409, { error: { code: 'agent_unavailable' } }),
    });
    expect(await c.api.update({ agentId: ID, status: 'paused' })).toEqual({
      ok: false,
      kind: 'unavailable',
    });
  });
  it('requests deletion with POST', async () => {
    const c = makeClient();
    c.invoke.mockResolvedValue({ data: { status: 'deletion_pending' }, error: null });
    expect(await c.api.requestDeletion(ID)).toEqual({ ok: true, value: undefined });
    expect(c.invoke).toHaveBeenCalledWith('agents-delete', {
      method: 'POST',
      body: { agentId: ID },
    });
  });
  it('changes the language only through the allow-listed settings column', async () => {
    const c = makeClient();
    c.eq.mockResolvedValue({ error: null });
    expect(await c.api.setLanguage(ID, 'bn')).toEqual({ ok: true, value: undefined });
    expect(c.from).toHaveBeenCalledWith('agent_settings');
    expect(c.update).toHaveBeenCalledWith({ language_code: 'bn' });
    expect(c.eq).toHaveBeenCalledWith('agent_id', ID);
    c.eq.mockResolvedValue({ error: { message: 'denied' } });
    expect(await c.api.setLanguage(ID, 'bn')).toEqual({ ok: false, kind: 'unknown' });
  });
});
