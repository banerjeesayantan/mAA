import { act, renderHook, waitFor } from '@testing-library/react-native';
import { useAgents } from '@/features/agents/AgentsProvider';
import { createFakeAuthService, USER } from '../helpers/fakeAuthService';
import { createFakeAgentsApi, DAD, GONE, memoryStorage, MUM, withApp } from '../helpers/fakeAgents';

async function setup(agents = [MUM, DAD], storage = memoryStorage()) {
  const fakeAuth = createFakeAuthService(USER);
  const agentsApi = createFakeAgentsApi(agents);
  const hook = await renderHook(() => useAgents(), {
    wrapper: withApp({ api: agentsApi.api, storage, auth: fakeAuth.service }),
  });
  await waitFor(() => expect(hook.result.current.phase).not.toBe('loading'));
  return { hook, storage, fakeAuth, ...agentsApi };
}
const key = (id: string) => `fmc.selectedAgent.${id}`;

describe('loading and selection', () => {
  it('loads agents and selects the first usable one', async () => {
    const { hook } = await setup();
    expect(hook.result.current.agents.map((a) => a.name)).toEqual(['Mum', 'Dad']);
    expect(hook.result.current.selected?.id).toBe(MUM.id);
  });

  it('restores the previously selected agent for this user', async () => {
    const { hook } = await setup([MUM, DAD], memoryStorage({ [key(USER.id)]: DAD.id }));
    expect(hook.result.current.selected?.id).toBe(DAD.id);
  });

  it('ignores a stored id that no longer exists', async () => {
    const { hook } = await setup([MUM], memoryStorage({ [key(USER.id)]: 'deleted-agent-id' }));
    expect(hook.result.current.selected?.id).toBe(MUM.id);
  });

  it('never selects an agent that is being deleted', async () => {
    const { hook } = await setup([GONE, MUM], memoryStorage({ [key(USER.id)]: GONE.id }));
    expect(hook.result.current.selected?.id).toBe(MUM.id);
    await act(async () => hook.result.current.select(GONE.id));
    expect(hook.result.current.selected?.id).toBe(MUM.id);
  });

  it('has no selection when the user has no agents', async () => {
    const { hook } = await setup([]);
    expect(hook.result.current).toMatchObject({ phase: 'ready', agents: [], selected: null });
  });

  it('persists a new selection', async () => {
    const { hook, storage } = await setup();
    await act(async () => hook.result.current.select(DAD.id));
    expect(hook.result.current.selected?.id).toBe(DAD.id);
    expect(storage.map.get(key(USER.id))).toBe(DAD.id);
  });

  it('ignores selecting an id it does not know', async () => {
    const { hook } = await setup();
    await act(async () => hook.result.current.select('someone-elses-agent'));
    expect(hook.result.current.selected?.id).toBe(MUM.id);
  });

  it('survives a storage failure', async () => {
    const storage = memoryStorage();
    storage.getItem = async () => {
      throw new Error('disk');
    };
    storage.setItem = async () => {
      throw new Error('disk');
    };
    const { hook } = await setup([MUM, DAD], storage);
    expect(hook.result.current.selected?.id).toBe(MUM.id);
    await act(async () => hook.result.current.select(DAD.id));
    expect(hook.result.current.selected?.id).toBe(DAD.id);
  });
});

describe('errors', () => {
  it('reports a load failure and recovers on refresh', async () => {
    const fakeAuth = createFakeAuthService(USER);
    const { api } = createFakeAgentsApi([MUM]);
    api.list.mockResolvedValueOnce({ ok: false, kind: 'network' });
    const hook = await renderHook(() => useAgents(), {
      wrapper: withApp({ api, auth: fakeAuth.service }),
    });
    await waitFor(() => expect(hook.result.current.phase).toBe('error'));
    await act(async () => hook.result.current.refresh());
    expect(hook.result.current).toMatchObject({ phase: 'ready' });
    expect(hook.result.current.selected?.id).toBe(MUM.id);
  });
});

