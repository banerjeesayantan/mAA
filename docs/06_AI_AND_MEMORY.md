# 06 — AI Runtime and Memory Rules

## Runtime flow

1. Authenticate request.
2. Resolve the selected agent from server-side ownership.
3. Load only that agent's settings and approved knowledge version.
4. Apply child/guardian and feature permissions.
5. Retrieve relevant memories scoped to `agent_id`.
6. Construct a prompt with explicit source and uncertainty metadata.
7. Generate response using an approved model provider.
8. Validate safety and tool permissions.
9. Persist conversation to that agent.
10. Emit usage metrics without exposing private content unnecessarily.

## Memory types

Identity fact, relationship, preference, event, story, routine, important date, location reference, conversation-derived candidate, correction.

Each memory should include:

- agent_id
- content
- type
- source IDs
- confidence
- verification/approval status
- created/updated timestamps
- retention/deletion state

## Retrieval rules

- Always filter by selected agent ID in the database query.
- Never accept a client-supplied vector namespace as proof of authorization.
- Do not retrieve rejected, deleted or unapproved memories into normal factual answers.
- Distinguish source facts from model inference.
- If evidence is missing, say that the agent does not know.
- Do not blend memories from different agents.
- New memory versions are published atomically after processing/review.

## Model provider

Use a provider adapter. Keep provider names, model identifiers, limits and privacy settings in server-side configuration. No provider key in the mobile app. Use synthetic data during development. Before using real family/child data, review provider terms, retention, training use, DPA, region and applicable law.

## Tool policy

The LLM cannot execute tools directly. It may propose a structured action. The backend validates user, agent, consent, guardian settings, risk level and confirmation before execution. Calls, messages, purchases and other external actions require explicit authorization.
