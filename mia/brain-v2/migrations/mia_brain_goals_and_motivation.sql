-- MIA Brain V2 Phase 3: goal definitions and append-only goal lifecycle events.
-- Emotion/value evidence continues to use cognitive_events + cognitive_state_versions.
-- No autonomous goal creation, no runtime/chat integration, and no background work.

create table if not exists mia_brain.goal_records (
  goal_id uuid primary key default gen_random_uuid(),
  resident_id text not null,
  title text not null check (length(trim(title)) > 0),
  description text not null check (length(trim(description)) > 0),
  origin text not null check (origin = any (array[
    'USER_REQUESTED','RESIDENT_PROPOSED','SYSTEM_REQUIRED'
  ])),
  priority smallint not null check (priority between 1 and 5),
  success_criteria jsonb not null default '{}'::jsonb
    check (jsonb_typeof(success_criteria) = 'object'),
  goal_constraints jsonb not null default '{}'::jsonb
    check (jsonb_typeof(goal_constraints) = 'object'),
  created_by text not null check (length(trim(created_by)) > 0),
  provenance_class text not null check (provenance_class = any (array[
    'USER_STATED','VERIFIED_RECORD','DERIVED','MODEL_ESTIMATE','UNKNOWN'
  ])),
  evidence_refs text[] not null default '{}'::text[],
  uncertainty text,
  privacy_scope text not null default 'private' check (privacy_scope = any (array[
    'private','session','family','world_public','system_internal'
  ])),
  idempotency_key text not null unique check (length(trim(idempotency_key)) > 0),
  created_at timestamptz not null default now(),
  unique (goal_id, resident_id),
  check (provenance_class <> 'UNKNOWN' or (uncertainty is not null and length(trim(uncertainty)) > 0))
);

create table if not exists mia_brain.goal_events (
  goal_event_id uuid primary key default gen_random_uuid(),
  goal_id uuid not null,
  resident_id text not null,
  event_type text not null check (event_type = any (array[
    'proposed','accepted','progressed','paused','completed','cancelled','conflicted'
  ])),
  event_payload jsonb not null default '{}'::jsonb
    check (jsonb_typeof(event_payload) = 'object'),
  evidence_refs text[] not null default '{}'::text[],
  actor_class text not null check (actor_class = any (array['OWNER','RESIDENT','SYSTEM'])),
  confidence numeric not null check (confidence >= 0 and confidence <= 1),
  uncertainty text,
  privacy_scope text not null default 'private' check (privacy_scope = any (array[
    'private','session','family','world_public','system_internal'
  ])),
  idempotency_key text not null unique check (length(trim(idempotency_key)) > 0),
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  foreign key (goal_id, resident_id)
    references mia_brain.goal_records(goal_id, resident_id),
  check (event_type not in ('completed','cancelled','conflicted') or cardinality(evidence_refs) > 0 or actor_class = 'OWNER'),
  check (uncertainty is null or length(trim(uncertainty)) > 0)
);

create index if not exists goal_records_resident_created_idx
  on mia_brain.goal_records(resident_id, created_at desc);
create index if not exists goal_events_goal_time_idx
  on mia_brain.goal_events(goal_id, occurred_at desc, created_at desc);
create index if not exists goal_events_resident_time_idx
  on mia_brain.goal_events(resident_id, occurred_at desc);

alter table mia_brain.goal_records enable row level security;
alter table mia_brain.goal_events enable row level security;

revoke all on table mia_brain.goal_records from public, anon, authenticated;
revoke all on table mia_brain.goal_events from public, anon, authenticated;

grant select, insert on table mia_brain.goal_records to service_role;
grant select, insert on table mia_brain.goal_events to service_role;

create trigger goal_records_append_only
  before update or delete on mia_brain.goal_records
  for each row execute function mia_brain.reject_immutable_mutation();

create trigger goal_events_append_only
  before update or delete on mia_brain.goal_events
  for each row execute function mia_brain.reject_immutable_mutation();

comment on table mia_brain.goal_records is
  'Append-only goal definitions. Goal state is derived from goal_events; no autonomous creation is enabled.';
comment on table mia_brain.goal_events is
  'Append-only goal lifecycle ledger. Progress, pause, completion and cancellation are recorded as events.';
