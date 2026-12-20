import { createAgent } from '../_shared/agentApi.ts';
import { runtimeDeps } from '../_shared/runtime.ts';

Deno.serve((req: Request) => createAgent(req, runtimeDeps()));
