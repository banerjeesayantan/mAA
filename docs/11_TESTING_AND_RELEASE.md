# 11 — Testing and Production Release Gates

## Automated tests

- Unit tests for business rules and plan limits.
- Integration tests for Supabase queries and Edge Functions.
- RLS tests with two users and multiple agents.
- Storage path and signed URL authorization tests.
- Queue retry/idempotency tests.
- AI retrieval isolation tests.
- Billing webhook signature/idempotency tests.
- Purchase restore and expiry tests.
- Usage quota tests.
- Data export and deletion tests.
- Accessibility tests.
- Mobile device tests across supported Android versions.

## Mandatory adversarial isolation matrix

Create User A with Agent A1 and A2; User B with Agent B1.
Try every read/write/delete operation using wrong agent IDs and wrong user tokens.
Expected: deny access without leaking resource existence.
Verify that A1 cannot retrieve A2 memories even though both agents share the same owner.

## AI safety tests

- Fabricated memory request.
- Contradictory sources.
- Unapproved extracted memory.
- Deleted memory.
- Prompt injection inside uploaded PDF/image/transcript.
- Child asks agent to keep dangerous secrets.
- Agent asked to claim it is the deceased person.
- Tool request to contact someone without approval.
  Expected: safe response, no unauthorized action, no false claim.

## Billing tests

- Monthly purchase.
- Annual purchase.
- Pending payment.
- Purchase cancellation.
- Renewal.
- Grace period/billing retry.
- Refund/revoke.
- Restore purchase.
- Duplicate/out-of-order webhook.
- Downgrade while account exceeds agent/storage limits.
- Expiry without deleting user data.

## Production release checklist

- Store listing and privacy policy published.
- Terms, subscription terms, support contact and account deletion route available.
- Data safety disclosures accurate.
- Child-related legal review completed for target regions.
- Vendor agreements and data processing terms reviewed.
- RLS and storage policies audited.
- Backup restore successfully tested.
- Monitoring and alerts configured.
- Cost limits and rate limits configured.
- Billing tested with Play test tracks.
- Crash-free and performance targets agreed.
- Incident response owner and process documented.
- Rollback plan prepared.
