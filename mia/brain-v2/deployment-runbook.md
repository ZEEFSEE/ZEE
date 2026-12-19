# MIA Brain V2 — Deployment Runbook

## Current release gate

This branch contains architecture and contract artifacts only. The target Supabase project is
`oqhdqdigxugbwblgkknb`. The project has not yet been accessible through the connected Supabase
accounts, so no database audit, migration, seed, function deployment, or production cutover has run.

**Do not interpret this runbook as a completed deployment.**

## Non-negotiable runtime boundaries

- AGNES is the only chat model/API path.
- Chat remains the priority; all non-chat work is dormant unless explicitly requested.
- No minute-level polling, scheduled cognition, background consolidation, prefetch, or recurring scans.
- Existing production identity and memory remain authoritative; do not rewrite or bulk-copy them.
- Preserve append-only source records. Derived summaries must retain source-event references.
- No second memory store and no changes to the existing Mia chat endpoint, API keys, or personality.
- All schema and runtime changes must be reviewed, reversible, and independently verified.

## Phase 0 — access and read-only audit (required)

1. Connect a Supabase account that can access project `oqhdqdigxugbwblgkknb`.
2. Verify project identity, region, status, and PostgreSQL version.
3. Inventory schemas, tables, columns, constraints, indexes, RLS policies, grants, views, and sequences.
4. Inventory database functions, triggers, extensions, Realtime publications, Edge Functions, and scheduled jobs.
5. Inspect recent logs and usage evidence for recurring reads/writes and high-frequency invocations.
6. Record table row counts and approximate sizes without exporting sensitive row contents.
7. Produce an audit report and a proposed minimal schema; make no changes during this phase.

## Phase 1 — isolated schema design

- Validate the cognitive event contract against synthetic examples only.
- Define a minimal append-only event ledger and derived-state boundaries only after the audit.
- Use stable source identifiers and idempotency keys; avoid duplicate ingestion.
- Keep private schemas private; enable RLS on exposed tables and write policies for the actual access model.
- Do not add triggers or cron jobs merely to make the architecture appear continuously active.
- Prefer request-scoped reads and bounded retrieval over whole-history scans.

## Phase 2 — isolated implementation

- Apply reviewed migrations only to an isolated development environment.
- Use synthetic fixtures; never copy production personal memories into test fixtures.
- Test authorization, RLS, append-only behavior, idempotency, retention, and rollback.
- Verify that no scheduled jobs or polling loops were introduced.
- Measure query count and bytes read for a representative chat turn.

## Phase 3 — shadow evaluation

- Keep the existing AGNES chat path unchanged.
- Run the new cognition layer in shadow mode with no user-visible writes or actions.
- Compare continuity, retrieval relevance, latency, query volume, and failure behavior.
- Require evidence that the new path does not increase background activity or destabilize chat.

## Phase 4 — production approval and cutover

Production deployment requires a separate explicit approval after the audit and shadow report.
Before cutover, prepare a tested rollback procedure and confirm the exact migration diff.
Do not migrate or delete old data as part of initial activation.
