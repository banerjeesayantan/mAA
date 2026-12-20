import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { KeyValueStore } from '@/lib/encryptedStorage';
import { useAuth } from '@/features/auth/AuthProvider';
import type { AgentResult, AgentsApi, AgentSummary } from './types';

type Phase = 'loading' | 'ready' | 'error';

export interface AgentsContextValue {
  phase: Phase;
  agents: AgentSummary[];
  selected: AgentSummary | null;
  refresh(): Promise<void>;
  select(agentId: string): void;
  create(input: { name: string; language: string }): Promise<AgentResult<{ agentId: string }>>;
  update(input: {
    agentId: string;
    name?: string;
    status?: 'active' | 'paused';
  }): Promise<AgentResult>;
  setLanguage(agentId: string, language: string): Promise<AgentResult>;
  requestDeletion(agentId: string): Promise<AgentResult>;
}

const AgentsContext = createContext<AgentsContextValue | null>(null);
const selectable = (a: AgentSummary) => a.status !== 'deletion_pending';

/**
 * Holds the signed-in user's agents. Mounted with key={userId}, so a different user always
 * starts from empty state: one person's agents are never shown to the next person on a device.
 */
function AgentsState({
  userId,
  api,
  storage,
  children,
}: {
  userId: string;
  api: AgentsApi;
  storage: KeyValueStore;
  children: ReactNode;
}) {
  const [phase, setPhase] = useState<Phase>('loading');
  const [agents, setAgents] = useState<AgentSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const storageKey = `fmc.selectedAgent.${userId}`;
  const selectedRef = useRef<string | null>(null);

  const fetchState = useCallback(async () => {
    const result = await api.list();
    if (!result.ok) return { ok: false as const };
    const stored = selectedRef.current ?? (await storage.getItem(storageKey).catch(() => null));
    const usable = result.value.filter(selectable);
    const pickId = (usable.find((a) => a.id === stored) ?? usable[0])?.id ?? null;
    return { ok: true as const, agents: result.value, pickId };
  }, [api, storage, storageKey]);

  const apply = useCallback((next: Awaited<ReturnType<typeof fetchState>>) => {
    if (!next.ok) return setPhase('error');
    selectedRef.current = next.pickId;
    setAgents(next.agents);
    setSelectedId(next.pickId);
    setPhase('ready');
  }, []);

  const load = useCallback(async () => apply(await fetchState()), [apply, fetchState]);

  useEffect(() => {
    let active = true;
    void fetchState().then((next) => {
      if (active) apply(next);
    });
    return () => {
      active = false;
    };
  }, [fetchState, apply]);

  const select = useCallback(
    (agentId: string) => {
      const target = agents.find((a) => a.id === agentId);
      if (!target || !selectable(target)) return;
      selectedRef.current = agentId;
      setSelectedId(agentId);
      void storage.setItem(storageKey, agentId).catch(() => undefined);
    },
    [agents, storage, storageKey],
  );

  const after = useCallback(
    async <T,>(result: AgentResult<T>) => {
      if (result.ok) await load();
      return result;
    },
    [load],
  );

  const value = useMemo<AgentsContextValue>(
    () => ({
      phase,
      agents,
      selected: agents.find((a) => a.id === selectedId) ?? null,
      refresh: load,
      select,
      create: async (input) => {
        const result = await api.create(input);
        if (result.ok) {
          selectedRef.current = result.value.agentId; // open the new companion next
          void storage.setItem(storageKey, result.value.agentId).catch(() => undefined);
        }
        return after(result);
      },
      update: async (input) => after(await api.update(input)),
      setLanguage: async (id, language) => after(await api.setLanguage(id, language)),
      requestDeletion: async (id) => {
        const result = await api.requestDeletion(id);
        if (result.ok && selectedRef.current === id) selectedRef.current = null;
        return after(result);
      },
    }),
    [phase, agents, selectedId, load, select, after, api, storage, storageKey],
  );

  return <AgentsContext.Provider value={value}>{children}</AgentsContext.Provider>;
}

export function AgentsProvider({
  api,
  storage,
  children,
}: {
  api: AgentsApi;
  storage: KeyValueStore;
  children: ReactNode;
}) {
  const { user } = useAuth();
  if (!user) return <>{children}</>;
  return (
    <AgentsState key={user.id} userId={user.id} api={api} storage={storage}>
      {children}
    </AgentsState>
  );
}

export function useAgents(): AgentsContextValue {
  const ctx = useContext(AgentsContext);
  if (!ctx) throw new Error('useAgents must be used inside <AgentsProvider> for a signed-in user.');
  return ctx;
}
