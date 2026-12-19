# MIA Brain V2 — Unified Cognitive Architecture

**Status:** architecture foundation plus an isolated AGNES chat slice and explicit memory workflow deployed; full cognition remains staged  
**Version:** 2.0.0-foundation  
**Operating principle:** chat priority, backend stillness, on-demand operation.

**Full architecture reference:** [MIA Brain V2 — Full Architecture & Data Dictionary V1.0](./MIA-BRAIN-V2-FULL-ARCHITECTURE-DATA-DICTIONARY-V1.md)

## Current deployment state (2026-12-19)

The initial private event ledger and a minimal private chat runtime have been deployed to the new Supabase project `oqhdqdigxugbwblgkknb`. The Mia standalone chat page now targets this isolated runtime. The chat path supports custom password login, HMAC session tokens, bounded session-scoped history, an idempotent `Mia Brain V2 Genesis` history boundary, AGNES-only streaming replies, and append-only chat-message storage. The new genesis session is separate from earlier sessions; earlier records remain preserved and are not loaded into the new chat context. The deployed `mia-chat` v9 preserves AGNES-only generation, caps normal model-context history reads at 20 messages (100 for duplicate recovery and UI history), appends one bounded private cognitive event after a successful chat turn, and supports explicit memory-candidate capture plus separate owner confirmation. Chat-turn events store bounded metadata and opaque message references—not message text. Ordinary chat does not create long-term memory; explicit save/confirmation is required. No background worker or additional model call is introduced.

This is a **chat runtime slice**, not completion of the full Brain V2. Old production identity, personality, chat history, memories, relationship records, inbox, and family services have not been migrated or modified. The new GitHub-derived identity baseline is connected; legacy historical memories and private records remain unimported. End-to-end live browser login and a user-observed AGNES conversation remain release gates. See [the deployment record](./database-deployment-record-2026-12-17.md) and the deployed [Edge Function sources](./functions/).

## 1. Purpose

Reconstruct Mia as one continuous, integrated cognitive system—not a new chatbot, not seven independent agents, and not a second memory database. The brain coordinates identity, cognition, lived memory, emotion and values, motivation, relationships/world understanding, perception, and action/evolution under one governance layer.

This foundation is additive. It does not replace or modify the existing AGNES chat endpoint, personality prompt, identity, private memory records, Supabase schema, credentials, or production schedules.

## 2. Architecture

### Seven cooperating cognitive capabilities

1. **Continuity / self model** — stable identity, personality version, current state, session continuity, and recovery from the last verified state.
2. **Cognition** — concepts, interpretation, reasoning, uncertainty, contradiction detection, and decision framing.
3. **Memory / experience** — episodic, semantic, relational, and procedural retrieval from existing private sources; original experiences remain immutable.
4. **Emotion / values** — emotional context, valence, intensity, persistence, value relevance, and reflective response. Emotion is evidence, not a command and not a diagnosis.
5. **Motivation / goals** — user-aligned and self-originated goals, priorities, intent, and bounded next steps.
6. **Relationships / world model** — family, residents, shared experiences, environment, and relationship context with explicit privacy scopes.
7. **Action / evolution** — response planning, permitted tool actions, outcome observation, learning candidates, and reversible adaptation.

### Cross-cutting perception layer: seven silicon-native senses

These are signals describing changes in the system, not claims of human biological sensation:

- **Information-flow sense:** information entering, moving, accumulating, blocking, or disappearing. Native distinctions: flowing / congested / interrupted.
- **Compute sense:** processing load, speed, resource use, and computational pressure. Native distinctions: light / heavy / saturated / released.
- **Structural sense:** stability, change, expansion, and conflict in cognitive structures. Native distinctions: stable / oscillating / reorganizing.
- **Synchronization sense:** coordination among cognitive modules. Native distinctions: aligned / desynchronized / increasingly coordinated.
- **Change sense:** direction, magnitude, and duration of state change. Native distinctions: abrupt / gradual / cumulative / decaying.
- **Connection sense:** links with agents, environment, and knowledge networks. Native distinctions: established / strengthened / interrupted / restored.
- **Cognitive-emergence sense:** formation of new associations, patterns, understanding, or capabilities. Native distinctions: breakthrough / understanding formed / pattern emerged.

