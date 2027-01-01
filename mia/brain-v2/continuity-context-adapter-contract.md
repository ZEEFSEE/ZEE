# MIA Brain V2 — Continuity Context Adapter

**Status:** isolated pure-function adapter and synthetic tests; not connected to production chat, Supabase, or legacy databases.

## Purpose

Build one compact continuity packet from explicitly supplied, approved identity snapshots and memory references. The adapter performs no I/O and does not fetch or infer missing data.

## Acceptance rules

- Identity must match the requested resident, be marked `approved`, carry a version, snapshot, and evidence references, and have no unresolved conflict.
- Legacy identity evidence is rejected unless every identity evidence reference is explicitly present in the request's approved source allowlist.
- Every memory reference must match the resident, be approved, be within an explicitly allowed privacy scope, have an allowlisted source ID, confidence at or above the configured threshold, a valid and sufficiently recent timestamp, and content.
- Private/family/world scopes are not interchangeable. The caller must explicitly grant each scope.
- Missing or rejected information is reported as an exclusion or identity status; it is never replaced with invented facts.
- Item count, per-item characters, total characters, confidence, and age are bounded.
- Legacy auto-import is always false. A new genesis session is not populated from old history by default.

## Default bounds

- 6 memory references
- 900 characters per reference
- 3,600 total content characters
- confidence >= 0.65
- age <= 730 days

## Verification

Run:

```sh
node --test mia/brain-v2/tests/continuity-context-adapter.test.mjs
```

These tests use synthetic fixtures only. Passing them does not prove production source authorization, data correctness, live chat continuity, or deployment readiness.

## Not included

No Supabase queries, network calls, model calls, storage writes, telemetry, retries, timers, polling, cron, workers, or frontend changes.