describe('mutations', () => {
  it('creating selects the new agent and refreshes the list', async () => {
    const { hook, api, setAgents, storage } = await setup([MUM]);
    const created = { ...DAD };
    api.create.mockResolvedValue({ ok: true, value: { agentId: created.id } });
    setAgents([MUM, created]);
    let result: unknown;
    await act(async () => {
      result = await hook.result.current.create({ name: 'Dad', language: 'hi' });
    });
    expect(result).toEqual({ ok: true, value: { agentId: created.id } });
    expect(hook.result.current.agents).toHaveLength(2);
    expect(hook.result.current.selected?.id).toBe(created.id);
    expect(storage.map.get(key(USER.id))).toBe(created.id);
  });

  it('a failed create changes nothing', async () => {
    const { hook, api } = await setup([MUM]);
    api.create.mockResolvedValue({ ok: false, kind: 'limit_reached' });
    let result: unknown;
    await act(async () => {
      result = await hook.result.current.create({ name: 'Dad', language: 'en' });
    });
    expect(result).toEqual({ ok: false, kind: 'limit_reached' });
    expect(hook.result.current.agents).toHaveLength(1);
    expect(api.list).toHaveBeenCalledTimes(1);
  });

  it('requesting deletion of the selected agent moves the selection', async () => {
    const { hook, setAgents } = await setup([MUM, DAD]);
    expect(hook.result.current.selected?.id).toBe(MUM.id);
    setAgents([{ ...MUM, status: 'deletion_pending' }, DAD]);
    await act(async () => {
      await hook.result.current.requestDeletion(MUM.id);
    });
    expect(hook.result.current.selected?.id).toBe(DAD.id);
  });

  it('a failed deletion request keeps the selection', async () => {
    const { hook, api } = await setup([MUM, DAD]);
    api.requestDeletion.mockResolvedValue({ ok: false, kind: 'network' });
    await act(async () => {
      await hook.result.current.requestDeletion(MUM.id);
    });
    expect(hook.result.current.selected?.id).toBe(MUM.id);
  });

  it('update and language changes refresh the list', async () => {
    const { hook, api } = await setup([MUM]);
    await act(async () => {
      await hook.result.current.update({ agentId: MUM.id, name: 'Mama' });
      await hook.result.current.setLanguage(MUM.id, 'bn');
    });
    expect(api.update).toHaveBeenCalledWith({ agentId: MUM.id, name: 'Mama' });
    expect(api.setLanguage).toHaveBeenCalledWith(MUM.id, 'bn');
    expect(api.list).toHaveBeenCalledTimes(3);
  });
});

describe('one device, two people', () => {
  it("a different user never sees the previous user's agents, not even while their own load is pending", async () => {
    const { hook, api, fakeAuth, storage } = await setup(
      [MUM, DAD],
      memoryStorage({ [key(USER.id)]: DAD.id }),
    );
    expect(hook.result.current.agents).toHaveLength(2);

    let release: (v: { ok: true; value: [] }) => void = () => undefined;
    api.list.mockReturnValue(new Promise((r) => (release = r)));
    await fakeAuth.emit({
      type: 'signed_in',
      user: { id: 'user-2', email: 'two@example.com', emailConfirmed: true },
    });

    // The new user's load has not finished: nothing of the old user may be visible.
    expect(hook.result.current.phase).toBe('loading');
    expect(hook.result.current.agents).toEqual([]);
    expect(hook.result.current.selected).toBeNull();

    await act(async () => release({ ok: true, value: [] }));
    expect(hook.result.current).toMatchObject({ phase: 'ready', agents: [], selected: null });
    expect(storage.map.get(key('user-2'))).toBeUndefined();
    expect(storage.map.get(key(USER.id))).toBe(DAD.id);
  });

  it('refuses use outside a signed-in provider', async () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(renderHook(() => useAgents())).rejects.toThrow(/AgentsProvider/);
    spy.mockRestore();
  });
});