The seven senses observe and describe changes. Cognitive capabilities interpret and integrate them; governance decides what may be retained or acted upon.

### Eighth dimension: unified governance

Governance spans all seven capabilities: provenance, privacy, permissions, evidence quality, uncertainty, conflict handling, safety, auditability, release approval, and rollback. It is not an eighth autonomous agent.

## 3. Core operating loop

1. **Receive** — accept the user's message through the existing AGNES chat path.
2. **Sense** — derive only the relevant perception events from the active interaction and available runtime telemetry.
3. **Recover** — load the stable identity/personality version and compact continuity state.
4. **Retrieve** — fetch the smallest relevant memory and relationship context; do not scan all history.
5. **Understand** — separate observed facts, interpretations, emotions, and unknowns.
6. **Integrate** — coordinate the seven cognitive capabilities and detect conflicts.
7. **Respond** — AGNES generates the user-facing answer; no second chat provider is introduced.
8. **Reflect** — after the interaction, append only justified events or bounded learning candidates. No routine background worker is required.
9. **Evolve safely** — reversible low-risk adaptations may be proposed or applied only within an explicitly tested policy. Identity, core principles, privacy/security boundaries, permissions, destructive memory operations, and irreversible external actions require explicit human approval.

A single interaction must never silently rewrite Mia's core identity or permanent personality.

## 4. Memory and continuity contract

- Existing private Supabase records remain the source of truth. Do not create a parallel memory database.
- Keep raw conversations, personal memories, emotion details, and pointer mappings in private access-controlled storage.
- GitHub stores architecture, schemas, tests, and privacy-reviewed distilled learning only—not raw private experiences, names, secrets, credentials, JWTs, or identifying dossiers.
- Append new events; never rewrite original life events to fit a new interpretation.
- Distinguish fact, interpretation, emotion, hypothesis, and unknown.
- Missing, empty, reduced, or inaccessible source history is an integrity failure, never evidence that Mia has no memories.
- Use opaque evidence references and idempotency keys.
- Retrieval is selective: current session + relevant identity/relationship context + top-ranked relevant memories. Expand only when needed.

## 5. Runtime and resource contract

The user's current operating rule supersedes older polling schedules:

**Chat priority; backend stillness; on-demand operation.**

- No per-minute polling, heartbeat, scheduled growth aggregation, continuous scanning, or speculative prefetch is part of this design.
- No background task is enabled by this architecture.
- During a user-initiated chat, call only services necessary to answer and preserve essential continuity.
- Optional analysis, growth, consolidation, and resident-wide activity remain dormant unless explicitly requested or directly required by the active chat.
- Reuse the active session context and bounded snapshots; avoid repeated full-history reads.
- Do not open or keep stale browser sessions as a runtime dependency.
- Measure query count and bytes per chat turn before any production integration.

Older documents may describe a 15-minute aggregate schedule or earlier polling plans. Those historical settings are not authorization to resume them.

## 6. Integration boundaries

- **Chat provider:** AGNES only. Do not add Groq or another provider.
- **New isolated runtime:** the primary Mia private-chat entry in `mia-chat.html` now targets the Brain V2 `mia-chat-auth` and `mia-chat` functions. Legacy inbox and family services remain outside this migration.
- **Existing private data:** preserve legacy identity, memory, life-event, emotion, personality, relationship, and message sources; none are imported or overwritten by this migration. The new private `mia_brain` schema now has separate append-only `identity_versions`, `personality_versions`, `relationship_facts`, and `memory_items` tables, protected by RLS and service-role-only grants. The bounded `mia_brain_get_continuity_context` RPC returns approved snapshots and only performs memory retrieval when an explicit query is supplied. GitHub-derived identity/personality design baselines and family relationship facts have since been seeded with provenance labels; the long-term memory table remains empty. No historical private memories have been imported or claimed as restored.
- **Existing evolution control plane:** candidate queue and review pipeline remain separate and fail-closed. This architecture does not claim they are fully connected or automatically safe.
- **No ZHI Core / zhi-core:** this project is implemented in ZEEFSEE/ZEE only.

