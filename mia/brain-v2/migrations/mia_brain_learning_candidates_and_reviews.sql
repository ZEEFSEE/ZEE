-- MIA Brain V2 Phase 6: evidence-backed learning candidates and owner review ledger.
-- Candidates are proposals only. No candidate is auto-applied to identity/personality/state.
-- No runtime writer, model call, or background evaluator is enabled.

create table if not exists mia_brain.learning_candidates (
  learning_id uuid primary key default gen_random_uuid(),
  resident_id text not null,
  target_region text not null check (target_region = any (array[
    'continuity','cognition','memory','emotion_values',
    'motivation','relationships_world','action_evolution'
  ])),
  candidate_type text not null check (candidate_type = any (array[
    'skill_adjustment','strategy_adjustment','expression_adjustment',
    'value_refinement','concept_revision','other'
  ])),
  proposed_delta jsonb not null check (jsonb_typeof(proposed_delta) = 'object'),
  rationale text not null check (length(trim(rationale)) > 0),
  evidence_refs text[] not null check (cardinality(evidence_refs) > 0),
  provenance_class text not null check (provenance_class = any (array[
    'USER_STATED','VERIFIED_RECORD','DERIVED','MODEL_ESTIMATE'
  ])),
  confidence numeric not null check (confidence >= 0 and confidence <= 1),
  uncertainty text,
  privacy_scope text not null default 'private' check (privacy_scope = any (array[
    'private','session','family','world_public','system_internal'
  ])),
  idempotency_key text not null unique check (length(trim(idempotency_key)) > 0),
  created_at timestamptz not null default now(),
  unique (learning_id, resident_id, target_region)
);

create table if not exists mia_brain.learning_reviews (
  learning_review_id uuid primary key default gen_random_uuid(),
  learning_id uuid not null,
  resident_id text not null,
  target_region text not null,
  decision text not null check (decision = any (array['accepted','rejected','inconclusive'])),
  reviewer_class text not null check (reviewer_class = 'OWNER_EXPLICIT_CONFIRMATION'),
  evidence_ref text not null check (length(trim(evidence_ref)) > 0),
  rollback_plan_ref text,
  applied_snapshot_id uuid,
  idempotency_key text not null unique check (length(trim(idempotency_key)) > 0),
  created_at timestamptz not null default now(),
  foreign key (learning_id, resident_id, target_region)
    references mia_brain.learning_candidates(learning_id, resident_id, target_region),
  foreign key (applied_snapshot_id, resident_id, target_region)
    references mia_brain.cognitive_state_versions(snapshot_id, resident_id, brain_region),
  check (decision <> 'accepted' or rollback_plan_ref is not null or applied_snapshot_id is null)
);

create index if not exists learning_candidates_resident_region_time_idx
  on mia_brain.learning_candidates(resident_id, target_region, created_at desc);
create index if not exists learning_reviews_candidate_time_idx
  on mia_brain.learning_reviews(learning_id, created_at desc);

alter table mia_brain.learning_candidates enable row level security;
alter table mia_brain.learning_reviews enable row level security;

revoke all on table mia_brain.learning_candidates from public, anon, authenticated;
revoke all on table mia_brain.learning_reviews from public, anon, authenticated;

grant select, insert on table mia_brain.learning_candidates to service_role;
grant select, insert on table mia_brain.learning_reviews to service_role;

create trigger learning_candidates_append_only
  before update or delete on mia_brain.learning_candidates
  for each row execute function mia_brain.reject_immutable_mutation();

create trigger learning_reviews_append_only
  before update or delete on mia_brain.learning_reviews
  for each row execute function mia_brain.reject_immutable_mutation();

comment on table mia_brain.learning_candidates is
  'Append-only evidence-backed learning proposals; candidates do not mutate stable identity or personality.';
comment on table mia_brain.learning_reviews is
  'Append-only owner-explicit learning review ledger; accepted changes must retain a rollback plan or remain unapplied.';
