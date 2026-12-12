# 00 — Product Charter

## Product

Family Memory Companion is a private, voice-first AI companion application. Users create independent AI agents grounded in material they are authorized to provide. Each agent can converse using its own approved identity configuration and private knowledge collection.

## Product promise

Help families preserve, organize and revisit meaningful stories and memories through a transparent AI experience.

The product does not resurrect a person, establish contact with the deceased, or claim that an AI agent is the actual person represented. The interface and conversations must disclose that the companion is AI-generated.

## Non-negotiable product invariants

1. One account can own multiple agents.
2. Every agent is a separate privacy and data boundary.
3. No agent-to-agent memory access by default.
4. No implicit family-wide memory pool.
5. Account-level billing is separate from agent-level settings and data.
6. Only authenticated, authorized backend operations can access private resources.
7. Uploaded content is untrusted source material until reviewed and approved according to policy.
8. Model training/fine-tuning on customer data is not part of the MVP.
9. The runtime uses retrieval and structured memory, not a separate foundation model per agent.
10. Microphone and camera use must be user-initiated or explicitly enabled with clear platform permissions and indicators.
11. Child accounts and child-directed experiences require guardian-aware design and legal review before public release.
12. No emotional manipulation, coercive engagement, secret-keeping, or claims of being the deceased person.

## Initial target

Android-first, with iOS architecture compatibility. Initial launch market and applicable legal requirements must be confirmed before production release.

## Business model

Recurring account subscription with monthly and annual billing periods. A subscription grants configurable entitlements (agent count, storage, text/voice usage and premium features). Entitlements apply to the account; data remains isolated per agent.

## Success measures

- Activation: account creates first agent and completes first conversation.
- Value: users return to revisit or add approved memories.
- Reliability: successful uploads, processing jobs and conversation requests.
- Trust: privacy incidents, data deletion completion, safety escalations and support complaints.
- Business: paid conversion, renewal, churn, gross margin and cost per active subscriber.
