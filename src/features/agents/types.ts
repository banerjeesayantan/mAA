export type AgentStatus = 'active' | 'paused' | 'deletion_pending';

export interface AgentSummary {
  id: string;
  name: string;
  status: AgentStatus;
  avatarKey: string | null;
  languageCode: string | null;
  createdAt: string;
}

export type AgentFailureKind =
  | 'limit_reached'
  | 'not_found'
  | 'invalid'
  | 'unavailable'
  | 'unauthorized'
  | 'network'
  | 'unknown';

export type AgentResult<T = void> = { ok: true; value: T } | { ok: false; kind: AgentFailureKind };

export interface AgentsApi {
  list(): Promise<AgentResult<AgentSummary[]>>;
  create(input: { name: string; language: string }): Promise<AgentResult<{ agentId: string }>>;
  update(input: {
    agentId: string;
    name?: string;
    status?: 'active' | 'paused';
  }): Promise<AgentResult>;
  setLanguage(agentId: string, language: string): Promise<AgentResult>;
  requestDeletion(agentId: string): Promise<AgentResult>;
}
