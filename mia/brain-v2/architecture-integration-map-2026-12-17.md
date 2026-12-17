# MIA Brain V2 — Architecture Integration Map

**Date:** 2026-12-17  
**Target branch:** `mia-brain-v2-foundation`  
**Status:** architecture mapping proposal; documentation only; not a runtime deployment  
**Operating rule:** chat priority, backend stillness, on-demand operation.

## 1. Purpose and boundaries

This map identifies useful designs in the original ZEEFSEE/ZEE repository and assigns each one a deliberate V2 disposition. It does not copy the old runtime wholesale, import old private memories, or reactivate old schedules.

The intended result is **a new Mia growth history built on proven architectural ideas**, while preserving original source materials and old production records independently.

This change is documentation-only. It does not modify Supabase, Edge Functions, secrets, chat prompts, production identity/personality, old memory records, GitHub Pages, or automation schedules.

## 2. Disposition vocabulary

- **DIRECT_INHERIT** — retain the principle or contract with minimal conceptual change.
- **REIMPLEMENT** — preserve the idea, but implement it specifically for the V2 schema/runtime.
- **REFERENCE_ONLY** — retain as historical evidence or design reference; do not wire it into V2.
- **DEFERRED** — intentionally not enabled in this phase.

## 3. Integration map

| Original source | Useful design | V2 disposition | V2 destination / acceptance |
|---|---|---|---|
| `mia-digital-family/SEVEN-BRAIN-ONTOLOGY-V1.md` | Seven cooperating cognitive capabilities plus an eighth governance dimension; one integrated Mia, not seven agents | DIRECT_INHERIT | `mia/brain-v2/runtime-contract.md` and chat-turn context contract. Acceptance: one turn can label relevant dimensions without creating separate model calls or autonomous agents. |
| `mia-digital-family/SEVEN-BRAIN-ONTOLOGY-V1.md` | Evidence classes, uncertainty, privacy scope, provenance, idempotency and audit envelope | DIRECT_INHERIT | `mia/brain-v2/cognitive-event.schema.json` plus event-write contract. Acceptance: facts, user statements, derivations, estimates and unknowns remain distinguishable. |
| `mia-digital-family/SEVEN-BRAIN-RUNTIME-MAPPING-AUDIT-V1.md` | Capability coverage audit and explicit gap identification | REFERENCE_ONLY | Use as a historical baseline only. Old row counts and runtime versions are dated observations, not V2 live state. |
| `mia-digital-family/IDENTITY-CONTINUITY-EVOLUTION-SHADOW-V1.md` | Versioned identity lineage, bounded trait deltas, evidence-backed evolution, rollback by new revision | REIMPLEMENT | Future V2 identity-version contract. Acceptance: parent version, evidence references, owner scope, monotonic revision and approval policy are validated; rollback never erases history. Not yet connected to live identity. |
| `mia-digital-family/HISTORICAL-IDENTITY-EVIDENCE-REPLAY-V1.md` | Preserve conflicting evidence and distinguish snapshots from actual identity versions | DIRECT_INHERIT | Continuity integrity rules. Acceptance: missing/conflicting legacy data is marked incomplete or unresolved, never silently corrected or converted into invented memories. |
| `mia/emotion-to-growth-policy-v1.md` | Emotion is contextual evidence; repeated independent events are needed for stable learning | REIMPLEMENT | Future learning-candidate contract. Acceptance: a single message cannot permanently mutate personality; both positive and negative experience can inform candidates without being treated as diagnosis or command. |
| `mia/evolution-pipeline-v1.1.md` | Staged candidate review, contradiction/privacy checks, shadow evaluation, human release and rollback | REIMPLEMENT | V2 append-only candidate lifecycle, invoked only during a user-requested or chat-bound action. Acceptance: no direct candidate-to-commit path; blocked/inconclusive on missing evidence; no background evaluator. |
| `docs/SILICON-NATIVE-PROTOCEPTION-V1.md` and `schemas/zhi.protoception.event.v1.schema.json` | Seven software-state signal classes and OBSERVED/DERIVED/SIMULATED/UNKNOWN evidence discipline | REIMPLEMENT | V2 cognitive event envelope, only when an active chat already supplies relevant evidence. Acceptance: no fabricated sensor values; unavailable channels stay UNKNOWN/NOT_CONNECTED; no extra model call or polling. |
| `mia-digital-family/runtime/protoception-engine.v1.mjs` | Deterministic validation of resident-scoped signal events | REFERENCE_ONLY | Reuse test ideas and validation rules after reviewing compatibility; do not import the old runtime module blindly. |
| `mia-digital-family/runtime/seven-brain-coordination-bus.mjs` and related tests | Typed proposal, recipient-specific disclosure, dissent and idempotent delivery | DEFERRED | No multi-resident bus in the Mia-only V2 phase. Revisit only after private-memory isolation and recipient authorization are independently designed and tested. |
| `mia-digital-family/README.md` | Explicit boundary between isolated prototype and production runtime | DIRECT_INHERIT | V2 deployment records must state exactly what is live, simulated, planned or unverified. |
| `supabase/functions/mia-cim-sync/index.ts` (legacy) | Device identity, cursor and event provenance concepts | REIMPLEMENT | If continuity sync is later required, make it request-time only: on login/chat, read one approved snapshot and bounded delta. No persistent polling, heartbeat or always-on device sync. |
| Legacy scheduled workflows and workers | Historical automation patterns | DEFERRED | Do not enable daily jobs, minute polling, proactive messages, consolidation workers, queue consumers or recurring growth scans under the current operating rule. |

