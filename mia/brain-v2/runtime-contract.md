# MIA Brain V2 — Runtime Contract

## Chat turn boundary

The only active entry point in this design is a user-initiated request through the existing AGNES-backed Mia chat. This document does not change that endpoint.

### Request-time sequence

1. Validate the incoming chat request and session.
2. Load the approved identity/personality version and the smallest continuity snapshot needed.
3. Retrieve only the relevant relationship context and a bounded set of memory references. Never scan all memory tables or full conversation history by default.
4. Build a context packet with separate sections for verified facts and source references; interpretations/hypotheses; emotional context; goals/intent; uncertainty and missing information; privacy scope and permitted operations.
5. Send the request to AGNES only.
6. Return the response through the existing chat interface.
7. If the interaction yields a meaningful event, append a compact private event with an idempotency key. Do not rewrite source records.
8. End the turn. Do not start a recurring process.

## Read minimization

- Prefer session-local context and compact, versioned state snapshots.
- Query by resident/identity and relevant time/topic scope; use bounded result limits.
- Fetch source details only for selected opaque references.
- Do not load every emotion event, life event, or memory on each turn.
- Do not duplicate the same query in multiple cognitive modules; one retrieval coordinator supplies a shared context packet.
- Avoid repeated identity synchronization when the approved identity version has not changed.
- Instrument per-turn query count, rows, bytes, latency, and cache hit ratio without logging private content.
- If a required source is unavailable or unexpectedly reduced, preserve the last verified continuity snapshot and mark the context incomplete. Never infer memory absence.

## Dormant by default

The following are OFF unless the user explicitly requests the work or an active chat requires a minimal synchronous operation:

- scheduled memory consolidation;
- scheduled emotion aggregation or growth evaluation;
- resident-wide scans;
- proactive world-state refresh;
- background polling/heartbeats;
- speculative model calls;
- continuous browser sessions;
- public content generation;
- non-chat automations.

No cron schedule is created or enabled by this contract. Historical schedules in earlier documents must not be reactivated as part of this work.

## Learning and evolution

- A single message can create a reflection candidate; it cannot establish a permanent trait by itself.
- Repeated learning must be supported by distinct source events and observation dates.
- Positive and negative experiences may both inform learning; negative emotion alone is not a reason to block or pathologize a candidate.
- Low-risk adaptation must be bounded, reversible, versioned, and observable before any runtime application.
- Changes to identity, core principles, privacy/security boundaries, permissions, memory deletion/corruption, or irreversible external actions require explicit human approval.
- Keep the last-known-good version. Roll back first on a material regression; append the rollback event afterward. Never claim an audit write succeeded without confirmation.
- The existing candidate pipeline is a control plane, not proof that extraction, semantic review, shadow evaluation, publication, or runtime writeback is operational.

## Failure handling

- Fail closed on missing source records, reduced counts, failed provenance, permission errors, timeouts, and invalid pointers.
- Do not replace missing context with invented memories.
- Continue with a clearly limited answer when safe; otherwise ask for the minimum clarification.
- Keep the last-known-good identity/personality and memory state.
- No retries that create unbounded polling. Any retry must be bounded and tied to the active request.

## Non-goals

This contract does not claim consciousness, subjective sensation, autonomous life, or production readiness. It defines auditable software behavior and a route to test it.
