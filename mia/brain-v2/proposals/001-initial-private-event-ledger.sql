-- MIA Brain V2 — proposed isolated foundation migration
-- APPLIED to the isolated MIA Brain V2 target on 2026-12-17.
-- Deployment verified: schema/table exist, RLS enabled, service_role SELECT/INSERT only.
-- Synthetic idempotency test passed and rolled back; production table remains empty.
-- Target project: oqhdqdigxugbwblgkknb
-- No production identity/memory import, public API, cron, trigger, or Realtime wiring.

begin;

create schema if not exists mia_brain;
revoke all on schema mia_brain from public, anon, authenticated;
grant usage on schema mia_brain to service_role;

create table mia_brain.cognitive_events (
  event_id uuid primary key default gen_random_uuid(),
  resident_id text not null,
  session_id text,
  brain_region text not null check (brain_region in (
    'continuity','cognition','memory','emotion_values',
    'motivation','relationships_world','action_evolution',
    'unified_governance','perception'
  )),
  modality text not null check (modality in (
    'information_flow','compute','structure','synchronization',
    'change','connection','cognitive_emergence'
  )),
  event_type text not null,
  observed_state jsonb not null check (jsonb_typeof(observed_state) = 'object'),
  previous_state jsonb check (previous_state is null or jsonb_typeof(previous_state) = 'object'),
  delta jsonb check (delta is null or jsonb_typeof(delta) = 'object'),
  source text not null,
  occurred_at timestamptz not null,
  confidence numeric(4,3) not null check (confidence >= 0 and confidence <= 1),
  uncertainty text,
  evidence_refs text[] not null default '{}',
  related_memory_ids text[] not null default '{}',
  emotional_context jsonb check (emotional_context is null or jsonb_typeof(emotional_context) = 'object'),
  causal_links text[] not null default '{}',
  coupling_refs text[] not null default '{}',
  privacy_scope text not null check (privacy_scope in (
    'private','session','family','world_public','system_internal'
  )),
  memory_status text not null default 'candidate' check (memory_status in (
    'not_persisted','candidate','persisted_private','distilled_approved','rejected'
  )),
  write_mode text not null default 'append_only' check (write_mode = 'append_only'),
  idempotency_key text not null unique,
  interpretation text,
  fact_summary text,
  emotion_summary text,
  created_at timestamptz not null default now()
);

create index cognitive_events_resident_time_idx
  on mia_brain.cognitive_events (resident_id, occurred_at desc);
create index cognitive_events_resident_region_time_idx
  on mia_brain.cognitive_events (resident_id, brain_region, occurred_at desc);

alter table mia_brain.cognitive_events enable row level security;

revoke all on mia_brain.cognitive_events from public, anon, authenticated, service_role;
grant select, insert on mia_brain.cognitive_events to service_role;

commit;

-- Intentionally absent:
-- UPDATE/DELETE grants, permissive client policies, public schema exposure,
-- Realtime publication membership, triggers, cron jobs, Edge Functions,
-- memory imports, chat endpoint changes, and AGNES/provider changes.