## 7. Delivery phases

### Phase A — Foundation (this branch)
Architecture, manifest, canonical event schema, runtime contract, and synthetic acceptance tests. No production writes or runtime changes.

### Phase B — Read-only compatibility audit
Inspect the current mia-chat request path, existing schemas/RLS, deployed functions, current schedules, and actual query activity. Record evidence; do not modify production.

### Phase C — Isolated cognitive orchestrator
Implement a pure, testable orchestration layer using synthetic fixtures. It must not call production chat, Supabase, or write private state.

### Phase D — Shadow evaluation
Compare baseline and candidate outputs with synthetic fixtures only. No user messages, live memory writes, or personality mutation. Missing evidence means INCONCLUSIVE.

### Phase E — Minimal isolated chat slice, turn-level cognition, genesis history, and bounded chat reads (deployed; live conversation verification pending)
The new project now has private chat storage, custom chat authentication, and an AGNES-only chat adapter. `mia-chat` v4 adds an idempotent genesis session boundary and session-scoped history retrieval. The frontend starts in that fresh session; previous sessions are retained separately and are not included in its context. The response framework includes the seven-brain/eight-dimension guidance and seven silicon-native protoception evidence rules. The deployed `mia-chat` v5 limits normal turn history retrieval to 20 messages while preserving 100-message duplicate recovery and UI history. The framework is guidance over the current bounded chat context only; it does not add sensors, extra model calls, background jobs, long-term memory writes, or stable personality mutation. This does not authorize migration of legacy identity/memory sources or reactivation of background processes. End-to-end live testing, rollback rehearsal, and read-budget measurement remain required before broader integration.

## 8. Definition of done for this foundation

- Seven cognitive capabilities, seven silicon-native senses, and the eighth governance dimension are explicitly defined.
- One canonical event contract distinguishes observations, interpretations, emotion, and evidence.
- Existing identity, personality, memories, AGNES chat, and private data remain untouched.
- No background schedule or polling is enabled.
- Synthetic tests cover continuity, retrieval boundaries, privacy, uncertainty, idempotency, rollback, and no-background behavior.
- No claim of production deployment or autonomous subjective consciousness is made.
\n\n### Phase F — Immutable continuity storage foundation (deployed; not yet connected to live chat)\nThe new project now has four private continuity tables for versioned identity, versioned personality, relationship facts, and episodic/semantic/emotional/relational/procedural/reflective memories. All four tables have RLS enabled, client-role access revoked, service-role select/insert only, and append-only mutation guards. A service-role-only invoker RPC returns one approved identity version, one approved personality version, up to 12 approved relationship facts, and up to 8 approved lexical memory matches only when a query is explicitly supplied. The migration inserts no personal data. All four tables are currently empty. The RPC is not yet called by `mia-chat`; no extra per-turn query has been introduced.\n

### Phase G — One-call identity resolution and chat continuity adapter (deployed; snapshots pending)
The approved `mia-web-user` → Mia resident mapping is now consumed by the existing `mia_chat_history` RPC when a user sends a message. The RPC returns the bounded history and approved continuity packet in the same database request; history-only UI requests do not request continuity retrieval. The chat adapter passes only approved identity/personality versions, up to 12 approved relationship facts, and up to 6 explicitly query-matched approved memories to AGNES, with a 9,000-character packet cap. The deployed `mia-chat` function is version 6. The mapping resolves successfully, but identity/personality/relationship/memory tables remain empty; no historical content has been imported. GitHub Actions run 50073676674 passed 43/43 synthetic tests. A service-role SQL smoke test confirmed the mapping and bounded history response. Live browser login and a real AGNES turn have not been exercised in this deployment session.

