import {
  FunctionsFetchError,
  FunctionsHttpError,
  FunctionsRelayError,
  type SupabaseClient,
} from '@supabase/supabase-js';
import type { AgentFailureKind, AgentResult, AgentsApi, AgentStatus, AgentSummary } from './types';

export type AgentsClient = Pick<SupabaseClient, 'from' | 'functions'>;

const API_CODES: Record<string, AgentFailureKind> = {
  agent_limit_reached: 'limit_reached',
  not_found: 'not_found',
  invalid_input: 'invalid',
  agent_unavailable: 'unavailable',
  unauthorized: 'unauthorized',
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const STATUSES: AgentStatus[] = ['active', 'paused', 'deletion_pending'];

/** Reduces any Edge Function failure to a category. Server wording is never surfaced. */
async function failureKind(error: unknown): Promise<AgentFailureKind> {
  if (error instanceof FunctionsFetchError || error instanceof FunctionsRelayError)
    return 'network';
  if (error instanceof FunctionsHttpError) {
    try {
      const body: unknown = await (error.context as Response).json();
      const code = (body as { error?: { code?: unknown } })?.error?.code;
      return typeof code === 'string' && Object.prototype.hasOwnProperty.call(API_CODES, code)
        ? API_CODES[code]!
        : 'unknown';
    } catch {
      return 'unknown';
    }
  }
  return error instanceof TypeError ? 'network' : 'unknown';
}

function parseAgent(row: unknown): AgentSummary | null {
  if (typeof row !== 'object' || row === null) return null;
  const r = row as Record<string, unknown>;
  if (typeof r.id !== 'string' || !UUID.test(r.id)) return null;
  if (typeof r.name !== 'string' || !STATUSES.includes(r.status as AgentStatus)) return null;
  const settings = Array.isArray(r.agent_settings) ? r.agent_settings[0] : r.agent_settings;
  const language = (settings as { language_code?: unknown } | null | undefined)?.language_code;
  return {
    id: r.id,
    name: r.name,
    status: r.status as AgentStatus,
    avatarKey: typeof r.avatar_key === 'string' ? r.avatar_key : null,
    languageCode: typeof language === 'string' ? language : null,
    createdAt: typeof r.created_at === 'string' ? r.created_at : '',
  };
}

export function createSupabaseAgentsApi(db: AgentsClient): AgentsApi {
  async function invoke(
    name: string,
    method: 'POST' | 'PATCH',
    body: Record<string, unknown>,
  ): Promise<{ ok: true; data: unknown } | { ok: false; kind: AgentFailureKind }> {
    try {
      const { data, error } = await db.functions.invoke(name, { method, body });
      return error
        ? { ok: false, kind: await failureKind(error) }
        : { ok: true, data: data as unknown };
    } catch (error) {
      return { ok: false, kind: await failureKind(error) };
    }
  }

  return {
    async list() {
      try {
        // RLS returns only the signed-in user's agents (Phase 2).
        const { data, error } = await db
          .from('agents')
          .select('id,name,status,avatar_key,created_at,agent_settings(language_code)')
          .order('created_at', { ascending: true });
        if (error || !Array.isArray(data)) return { ok: false, kind: 'unknown' };
        return {
          ok: true,
          value: data.map(parseAgent).filter((a): a is AgentSummary => a !== null),
        };
      } catch (error) {
        return { ok: false, kind: await failureKind(error) };
      }
    },

    async create(input) {
      const r = await invoke('agents-create', 'POST', {
        name: input.name,
        language: input.language,
      });
      if (!r.ok) return r;
      const id = (r.data as { agentId?: unknown } | null)?.agentId;
      return typeof id === 'string' && UUID.test(id)
        ? { ok: true, value: { agentId: id } }
        : { ok: false, kind: 'unknown' };
    },

    async update(input) {
      const r = await invoke('agents-update', 'PATCH', { ...input });
      return r.ok ? { ok: true, value: undefined } : r;
    },

    async setLanguage(agentId, language) {
      try {
        // Allowed directly for the owner: the column is on the client write allow-list (Phase 2).
        const { error } = await db
          .from('agent_settings')
          .update({ language_code: language })
          .eq('agent_id', agentId);
        return error ? { ok: false, kind: 'unknown' } : { ok: true, value: undefined };
      } catch (error) {
        return { ok: false, kind: await failureKind(error) };
      }
    },

    async requestDeletion(agentId) {
      const r = await invoke('agents-delete', 'POST', { agentId });
      return r.ok ? { ok: true, value: undefined } : r;
    },
  };
}

export type { AgentResult };
