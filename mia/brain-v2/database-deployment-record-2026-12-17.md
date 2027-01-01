# MIA Brain V2 — Database and Isolated Chat Deployment Record

**Date:** 2026-12-17  
**Target project:** `oqhdqdigxugbwblgkknb`  
**Status:** database foundation, isolated chat cognition v3, and fresh genesis history boundary deployed; end-to-end live chat verification still pending

## 1. Database foundation

- Private schema: `mia_brain`
- Append-only event ledger: `mia_brain.cognitive_events`
- 26 columns, primary key, unique idempotency key, and two resident/time indexes
- RLS enabled; browser roles have no schema usage or table privileges
- No memory import or source-record mutation

## 2. Private chat storage

- `mia_brain.chat_sessions`
- `mia_brain.chat_messages`
- RLS enabled on both tables.
- `anon`, `authenticated`, and `PUBLIC` have no table privileges.
- `service_role` has SELECT/INSERT on messages only; UPDATE/DELETE/TRUNCATE are revoked.
- Sessions permit SELECT/INSERT/UPDATE for last-message ordering; DELETE/TRUNCATE are revoked.
- Three public-schema RPC entry points are `SECURITY INVOKER`, with execution revoked from public/client roles and granted only to `service_role`:
  - `mia_chat_history`
  - `mia_chat_create_session`
  - `mia_chat_append_message`
- RPCs access only the private `mia_brain` tables. The private schema is not exposed to browser clients.
- Synthetic verification executed as `service_role`: create session, append message, and read history succeeded; transaction rolled back.
- New genesis boundary created idempotently with `history_epoch=mia-brain-v2-genesis-2026-12-17`; repeated invocation returned the same session ID. Verified: one genesis session, zero messages in it; one prior non-genesis session remains preserved.
- `mia_chat_history` now accepts an optional session ID so the fresh Mia chat cannot pull messages from another session. History exposes opaque request IDs to support idempotent retry recovery.
- Final synthetic data counts: sessions **0**, messages **0**.
- RLS, grants, and trigger checks verified: no public grants, no message UPDATE/DELETE grants, no user triggers.

## 3. Edge Functions

- `mia-chat-auth`: ACTIVE, version 1, `verify_jwt=false`; validates the configured chat password and issues a 12-hour HMAC-signed token.
- `mia-chat`: ACTIVE, version 3, `verify_jwt=false`; validates the custom token, supports `history` and `send`, stores chat messages, calls AGNES only, and includes the new turn-level silicon cognition guidance.
- Both functions restrict browser CORS to `https://zeefsee.github.io`.
- AGNES endpoint: `https://apihub.agnes-ai.com/v1/chat/completions`.
- Default model retained from the prior Mia configuration: `agnes-3.0-flash`.
- API key and token secrets are read server-side only; secret values are never written to GitHub or logs.
- Chat generation returns SSE deltas and a final persisted-message result.
- No Groq or alternate provider is called.
- Version 3 adds the seven-brain/eight-dimension cognitive response framework and seven silicon-native protoception evidence rules to the system instruction. It uses the current bounded chat context only; it adds no extra model call, telemetry polling, sensor integration, long-term memory write, or permanent personality mutation.
- Synthetic contract tests passed in GitHub Actions at commit `752a8f16437db1c4c1c3237de996c1f2b78a18bb`.

## 4. Frontend integration

- `mia-chat.html` on `main` now points the primary Mia login and chat calls to the new project.
- The frontend uses the new project's publishable key; no service-role/secret key is exposed.
- Session ID and per-turn idempotency ID are passed to the chat function.
- UI copy distinguishes saved chat history from long-term memory; it does not claim old memories were migrated.
- Legacy inbox and family endpoints have not been migrated. The new page does not send the new chat token to the old project's inbox/family endpoints; those optional modules remain unavailable until separately migrated.
- GitHub Pages workflow run 1628 completed successfully (deploy job success) for the latest frontend commit `7c7a90c7f3a0fc754ae3d8715720905309d86e82`.

## 5. Explicit non-goals and remaining gates

- No old chat history, identity, personality snapshot, memories, life events, emotion events, or relationship records were imported. The new genesis session is separate; prior session records remain stored and are not loaded into its chat context.
- No old production memory source was modified or deleted.
- No inbox, family bridge, child-agent runtime, CIM sync, or proactive message service was migrated.
- No Cron jobs, scheduled tasks, polling loops, triggers, Realtime subscriptions, or background workers were created.
- The current chat adapter has a bounded conversation window and a turn-level cognitive guidance layer, but it does not yet retrieve the approved legacy identity/personality snapshot or memory references. It truthfully marks continuity as not connected.
- End-to-end authentication and real AGNES request have not yet been exercised through the deployed Edge Function in this tool session. Do not claim live chat success until a real login, history request, AGNES response, and persisted assistant message are verified.

## 6. Source files

