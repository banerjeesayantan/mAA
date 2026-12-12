# 01 — Product Requirements Document

## 1. Problem

Families have photos, recordings, documents and stories distributed across devices and services. They lack a private, structured way to organize these materials and explore them through natural conversation.

## 2. Users

- Account owner: creates and manages subscription and agents.
- Adult user: interacts with agents and manages permitted material.
- Guardian: configures child access and safety controls.
- Child user: uses an age-appropriate, guardian-managed experience where legally permitted.
- Support/admin operator: handles support and service operations with audited, least-privilege access.

## 3. Core experience

The main screen is avatar-first, not chat-first. The avatar is central; a floating text/voice input provides an alternative interaction method. The agent drawer allows switching between agents. Conversation history and agent management are secondary screens.

## 4. Functional requirements

### Account

- Sign up, sign in, sign out, password recovery and session management.
- Account profile and security settings.
- Subscription, billing history, restore purchases and subscription management.
- Account export and deletion workflow.

### Agent management

- Create, list, select, pause, resume, view, edit, rename and delete agents.
- Each agent has a unique immutable ID and owner.
- Agent settings include name, avatar, persona, language, voice, memory controls, safety controls and permissions.
- Three-dot menu: View, Edit, Delete.
- Creating an agent does not copy another agent's memories.
- Enforce plan agent-count limits on the server.

### Knowledge and training

- Upload supported documents and media to private storage.
- Validate file type, size, ownership, malware status and consent declaration.
- Create a distinct job per uploaded object.
- Process asynchronously with retries, idempotency and status updates.
- Extract candidate facts/memories with source references and confidence.
- Allow review/correction/rejection/deletion.
- Only eligible approved memories enter normal conversational retrieval.
- New published knowledge becomes available without model retraining or app restart.

### Conversation

- Text conversation first; voice conversation as an additional interface.
- Every conversation belongs to exactly one agent.
- Retrieve only from the selected agent's authorized knowledge.
- Display uncertainty and source context when useful.
- Never fabricate personal memories or claim certainty without evidence.
- Provide AI identity disclosure.

### Voice and avatar

- User-initiated microphone sessions.
- Visible listening, processing and speaking states.
- Permission denial and device capability fallback.
- Synthetic voice option by default.
- Voice likeness replication is disabled until rights, consent, legal review and revocation processes are implemented.
- Avatar MVP uses Rive or Lottie states: idle, listening, thinking, speaking, paused, error.

### Safety

- Guardian controls where a child uses the app.
- Age-appropriate content policy and escalation to trusted adults.
- No secret-keeping.
- No autonomous calls, messages, purchases or consequential actions.
- Every external action requires server authorization and appropriate confirmation.

## 5. Non-functional requirements

- Strict tenant and agent isolation.
- Encryption in transit and at rest where supported.
- Reliable asynchronous processing.
- Observability and audit trails.
- Accessible mobile UI.
- Configurable quotas and cost controls.
- Data export/deletion and retention policy.
- Backup and disaster-recovery plan.
- Rate limiting and abuse prevention.

## 6. Out of scope for first release

- Autonomous always-on wake word.
- Holographic/3D avatar.
- Model fine-tuning per family.
- Automatic cross-agent memory sharing.
- Unsupervised calling or messaging.
- Open-ended third-party plugin execution.
- Guaranteed offline speech recognition across all Android devices.

## 7. Acceptance criteria

The product is not launch-ready until all critical requirements in `11_TESTING_AND_RELEASE.md` pass, especially cross-user and cross-agent isolation, billing entitlement verification, deletion, child safety and backup/restore tests.
