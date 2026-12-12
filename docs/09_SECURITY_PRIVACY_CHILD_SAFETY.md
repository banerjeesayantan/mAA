# 09 — Security, Privacy and Child Safety

## Security baseline

- Separate dev, staging and production environments.
- RLS enabled on every exposed table.
- Private storage buckets.
- Short-lived signed URLs.
- Server-only secrets.
- TLS and provider-supported encryption at rest.
- MFA for privileged staff and account owners where available.
- Rate limits and abuse detection.
- Audit events for sensitive operations.
- Backups with documented restore tests.
- Dependency and secret scanning.
- No production data in development.
- Incident response and breach notification plan.

## Privacy

- Collect minimum necessary data.
- Explain purposes, processors, retention and deletion.
- Obtain appropriate rights/consent for uploaded material and likeness.
- Voice cloning is disabled until specific consent/authority and legal review exist.
- No training provider may use private content for model improvement unless an explicit, informed, legally valid opt-in is designed and approved; default is no such use.
- Provide export and deletion.
- Define backup deletion windows and explain them honestly.
- Do not claim end-to-end encryption unless the architecture truly provides it.

## Child safety

The product may process highly sensitive family and child data. Before enabling child-directed use or onboarding minors, obtain specialist legal review for each launch jurisdiction, including consent age, parental consent, data minimization, retention, advertising restrictions and child safety obligations.

Product controls:

- Guardian-managed child profile and permissions.
- Age-appropriate model and content controls.
- No targeted advertising to children.
- No secret-keeping or isolation from trusted adults.
- No emotionally coercive engagement patterns.
- Clear AI identity disclosure.
- Safe escalation to a trusted adult.
- Restrict external actions and contact access.
- Guardian access and auditability designed without exposing unnecessary private conversation details.
- Easy pause and account deletion mechanisms.

## AI representation

Never state or imply that the agent is the real person, is alive, can communicate with the deceased, or has independent feelings or memories beyond the provided data. Use language such as "AI companion based on family-provided memories."

## Security review gates

- RLS review.
- Storage policy review.
- Edge Function authorization review.
- Secret scan.
- Dependency scan.
- Penetration test appropriate to risk.
- Data export/deletion test.
- Incident response tabletop.
- Vendor DPA and subprocessors review.
