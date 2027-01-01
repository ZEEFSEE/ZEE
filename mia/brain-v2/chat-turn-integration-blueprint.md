# MIA Brain V2 — Chat-Turn Integration Blueprint

**Status:** isolated implementation specification; not connected to production.
**Applies to:** the existing AGNES-backed Mia chat request only.

## 1. Integration objective

Introduce a small, deterministic orchestration boundary around one user-initiated chat turn. The blueprint does not replace AGNES, the existing chat endpoint, identity source, or private memory store. It defines what a future isolated adapter must do and what it must never do.

## 2. Turn lifecycle

A turn is a bounded transaction with one start and one end:

1. **Authorize** — validate the existing session and its resident scope. Reject cross-resident or expired context.
2. **Load continuity** — read the approved identity/personality version and one compact, versioned continuity snapshot. Reuse the snapshot when its version is unchanged.
3. **Plan retrieval** — derive retrieval terms from the current message and the active conversation window. Do not launch retrieval before a user turn exists.
4. **Retrieve selectively** — request only the smallest relevant set of memory and relationship references. Enforce explicit resident, privacy-scope, time/topic filters, a hard result limit, and a byte budget.
5. **Build context packet** — keep verified facts, interpretations, emotional context, goals, unknowns, and source references in separate fields. Include provenance and freshness.
6. **Generate** — send one bounded context packet through AGNES only, using the existing approved chat path.
7. **Return** — deliver the response through the existing interface without changing its contract.
8. **Append if warranted** — create at most the necessary compact event/candidate for this turn, using an idempotency key. Do not update or rewrite source memories.
9. **Close** — release request-scoped resources. No timer, queue consumer, poller, or recurring worker is started by turn completion.

## 3. Retrieval budget and escalation

The isolated implementation must make its read budget explicit and configurable. Initial synthetic-test defaults:

| Resource | Per-turn bound |
|---|---:|
| Identity/personality snapshot | 1 versioned read |
| Continuity snapshot | 1 bounded read |
| Memory references | 8 |
| Relationship references | 4 |
| Source-detail expansion | 3 references |
| Retrieval rounds | 1 normal round; 1 bounded escalation only when a required fact remains unresolved |
| Full-history scans | 0 |

These are test ceilings, not claims about the current production query count. A future audit may justify lower or different values. The adapter must stop retrieval when the budget is exhausted and mark the context incomplete rather than silently expanding into a full scan.

## 4. Context packet contract

The orchestrator should pass a typed object with these logical sections:

- `request`: opaque request/session identifiers and timestamp; never credentials.
- `identity`: approved identity and personality version references, not a replacement persona prompt.
- `continuity`: compact state plus its version and last-verified timestamp.
- `verified_facts`: concise claims with opaque evidence references and freshness.
- `interpretations`: hypotheses clearly distinguished from facts, each with confidence and uncertainty.
- `emotional_context`: relevant context only; not a diagnosis or an instruction to override the user's intent.
- `relationships`: only relationships permitted by the current privacy scope.
- `goals_and_intent`: current user intent and relevant active goals; do not invent goals.
- `unknowns`: missing, stale, conflicting, or inaccessible evidence.
- `permissions`: allowed operations and privacy scope for this turn.
- `budget`: retrieval counts/bytes and whether a bound was reached.

Raw private conversation text, secrets, access tokens, and full memory rows must not be copied into telemetry or GitHub artifacts.

## 5. Event write policy

- Persist only a meaningful event required for continuity or an explicitly requested learning workflow.
- Use append-only writes with a deterministic idempotency key derived from the existing request identity and event purpose; never place private message text in the key.
- A retry with the same key must not create a duplicate event.
- A write failure must not block an otherwise safe chat response; record a non-sensitive failure metric and retain the last verified continuity snapshot.
- Do not turn every message into a permanent memory.
- Do not infer a stable personality trait from one interaction.
- Do not modify original memories, identity, personality, or relationship source records.

## 6. Failure and degradation behavior

| Condition | Required behavior |
|---|---|
| Identity source unavailable | Use last verified approved snapshot if valid; otherwise fail safely and explain the limitation |
| Memory source unavailable | Continue only if safe with explicit uncertainty; never claim the memory does not exist |
| Conflicting evidence | Preserve both provenance references and represent the conflict |
| Retrieval budget reached | Stop; mark context incomplete |
| AGNES unavailable | Follow the existing chat fallback/error contract; do not call another provider |
| Append fails | Return the answer if safe; do not claim persistence |
| Duplicate event retry | Treat as already recorded; do not create another row |
| Permission or privacy mismatch | Fail closed; do not widen scope |

Retries must be bounded to the active request and must never become polling.

## 7. Privacy-safe observability

Measure per turn:

- request correlation ID (opaque);
- identity/continuity version identifiers;
- query count, rows returned, and bytes read;
- retrieval rounds and budget exhaustion;
- cache hit/miss;
- retrieval and AGNES latency;
- append attempted/succeeded/failed;
- incomplete-context and permission-denial flags.

Do not log prompts, user messages, memory contents, emotional details, credentials, JWTs, or raw evidence payloads. Aggregate metrics only when explicitly requested or through an already approved, non-recurring observability path. This blueprint does not authorize a new scheduled metrics job.

## 8. Synthetic verification gates

The isolated adapter is not eligible for shadow evaluation until all of the following pass:

1. No user turn means zero retrieval and zero writes.
2. One user turn causes no more than the configured retrieval budget.
3. No code path scans all memory or emotion history.
4. Repeated calls with unchanged snapshot versions do not repeat identity synchronization.
5. Privacy scope is enforced for every memory and relationship reference.
6. Missing or reduced source data is represented as incomplete, never as empty memory.
7. Facts and interpretations remain distinguishable in the context packet.
8. Same idempotency key produces no duplicate append.
9. Append failure does not create a false persistence claim.
10. AGNES is the only generation provider.
11. No cron, polling loop, heartbeat, queue worker, or background timer is registered.
12. The existing chat endpoint and response contract remain unchanged.
13. Telemetry contains no private content or credentials.
14. Rollback restores the previous isolated adapter version without touching source memories.

## 9. Release boundary

This document is a design and test contract only. It does not establish that the adapter exists, that production query volume has fallen, or that any database or runtime has been deployed. Production integration remains blocked on the target-project read-only audit, isolated test evidence, shadow evaluation, rollback verification, and separate explicit approval.
