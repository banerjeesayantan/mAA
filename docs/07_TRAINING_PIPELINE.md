# 07 — Training and Concurrent Ingestion

## Terminology

In this product, "training" means ingesting and organizing source material into a searchable, reviewable knowledge collection. It does not mean fine-tuning a foundation model.

## Pipeline

1. Client requests upload authorization for a specific agent.
2. Backend verifies owner, subscription quota, file type, size and permission declaration.
3. Upload to private Storage path scoped to user and agent.
4. Create a job row and queue message transactionally where possible.
5. Worker claims job with lease/visibility timeout.
6. Extract text, metadata, OCR, transcription or selected video frames.
7. Generate candidate memories with source references.
8. Mark candidates for review or auto-approve only narrowly defined low-risk metadata.
9. Generate embeddings for eligible memories.
10. Publish a new knowledge version.
11. Notify the client via authorized Realtime event.
12. Retain job and error metadata for support and retry.

## Job states

uploaded, queued, processing, needs_review, ready, failed, canceled, deletion_pending, deleted.

## Reliability

- Idempotency key per upload/job.
- Retry with bounded exponential backoff.
- Dead-letter/terminal failure state.
- Worker lease and timeout.
- Per-account concurrency and cost quotas.
- File checksum to avoid accidental duplicate processing.
- Record provider/model version and processing timestamps.
- Never mark a job ready before embeddings and publication complete.

## Isolation

Every job contains agent_id and owner_user_id. The worker revalidates ownership and agent state. A worker must never infer an agent from a filename or client metadata alone.

## Heavy media

Do not assume Edge Functions are suitable for unlimited video/audio processing. Define file size/duration caps and move heavy jobs to a dedicated worker when needed.
