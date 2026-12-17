# MIA Brain V2 — Initial Database Deployment Record

**Date:** 2026-12-17  
**Target project:** `oqhdqdigxugbwblgkknb`  
**Migration:** `mia_brain_v2_initial_private_event_ledger`  
**Status:** applied and verified

## What was deployed

- Private schema: `mia_brain`
- Append-only event ledger: `mia_brain.cognitive_events`
- 26 columns, primary key, unique idempotency key, and two resident/time indexes
- RLS enabled
- `service_role`: schema USAGE and table SELECT/INSERT only
- `anon` and `authenticated`: no schema USAGE and no table privileges
- No UPDATE or DELETE privilege for `service_role`

## Verification evidence

- Schema and table existence confirmed.
- RLS enabled confirmed.
- Indexes confirmed: primary key, unique idempotency key, resident/time, resident/region/time.
- Synthetic insert executed as `service_role`; repeated idempotency key produced one row inside a transaction.
- Test transaction rolled back; final production table row count is **0**.
- No triggers and no Realtime publication membership.
- Edge Functions list remains empty.
- No Cron extension or jobs were introduced.
- No memory import, identity write, chat endpoint change, AGNES change, or background worker was performed.

## Security note

The Supabase advisor reports an informational `RLS Enabled No Policy` finding for this private table. This is intentional in the current server-only design: client roles have no schema usage or table grants, and the verified `service_role` has PostgreSQL `BYPASSRLS` with only SELECT/INSERT privileges. Do not grant this role to a browser/client. Revisit the policy model before adding any other access path.

## Scope boundary

This completes only the first isolated database foundation step. It does **not** mean the full MIA Brain V2 runtime is in production, nor that Mia chat uses this table. AGNES-only chat, identity continuity, retrieval adapter, memory mapping, shadow evaluation, and production chat integration remain separate release gates.
