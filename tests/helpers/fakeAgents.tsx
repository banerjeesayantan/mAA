import type { ReactNode } from 'react';
import { useAuth } from '@/features/auth/AuthProvider';
import { AgentsProvider } from '@/features/agents/AgentsProvider';
import type { AgentResult, AgentsApi, AgentSummary } from '@/features/agents/types';
import type { KeyValueStore } from '@/lib/encryptedStorage';
import type { AuthService } from '@/features/auth/types';
import { createFakeAuthService, USER, withAuth } from './fakeAuthService';

export const MUM: AgentSummary = {
  id: '3f2b8c1e-5d4a-4b6c-9e7f-0a1b2c3d4e5f',
  name: 'Mum',
  status: 'active',
  avatarKey: null,
  languageCode: 'en',
  createdAt: '2026-01-01T00:00:00Z',
};
export const DAD: AgentSummary = {
  ...MUM,
  id: '4a3b8c1e-5d4a-4b6c-9e7f-0a1b2c3d4e50',
  name: 'Dad',
  languageCode: 'hi',
};
export const GONE: AgentSummary = {
  ...MUM,
  id: '5b3b8c1e-5d4a-4b6c-9e7f-0a1b2c3d4e51',
  name: 'Gran',
  status: 'deletion_pending',
};

const OKV: AgentResult = { ok: true, value: undefined };
// @types/jest still uses jest.fn<Return, Args>.
const fn = <F extends (...a: never[]) => unknown>() => jest.fn<ReturnType<F>, Parameters<F>>();

export function createFakeAgentsApi(initial: AgentSummary[] = []) {
  let agents = initial;
  const api = {
    list: fn<AgentsApi['list']>(),
    create: fn<AgentsApi['create']>(),
    update: fn<AgentsApi['update']>(),
    setLanguage: fn<AgentsApi['setLanguage']>(),
    requestDeletion: fn<AgentsApi['requestDeletion']>(),
  };
  api.list.mockImplementation(async () => ({ ok: true, value: agents }));
  api.create.mockResolvedValue({ ok: true, value: { agentId: MUM.id } });
  api.update.mockResolvedValue(OKV);
  api.setLanguage.mockResolvedValue(OKV);
  api.requestDeletion.mockResolvedValue(OKV);
  return { api, setAgents: (next: AgentSummary[]) => (agents = next) };
}

export function memoryStorage(
  seed: Record<string, string> = {},
): KeyValueStore & { map: Map<string, string> } {
  const map = new Map(Object.entries(seed));
  return {
    map,
    getItem: async (k) => map.get(k) ?? null,
    setItem: async (k, v) => void map.set(k, v),
    removeItem: async (k) => void map.delete(k),
  };
}

/** Mirrors the real app: screens only render once the stored session has been read. */
function ReadyGate({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  return status === 'loading' ? null : <>{children}</>;
}

/** Signed-in user + agents provider around a screen. TEST DOUBLES for both services. */
export function withApp(opts: { api: AgentsApi; storage?: KeyValueStore; auth?: AuthService }) {
  const auth = opts.auth ?? createFakeAuthService(USER).service;
  const storage = opts.storage ?? memoryStorage();
  const Auth = withAuth(auth);
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <Auth>
        <ReadyGate>
          <AgentsProvider api={opts.api} storage={storage}>
            {children}
          </AgentsProvider>
        </ReadyGate>
      </Auth>
    );
  };
}