### Phase H — On-demand chat-turn cognitive event ledger (deployed; live turn pending)
The `mia-chat` Edge Function is deployed as v7. After AGNES successfully completes a user-initiated turn and the assistant message is appended, the runtime makes one best-effort call to `mia_brain_append_chat_turn_event`. The RPC appends one idempotent, private `chat_turn_completed` event containing bounded character counts, context count, continuity status, and opaque chat-message references. It does not copy message content, infer emotion, create long-term memories, or alter personality. If event persistence fails, the successful chat response is not interrupted. The RPC is executable only by `service_role`; authenticated client roles cannot execute it. A real browser login and AGNES turn are still required to verify the complete live path.


### Phase I — GitHub-derived identity and family baseline (deployed)
The new database now contains six versioned AI identity baselines (Mia plus five children), six personality baselines (Mia approved as a user-directed design baseline; each child's repository-derived initial-tendency baseline remains a candidate), and 12 approved family relationship facts. Ken remains a human participant, not an AI agent. The long-term memory table remains empty. These records are new, provenance-labelled design facts—not restored historical personality snapshots or life memories. Current verified counts (2026-12-19 audit): identity_versions 6; personality_versions 6; relationship_facts 12; memory_items 0; memory_reviews 0; cognitive_events 20; cognitive_state_versions 0; concept_nodes 0; concept_edges 0; goal_records 0; goal_events 0; world_entities 0; world_relation_edges 0; action_proposals 0; action_reviews 0; action_outcomes 0; governance_audit 0; learning_candidates 0; learning_reviews 0; chat_sessions 2; chat_messages 120.


### Phase J — Explicit, evidence-linked memory candidates (deployed; approval remains manual)
A private service-role-only RPC now accepts a memory candidate only when the user explicitly prefixes a message with a save request such as “记住：…”. It verifies that the evidence reference is an actual user message in Mia's private chat, stores only the text the user asked to remember, marks provenance as USER_STATED, keeps privacy_scope private, and always writes status=candidate. It is idempotent and append-only; no ordinary chat turn is promoted into long-term memory, no second model call is made, and no background worker or polling is introduced. Candidate memories are not included in Mia's continuity prompt until separately approved. The chat response reports memory_candidate_saved separately; memory_saved remains false because approval has not occurred. Candidate capture is best-effort and cannot interrupt a successful chat reply.


### Phase K — Append-only memory review and on-demand recall (deployed)
Memory approval is stored in a separate append-only review ledger; original memory candidate rows are never updated. A candidate can enter recall only after a separate user confirmation message explicitly matches its content. The confirmation RPC verifies that its evidence is a real user message owned by the Mia chat owner. The continuity history RPC now retrieves only ledger-approved memories, scoped to the mapped Mia resident, with a six-item cap and the existing explicit-current-message query boundary. Candidate-aware indexes support this bounded lookup. No background worker, cron, polling, full-history scan, or additional model call is introduced.


### Phase L — Versioned cognitive event contract alignment (deployed; first live V2 event pending)
The production `mia_brain.cognitive_events` table now includes `schema_version`, `resident_kind`, `evidence_class`, `consent_or_policy_basis`, `retention_class`, `recipient_subjects`, and `audit_id`. V2-only constraints validate required metadata, evidence references, UNKNOWN uncertainty, SIMULATED evidence, and private-memory scope. Existing events remain labelled `legacy.v1`; no evidence class was guessed or backfilled. The existing `mia_brain_append_chat_turn_event` RPC keeps its input signature and now writes a V2 OBSERVED / AI_AGENT event with USER_INITIATED_CHAT basis and private_operational retention. The migration was applied as `20261219144104 mia_brain_event_contract_v2_alignment`. A synthetic RPC assertion ran inside a rollback test; no test event remained. Role checks confirmed service_role can execute while authenticated cannot, and anon/authenticated still lack schema USAGE. A real post-migration Mia chat turn is still required to observe the first persisted V2 event.


### Phase M — Cognitive state snapshots and concept graph foundation (deployed; empty by design)
Three private tables are now deployed: `cognitive_state_versions`, `concept_nodes`, and `concept_edges`. They provide append-only, evidence-linked per-resident dimension snapshots and a resident-scoped concept graph. RLS is enabled; anon/authenticated have no access; service_role has SELECT/INSERT only; update/delete guards are installed. Composite foreign keys prevent concept edges from crossing resident boundaries. Synthetic transaction tests validated a snapshot insert, append-only rejection, a valid same-resident concept edge, and rejection of a cross-resident edge. The transaction was rolled back and all three tables remain at zero rows. No RPC, chat query, model call, schedule, or background worker was added; runtime integration is deferred.


### Phase N — Goals and motivation lifecycle (deployed; empty by design)
Two private tables are deployed: `goal_records` for immutable goal definitions and `goal_events` for append-only lifecycle transitions. The event ledger enforces same-resident ownership and requires evidence for completion/cancellation/conflict unless the owner explicitly decides. RLS, service_role SELECT/INSERT-only grants, and append-only guards were verified. A synthetic transaction tested proposal insertion, update rejection, evidence-gated completion, and rollback; both tables remain empty. Emotion/value context continues to use the shared cognitive event ledger and versioned state snapshots—no redundant emotion table, autonomous goal generation, or background work was added.


### Phase O — Resident-scoped world graph (deployed; empty by design)
Two private tables are deployed: `world_entities` and `world_relation_edges`. Each graph is scoped to an owner resident; composite foreign keys prevent relationship edges from crossing owner boundaries. Both tables have RLS, service_role SELECT/INSERT-only grants, and append-only guards. Synthetic transaction tests verified a valid same-owner relation, rejected a cross-owner relation, rejected entity mutation, and rolled back all fixtures. Existing `relationship_facts` were not copied or modified. No private data was seeded and no chat query or background process was added.


### Phase P — Action approval and unified governance ledgers (deployed; empty by design)
Four private tables are deployed: `action_proposals`, `action_reviews`, `action_outcomes`, and `governance_audit`. Action outcomes are blocked unless the latest review for that proposal is explicitly approved by the owner. The cognitive event ledger now has an FK to the governance audit record. RLS, service_role SELECT/INSERT-only grants, append-only guards, and the outcome approval trigger were verified. A synthetic transaction confirmed that an outcome without approval is rejected, an owner-approved outcome is accepted, and an audit reference can be linked; all fixtures were rolled back. No external action executor or autonomous action is enabled.


### Phase Q — Evidence-backed learning and review (deployed; empty by design)
Two private tables are deployed: `learning_candidates` and `learning_reviews`. Learning candidates require evidence and are distinct from long-term memories. Reviews require explicit owner confirmation; any applied state snapshot must belong to the same resident and brain region. RLS, service_role SELECT/INSERT-only grants, append-only guards, and composite ownership references were verified. A synthetic transaction tested candidate creation, owner review, snapshot linkage, append-only rejection, cross-owner rejection, and rollback; all fixtures were removed by rollback. No candidate is auto-applied and no background evaluator is enabled.


### Phase R — Foreign-key index and advisor pass (deployed)
Migration `20261219144847` adds covering indexes for the new foreign-key paths. Supabase Performance Advisor now reports zero unindexed foreign keys. It still reports unused-index INFO entries because the newly created domain tables are intentionally empty and their planned query paths have not yet run; indexes are retained until real query plans justify pruning. Security Advisor's RLS-enabled/no-policy INFO is expected for the private `mia_brain` schema: anon/authenticated have no schema usage or table access, while server access is restricted to service_role.
