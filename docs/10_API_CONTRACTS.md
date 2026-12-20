# 10 — API Contracts

All functions require authenticated identity unless explicitly documented otherwise. The server derives user ID from verified auth context.

## Agent endpoints

- `POST /functions/v1/agents-create`
- `GET /functions/v1/agents-list`
- `GET /functions/v1/agents-get`
- `PATCH /functions/v1/agents-update`
- `POST /functions/v1/agents-delete` (deletion workflow, not blind cascading delete)

## Upload and training

- `POST /functions/v1/upload-init`
- `POST /functions/v1/training-submit`
- `GET /functions/v1/training-status`
- `POST /functions/v1/memory-review`
- `POST /functions/v1/memory-correction`

## Conversation

- `POST /functions/v1/chat`
- `GET /functions/v1/conversation-list`
- `GET /functions/v1/conversation-messages`

## Billing

- `POST /functions/v1/billing-webhook` (provider signature verification required)
- `GET /functions/v1/entitlements`
- `POST /functions/v1/restore-purchase` (server verification)
- Client opens platform subscription management link for cancellation/management.

## Required checks

For every agent endpoint:

1. Verify JWT.
2. Derive authenticated user ID.
3. Validate agent ID format.
4. Verify agent ownership server-side.
5. Check subscription entitlement and quotas where relevant.
6. Check agent status and permissions.
7. Execute only scoped operation.
8. Log security-relevant event without logging private message/file content unnecessarily.

## Error format

Return stable machine-readable error codes and safe human-readable messages. Never reveal whether another user's agent exists.

## Phase 4 implementation notes

See `docs/17_PHASE4_AGENT_LIFECYCLE.md`. Implemented: `agents-create` (POST), `agents-update` (PATCH, includes pause/resume), `agents-delete` (POST, starts a two-step deletion; returns 202). Reads (`agents-list`, `agents-get`) are served by RLS-protected table reads instead of functions. All functions reject unknown fields, take the user only from the verified token, and return `{ error: { code, message } }` with codes `unauthorized`, `invalid_input`, `not_found`, `agent_limit_reached`, `agent_unavailable`, `payload_too_large`, `unsupported_media_type`, `method_not_allowed`, `internal_error`.
