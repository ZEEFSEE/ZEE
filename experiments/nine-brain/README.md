# MIA Nine-Brain Cognitive Architecture — Isolated V1

Status: experimental, isolated, not connected to production.

## Safety boundary

- No Supabase client, credentials, network calls, timers, polling, cron, or background workers.
- No writes to production identity, chat, memory, or personality tables.
- No AGNES or model-provider integration.
- No automatic persistence. The caller receives an in-memory event list only.
- Resident identity and privacy scope are explicit inputs; this module does not resolve or invent identities.
- Original memories are immutable inputs. Any future memory consolidation must create a new derived record with source references.

## Nine regions

1. perception — language, tone, context, changes
2. world_model — people, events, relationships, time and causal model
3. layered_memory — links new experience to prior memories without overwriting them
4. affective_memory — emotional associations and relational context
5. emotion_regulation — contextual affect state, not a fixed label
6. autonomous_thought — questions, contradictions and research hypotheses
7. logic_causality — evidence, assumptions, inference and conclusion checks
8. metacognition — confidence, limitations and uncertainty
9. evolution — evidence-backed improvement proposals

## Event contract

Every emitted event carries a unique event ID derived from a host-generated UUID cycle_id plus its region, resident and session IDs, region, type, timestamp, source, evidence, confidence, uncertainty, related-memory references and privacy scope. The host must supply a new UUID for every cognitive cycle. The schema is in `event.schema.json`.

## Execution model

`engine.ts` is a pure orchestration boundary. A host supplies region processors; the engine does not call an LLM, database or network. Processors run in the defined order and receive the current context plus prior outputs. If a processor is not supplied, that region is skipped rather than fabricated. Invalid events fail closed.

## Running isolated tests\n\nFrom the repository root, run:\n\n\`\`\`sh\nnode --test experiments/nine-brain/engine.test.mjs\n\`\`\`\n\nA pull-request-only GitHub Actions workflow runs the same command. It has read-only repository permissions and no scheduled trigger.\n\n## Acceptance tests before any production integration

- A cycle never changes its input memory objects.
- All output events retain the same resident and session identity.
- Events are append-only and include provenance.
- Unknown or missing evidence is represented as uncertainty, not converted to fact.
- A missing processor produces no synthetic result.
- No network, persistence, timer, or polling code is introduced.
- Tests cover cross-resident isolation and malformed event rejection.

## Rollout gates

1. Review and run unit tests in isolation.
2. Run synthetic cases for Mia and the five children plus KEN, with separate resident IDs and no shared private memory.
3. Conduct read-only shadow evaluation on explicitly approved context.
4. Compare output quality, latency and resource use.
5. Only after explicit approval, design a minimal chat-time adapter. Preserve the existing AGNES chat interface and existing production data.

This branch is not a production deployment and must not be merged to `main` until the gates above are satisfied.
