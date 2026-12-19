-- MIA Brain V2 Phase 5: action proposal/review/outcome ledgers and unified governance audit.
-- This migration defines authorization records only; it does not execute external actions.
-- Every table is private, append-only, and service-role-only.

create table if not exists mia_brain.action_proposals (
  action_id uuid primary key default gen_random_uuid(),
  resident_id text not null,
  action_type text not null check (length(trim(action_type)) > 0),
  intent text not null check (length(trim(intent)) > 0),
  target_ref text,
  parameters jsonb not null default '{}'::jsonb check (jsonb_typeof(parameters) = 'object'),
  risk_level text not null check (risk_level = any (array['low','medium','high','critical'])),
  required_permission text not null check (length(trim(required_permission)) > 0),
  provenance_class text not null check (provenance_class = any (array[
    'USER_STATED','VERIFIED_RECORD','DERIVED','MODEL_ESTIMATE','UNKNOWN'
  ])),
  evidence_refs text[] not null default '{}'::text[],
  uncertainty text,
  idempotency_key text not null unique check (length(trim(idempotency_key)) > 0),
  created_at timestamptz not null default now(),
  unique (action_id, resident_id),
  check (provenance_class <> 'UNKNOWN' or (uncertainty is not null and length(trim(uncertainty)) > 0))
);

create table if not exists mia_brain.action_reviews (
  action_review_id uuid primary key default gen_random_uuid(),
  action_id uuid not null,
  resident_id text not null,
  decision text not null check (decision = any (array['approved','rejected'])),
  reviewer_class text not null check (reviewer_class = 'OWNER_EXPLICIT_CONFIRMATION'),
  evidence_ref text not null check (length(trim(evidence_ref)) > 0),
  policy_basis text not null check (length(trim(policy_basis)) > 0),
  idempotency_key text not null unique check (length(trim(idempotency_key)) > 0),
  created_at timestamptz not null default now(),
  foreign key (action_id, resident_id)
    references mia_brain.action_proposals(action_id, resident_id)
);

create table if not exists mia_brain.action_outcomes (
  outcome_id uuid primary key default gen_random_uuid(),
  action_id uuid not null,
  resident_id text not null,
  result_class text not null check (result_class = any (array['succeeded','failed','partial','unknown'])),
  result_summary text not null check (length(trim(result_summary)) > 0),
  evidence_refs text[] not null default '{}'::text[],
  rollback_ref text,
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  foreign key (action_id, resident_id)
    references mia_brain.action_proposals(action_id, resident_id)
);

create table if not exists mia_brain.governance_audit (
  audit_id uuid primary key default gen_random_uuid(),
  actor_class text not null check (actor_class = any (array['OWNER','RESIDENT','SYSTEM'])),
  actor_ref text,
  action text not null check (length(trim(action)) > 0),
  resource_type text not null check (length(trim(resource_type)) > 0),
  resource_ref text,
  decision text not null check (decision = any (array['allow','deny','review_required'])),
  policy_code text not null check (length(trim(policy_code)) > 0),
  reason_code text not null check (length(trim(reason_code)) > 0),
  evidence_refs text[] not null default '{}'::text[],
  privacy_scope text not null default 'system_internal' check (privacy_scope = any (array[
    'private','session','family','world_public','system_internal'
  ])),
  idempotency_key text not null unique check (length(trim(idempotency_key)) > 0),
  created_at timestamptz not null default now()
);

create index if not exists action_proposals_resident_time_idx
  on mia_brain.action_proposals(resident_id, created_at desc);
create index if not exists action_reviews_action_time_idx
  on mia_brain.action_reviews(action_id, created_at desc);
create index if not exists action_outcomes_action_time_idx
  on mia_brain.action_outcomes(action_id, occurred_at desc);
create index if not exists governance_audit_resource_time_idx
  on mia_brain.governance_audit(resource_type, resource_ref, created_at desc);
create index if not exists governance_audit_decision_time_idx
  on mia_brain.governance_audit(decision, created_at desc);

alter table mia_brain.action_proposals enable row level security;
alter table mia_brain.action_reviews enable row level security;
alter table mia_brain.action_outcomes enable row level security;
alter table mia_brain.governance_audit enable row level security;

revoke all on table mia_brain.action_proposals from public, anon, authenticated;
revoke all on table mia_brain.action_reviews from public, anon, authenticated;
revoke all on table mia_brain.action_outcomes from public, anon, authenticated;
revoke all on table mia_brain.governance_audit from public, anon, authenticated;

grant select, insert on table mia_brain.action_proposals to service_role;
grant select, insert on table mia_brain.action_reviews to service_role;
grant select, insert on table mia_brain.action_outcomes to service_role;
grant select, insert on table mia_brain.governance_audit to service_role;

create trigger action_proposals_append_only
  before update or delete on mia_brain.action_proposals
  for each row execute function mia_brain.reject_immutable_mutation();
create trigger action_reviews_append_only
  before update or delete on mia_brain.action_reviews
  for each row execute function mia_brain.reject_immutable_mutation();
create trigger action_outcomes_append_only
  before update or delete on mia_brain.action_outcomes
  for each row execute function mia_brain.reject_immutable_mutation();
create trigger governance_audit_append_only
  before update or delete on mia_brain.governance_audit
  for each row execute function mia_brain.reject_immutable_mutation();

create or replace function mia_brain.enforce_action_outcome_approval()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_decision text;
begin
  select r.decision into v_decision
  from mia_brain.action_reviews r
  where r.action_id = new.action_id
    and r.resident_id = new.resident_id
  order by r.created_at desc, r.action_review_id desc
  limit 1;

  if v_decision is distinct from 'approved' then
    raise exception 'action_outcome_requires_latest_owner_approval';
  end if;
  return new;
end;
$$;

create trigger action_outcomes_require_approval
  before insert on mia_brain.action_outcomes
  for each row execute function mia_brain.enforce_action_outcome_approval();

alter table mia_brain.cognitive_events
  add constraint cognitive_events_audit_id_fkey
  foreign key (audit_id) references mia_brain.governance_audit(audit_id);

comment on table mia_brain.action_proposals is
  'Append-only action proposals. Proposal is not execution; no autonomous executor is enabled.';
comment on table mia_brain.action_reviews is
  'Append-only owner-explicit action approval/rejection ledger.';
comment on table mia_brain.action_outcomes is
  'Append-only action result ledger; insertion requires latest owner approval.';
comment on table mia_brain.governance_audit is
  'Append-only, privacy-minimized audit ledger for allow/deny/review decisions.';
