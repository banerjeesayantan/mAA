import { updateAgent } from '../_shared/agentApi.ts';
import { runtimeDeps } from '../_shared/runtime.ts';

Deno.serve((req: Request) => updateAgent(req, runtimeDeps()));
