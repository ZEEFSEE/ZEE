# Isolated Chat-Turn Orchestrator

**Status:** implemented as an isolated, dependency-injected module; not connected to production.

## Files

- `runtime/chat-turn-orchestrator.mjs` — one-turn coordinator with authorization, bounded snapshot reads, selective retrieval, privacy filtering, source-reference expansion, context packet construction, AGNES-only dependency boundary, and optional append-only event handling.
- `tests/chat-turn-orchestrator.test.mjs` — Node built-in test suite using synthetic fixtures only.

## Safety and runtime properties

- No network client, Supabase client, AGNES client, alternate provider, timer, cron, queue, polling loop, or background worker is implemented.
- The caller must explicitly invoke `runChatTurn` for a non-empty user message.
- All I/O is dependency-injected. The tests use local in-memory stubs and never call an external service.
- Authorization is checked before identity, continuity, retrieval, source expansion, or generation.
- Resident ID and privacy scope are enforced on every returned memory/relationship reference.
- Defaults cap identity/continuity reads at one each, memory references at 8, relationship references at 4, and source expansion at 3.
- Only one normal retrieval round is implemented. No full-history mode is permitted.
- Facts, interpretations, emotion, unknowns, and provenance references remain separate.
- Optional event append requires a meaningful event and an opaque idempotency key; it is append-only. Failure does not fabricate a persistence claim or block the answer.
- Metrics contain counts/flags only, not user messages or private source contents.

## Local synthetic test

Run with Node.js 18 or later:

```sh
node --test mia/brain-v2/tests/chat-turn-orchestrator.test.mjs
```

Passing these tests proves only the isolated module behavior. It does not prove production compatibility, reduced production query volume, AGNES connectivity, or deployment.