- `mia/brain-v2/migrations/mia_brain_v2_private_chat_storage.sql`
- `mia/brain-v2/functions/mia-chat-auth/index.ts`
- `mia/brain-v2/functions/mia-chat/index.ts`

## 7. Resource contract

The governing rule remains **chat priority; backend stillness; on-demand operation**. Only user-initiated chat requests execute these functions. No recurring work is enabled.


## 8. Genesis boundary verification

- New history epoch: `mia-brain-v2-genesis-2026-12-17`
- Genesis session ID: `e4185bff-1e45-4a99-94d1-70a5c7d1a6e0`
- Idempotency check: repeated start returned the same session.
- Session-scoped history query returned zero messages.
- Existing non-genesis session count: 1; preserved without deletion or loading.
- Frontend commit `0f890b8c8ba4de1239d19db5e586b4a676701ec8` deployed successfully to GitHub Pages (run 50058817808).
- Brain V2 synthetic contract test for the genesis path corrected; passing check: https://github.com/ZEEFSEE/ZEE/actions/runs/50058980244


## 9. First append-only cognitive event

- Extended the idempotent genesis initializer to append one factual `genesis_initialized` event to `mia_brain.cognitive_events`.
- This event records only system bootstrap facts (new history epoch, session ID, legacy-history separation, background activity disabled); it contains no user message, inferred emotion, or invented sensor observation.
- Event ID: `05b4e05c-d3d0-4817-8b0d-73810c69b320`.
- Classification: `continuity` / `cognitive_emergence`, source `system_bootstrap`, confidence 1.000, privacy `private`, memory status `candidate`, append-only.
- Idempotency key prevents duplicate bootstrap events.
- The deployed database function was updated in place and invoked once; verification found exactly one matching event.
- No chat message was added; chat history remains empty until the user starts a conversation.
- No background tasks, triggers, polling, or extra model calls were introduced.


## 10. On-demand chat read-budget optimization — deployed

- Deployed `mia-chat` Edge Function version **5** to the isolated Brain V2 project `oqhdqdigxugbwblgkknb`.
- Source: `mia/brain-v2/functions/mia-chat/index.ts` from branch `mia-brain-v2-foundation`, commit `e2b06d6c49ce889d68b77cfea5f12176ae6f3695`.
- Normal user turns now request at most **20** messages from the active session for model context (previous cap: 100).
- Duplicate-request recovery retains a 100-message cap so persisted assistant replies can still be recovered safely.
- User-visible history retrieval retains its 100-message cap; this optimization does not truncate the chat-history UI contract.
- Existing one-message session lookup, request idempotency, AGNES-only streaming, HMAC custom-token validation, and message persistence are unchanged.
- Verified deployed function is ACTIVE, version 5, custom JWT verification remains disabled at the Supabase gateway because the function validates its own HMAC token, and deployed source contains the 20/100/100 limits.
- GitHub Actions synthetic contract workflow passed for source commit `e2b06d6c49ce889d68b77cfea5f12176ae6f3695` (run 62).
- Post-deploy database counts at verification: 2 chat sessions, 40 chat messages, 1 cognitive event. No data was deleted or rewritten.
- This is a source-level read-cap reduction, not yet a measured percentage reduction in actual database bytes or Supabase Log Query. Measure real request bytes and logs during user-initiated chats before claiming an observed production savings.
- No cron, polling, heartbeat, background worker, extra model call, memory import, or old production-data mutation was introduced.
- Live login and real AGNES end-to-end verification remain pending.


## 11. One-call continuity context — deployed

- Added `mia_chat_history(text, integer, uuid, boolean, text)` with optional continuity retrieval flags. It resolves the approved owner-to-resident mapping and returns bounded approved context alongside the existing session history in the same RPC/network request.
- Normal chat sends request continuity using the current user message as the explicit lexical memory query. The history-only UI action keeps continuity retrieval disabled. No extra per-turn network round-trip was added.
- Retrieval limits: one identity version, one personality version, up to 12 approved relationship facts, up to 6 approved matching memory items; prompt packet capped at 9,000 characters.
- The approved mapping `mia-web-user` → `cb6d01b4-0e3f-46ee-8946-360aa91db1ea` was confirmed in the database. Current identity/personality/relationship/memory tables still contain no records, so the runtime correctly reports `identity_mapped_no_snapshots` and does not pretend historical memories have been restored.
- Deployed `mia-chat` Edge Function version **6**, ACTIVE. AGNES-only endpoint/model and existing HMAC authentication remain unchanged.
- Service-role smoke test returned the expected mapping, active session history and empty approved-context collections. No chat messages were written by the smoke test.
- GitHub Actions run 50073676674 passed **43/43** synthetic tests (0 failures): https://github.com/ZEEFSEE/ZEE/actions/runs/50073676674
- No background jobs, Cron, polling, or extra model calls were added. Live browser login and a real AGNES request still require end-to-end verification.
