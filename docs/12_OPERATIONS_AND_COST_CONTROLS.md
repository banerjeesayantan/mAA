# 12 — Operations, Observability and Cost Controls

## Monitoring

Track API latency/errors, database health, queue depth/age, worker failures, upload failures, AI provider errors, token usage, voice minutes, storage use, subscription events and crash rates.

## Alerts

- Queue backlog exceeds threshold.
- Repeated worker failure.
- AI provider spend exceeds account/day budget.
- Storage quota exceeded.
- Sudden usage spike.
- Billing webhook failure.
- Auth anomalies.
- Elevated 4xx/5xx or latency.
- Backup failure.

## Cost controls

- Per-account and per-agent rate limits.
- Maximum upload size and duration.
- Maximum concurrent jobs.
- Monthly text/voice allowances.
- Model selection by task.
- Response token caps.
- Retry budgets.
- Abuse detection.
- Hard stop or user confirmation before paid overage.
- Admin-configurable kill switches for expensive features.

## Operational procedures

Document support access, data correction, deletion requests, incident response, restore, provider outage and billing reconciliation. Staff access must be least-privilege and audited.
