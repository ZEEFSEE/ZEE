# MIA Brain V2 — Target Database Read-only Audit

**Target:** `oqhdqdigxugbwblgkknb`  
**Audit date:** 2026-12-17  
**Mode:** read-only metadata and aggregate inspection. No application rows or secrets were exported.

## Executive result

The Supabase project is reachable and healthy. It is a newly provisioned, effectively empty application database at the time of inspection. No MIA application schema or application tables were found in `public`. This is a suitable clean target for a separately reviewed, isolated Brain V2 schema proposal, but it is not yet a deployed MIA brain.

## Project facts

- Status: `ACTIVE_HEALTHY`
- Region: `eu-west-1`
- PostgreSQL: `17.12.0.009` (engine 17)
- Schemas present: `auth`, `extensions`, `graphql`, `graphql_public`, `public`, `realtime`, `storage`, `vault`
- Installed extensions observed: `pg_stat_statements 1.11`, `pgcrypto 1.3`, `plpgsql 1.0`, `supabase_vault 0.3.2`, `uuid-ossp 1.1`

## Application surface

- `public` base tables: 0
- `public` views: 0
- `public` sequences: 0
- `public` policies: 0
- `public` functions: 0
- `public` table grants: none returned
- User-defined non-platform triggers: none observed
- User-defined application functions: none observed (platform GraphQL function excluded)
- Realtime publication exists, but has no application tables attached.
- `pg_cron` extension and `cron` schema: absent.
- Supabase Edge Functions: none listed.
- Supabase project issues: security, performance, and health checks completed; no warning-or-higher findings returned.

The system schemas contain the normal Supabase Auth, Realtime, Storage, and Vault objects. Their presence is platform infrastructure, not evidence of MIA data or background MIA jobs.

## Access boundary observations

- `anon` and `authenticated` have no CREATE privilege on `public`.
- `service_role` has no CREATE privilege on `public`.
- `postgres` has CREATE on `public`.
- `anon` and `authenticated` do not have USAGE on `vault`.
- No application grants, policies, or tables exist in `public` to audit further.

## Query-statistics caveat

The `pg_stat_statements` extension is installed. Statistics were queried during this audit, so the counters include inspection queries executed by this audit session. They are not a clean pre-deployment application baseline and must not be interpreted as MIA chat traffic or proof of background polling. Capture a fresh baseline only after a known workload and with a defined time window.

## Release recommendation

1. Keep this target isolated from the older production project until identity and source-of-truth ownership are formally mapped.
2. Add one private schema, not a second public API surface.
3. Start with one append-only cognitive event ledger and no cron, triggers, Realtime subscription, Edge Function, or background worker.
4. Keep `anon` and `authenticated` without access. Grant only the minimum server-side role access needed after the runtime integration is designed and reviewed.
5. Test with synthetic events first. Do not import private memory or connect Mia chat until a separate production integration approval.

## What this audit did not establish

- It did not inspect or modify the older project `dbooikzqprnqbgpfwsze`.
- It did not verify ownership or mapping of Mia's existing identity and private memory.
- It did not measure live chat latency or per-turn read volume.
- It did not deploy any schema, data, Edge Function, API change, or schedule.

## Server-role check and migration review notes

- SQL inspection ran as `postgres`.
- Supabase `service_role` is not a superuser and has `BYPASSRLS`; the proposed design grants it only schema usage plus table SELECT/INSERT, with no UPDATE/DELETE grant.
- The proposed migration enables RLS and intentionally defines no client-facing policies. This relies on the verified Supabase service-role bypass behavior for the server-only path; it must still be exercised in an isolated test before any production use.
- The SQL file under `proposals/` is a review artifact only. It has not been applied. The schema and table do not yet exist.

## Remaining release gates

- Review and approve the exact migration diff before applying it.
- Apply only to this new project after approval; do not touch the legacy project.
- Verify effective grants and RLS behavior with synthetic tests for `anon`, `authenticated`, and `service_role`.
- Confirm insert idempotency, append-only enforcement through the absence of UPDATE/DELETE privileges, and rollback procedure.
- Do not connect AGNES/Mia chat or import private memories as part of this initial schema step.