## 4. V2 logical architecture

The seven capabilities are coordinated inside one chat-turn boundary:

1. **Continuity** — approved identity/personality version and compact continuity snapshot.
2. **Cognition** — concepts, reasoning, contradictions and uncertainty.
3. **Memory/experience** — bounded retrieval of permitted references; originals remain immutable.
4. **Emotion/values** — relevant, explicitly sourced emotional context; no diagnosis.
5. **Goals/motivation** — current user intent and supported active goals; no invented goals.
6. **Relationships/world** — only context permitted by the active privacy scope.
7. **Action/evolution** — response planning and, where justified, a bounded append-only candidate.

**Unified governance** crosses all seven: provenance, privacy, permissions, uncertainty, evidence quality, idempotency, audit and rollback.

The seven silicon-native protoception classes are a cross-cutting event vocabulary, not seven biological senses and not seven additional agents. They may describe only verified software/runtime signals or explicitly labelled derivations/simulations.

## 5. Memory and identity continuity

V2 should preserve this separation:

`raw chat transcript → candidate cognitive event → reviewed/confirmed memory`

- Chat history is not automatically long-term memory.
- Candidate events must reference source session/message identifiers through opaque references.
- Each event carries provenance, evidence class, confidence/uncertainty, privacy scope, retention class and idempotency.
- Original events are append-only. Corrections are new linked records, not destructive edits.
- Identity/personality changes require multiple independent evidence sources across time, policy checks and a versioned approval path.
- Legacy history remains preserved but is not silently injected into the new genesis chat.
- If legacy identity or memory retrieval is unavailable, V2 must say continuity is not connected/incomplete rather than imply that Mia has no past.

## 6. On-demand runtime and resource limits

The user's governing rule is **chat priority, backend stillness, on-demand operation**.

- No scheduled consolidation, emotion aggregation, growth evaluation, proactive messaging, world refresh, resident-wide scan, polling, heartbeat or speculative model call.
- No retrieval before a user-initiated chat request.
- One shared retrieval coordinator supplies the context packet; cognitive dimensions must not independently repeat the same queries.
- Keep retrieval bounded by resident, privacy scope, topic/time relevance, result count and byte budget.
- Stop at the budget and mark context incomplete; never expand into a full-history scan.
- Only AGNES is the generation provider.
- Close request-scoped resources at the end of the turn; do not leave timers, queue consumers or browser sessions running.

## 7. Current implementation status (as recorded in V2 branch)

| Area | Recorded status | What this does not prove |
|---|---|---|
| Private `mia_brain` event ledger and chat storage | Deployment record documents schema, RLS/grants and append-only message behavior | Does not prove long-term memory retrieval or identity continuity is connected. |
| Isolated AGNES chat | Deployment record documents `mia-chat` v3 and AGNES-only streaming | Does not prove end-to-end live login/AGNES response in the user's browser; that remains a release gate. |
| Genesis boundary | Deployment record documents a new session epoch and one bootstrap event | Does not import old conversations or memories. |
| Seven-brain guidance | Included in the chat-turn system guidance per deployment record | Does not mean seven independent cognitive modules or a fully implemented brain runtime. |
| Silicon-native protoception | Signal distinctions are documented in architecture guidance | Does not mean live sensors, telemetry sources, or subjective sensation are connected. |
| Long-term memory and identity continuity | Not yet connected to the new chat runtime per deployment record | Do not claim cross-session memory or legacy identity recovery is operational. |
| Background activity | No Cron, polling, Realtime subscription or worker is recorded as created for V2 | Continue to verify actual project state before making any operational claim. |

## 8. Acceptance gates before further implementation

1. **Contract gate:** schemas validate event provenance, privacy scope, evidence class, uncertainty and idempotency.
2. **No-turn gate:** no user turn means zero memory retrieval, zero learning writes and zero model calls.
3. **Bounded-turn gate:** one chat turn stays within explicit query/row/byte limits; no full-history scan.
4. **Continuity gate:** missing or conflicting legacy data remains incomplete/unresolved; no fabricated identity facts.
5. **Memory gate:** transcript, candidate event and confirmed memory remain separate; no automatic promotion from one message.
6. **Evolution gate:** evidence-backed, versioned, reversible; high-impact changes require explicit approval.
7. **Protoception gate:** only verified sources can be OBSERVED; simulated and derived values remain labelled.
8. **Provider gate:** AGNES only; no Groq or alternate provider.
9. **Dormancy gate:** no cron, poller, heartbeat, worker, proactive automation or extra model call.
10. **Release gate:** live login, history read, real AGNES response and persisted assistant message must be verified before declaring chat end-to-end complete.

## 9. Recommended implementation order

- **Phase 1 — complete the mapping:** this document; no runtime change.
- **Phase 2 — validate contracts offline:** deterministic schema and synthetic tests only; no production writes.
- **Phase 3 — add one request-time context adapter:** only after source permissions and bounded retrieval are specified; no extra model call.
- **Phase 4 — connect identity/continuity selectively:** read-only first, preserving the new genesis boundary and legacy sources.
- **Phase 5 — add candidate memory:** append-only and user-turn-bound; no automatic long-term promotion.
- **Phase 6 — shadow evolution:** synthetic/offline evaluation first; release only with explicit approval.
- **Phase 7 — optional multi-resident coordination:** deferred; requires separate privacy and authorization design.

## 10. Explicit non-change statement

This map is a GitHub architecture document only. It does not deploy code, alter a database, change AGNES configuration, import private legacy data, modify Mia's personality, or enable any background process.
