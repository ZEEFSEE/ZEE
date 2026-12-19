-- MIA Brain V2 Phase 2: versioned cognitive snapshots and a resident-scoped concept graph.
-- Empty foundation only. No production data is seeded and no runtime/chat query is added.
-- All writes remain append-only and service-role-only.

create table if not exists mia_brain.cognitive_state_versions (
  snapshot_id uuid primary key default gen_random_uuid(),
  resident_id text not null,
  brain_region text not null check (brain_region = any (array[
    'continuity','cognition','memory','emotion_values',
    'motivation','relationships_world','action_evolution'
  ])),
  revision_no integer not null check (revision_no > 0),
  parent_snapshot_id uuid,
  state_payload jsonb not null check (jsonb_typeof(state_payload) = 'object'),
  provenance_class text not null check (provenance_class = any (array[
    'USER_STATED','VERIFIED_RECORD','DERIVED','MODEL_ESTIMATE','UNKNOWN'
  ])),
  evidence_refs text[] not null default '{}'::text[],
  confidence numeric not null check (confidence >= 0 and confidence <= 1),
  uncertainty text,
  privacy_scope text not null default 'private' check (privacy_scope = any (array[
    'private','session','family','world_public','system_internal'
  ])),
  approval_status text not null default 'candidate' check (approval_status = any (array[
    'candidate','approved','rejected'
  ])),
  idempotency_key text not null unique check (length(trim(idempotency_key)) > 0),
  created_at timestamptz not null default now(),
  unique (resident_id, brain_region, revision_no),
  unique (snapshot_id, resident_id, brain_region),
  foreign key (parent_snapshot_id, resident_id, brain_region)
    references mia_brain.cognitive_state_versions(snapshot_id, resident_id, brain_region),
  check (provenance_class <> 'UNKNOWN' or (uncertainty is not null and length(trim(uncertainty)) > 0))
);

create index if not exists cognitive_state_versions_latest_idx
  on mia_brain.cognitive_state_versions(resident_id, brain_region, revision_no desc);
create index if not exists cognitive_state_versions_parent_idx
  on mia_brain.cognitive_state_versions(parent_snapshot_id)
  where parent_snapshot_id is not null;

create table if not exists mia_brain.concept_nodes (
  concept_id uuid primary key default gen_random_uuid(),
  resident_id text not null,
  canonical_label text not null check (length(trim(canonical_label)) > 0),
  definition text not null check (length(trim(definition)) > 0),
  concept_type text not null,
  attributes jsonb not null default '{}'::jsonb check (jsonb_typeof(attributes) = 'object'),
  status text not null default 'candidate' check (status = any (array['candidate','approved','rejected'])),
  provenance_class text not null check (provenance_class = any (array[
    'USER_STATED','VERIFIED_RECORD','DERIVED','MODEL_ESTIMATE','UNKNOWN'
  ])),
  evidence_refs text[] not null default '{}'::text[],
  confidence numeric not null check (confidence >= 0 and confidence <= 1),
  uncertainty text,
  privacy_scope text not null default 'private' check (privacy_scope = any (array[
    'private','session','family','world_public','system_internal'
  ])),
  idempotency_key text not null unique check (length(trim(idempotency_key)) > 0),
  created_at timestamptz not null default now(),
  unique (concept_id, resident_id),
  check (provenance_class <> 'UNKNOWN' or (uncertainty is not null and length(trim(uncertainty)) > 0))
);

create unique index if not exists concept_nodes_resident_label_unique
  on mia_brain.concept_nodes(resident_id, lower(canonical_label));
create index if not exists concept_nodes_resident_status_idx
  on mia_brain.concept_nodes(resident_id, status, created_at desc);

create table if not exists mia_brain.concept_edges (
  edge_id uuid primary key default gen_random_uuid(),
  resident_id text not null,
  source_concept_id uuid not null,
  relation_type text not null check (length(trim(relation_type)) > 0),
  target_concept_id uuid not null,
  directional boolean not null default true,
  provenance_class text not null check (provenance_class = any (array[
    'USER_STATED','VERIFIED_RECORD','DERIVED','MODEL_ESTIMATE','UNKNOWN'
  ])),
  evidence_refs text[] not null default '{}'::text[],
  confidence numeric not null check (confidence >= 0 and confidence <= 1),
  uncertainty text,
  privacy_scope text not null default 'private' check (privacy_scope = any (array[
    'private','session','family','world_public','system_internal'
  ])),
  idempotency_key text not null unique check (length(trim(idempotency_key)) > 0),
  created_at timestamptz not null default now(),
  foreign key (source_concept_id, resident_id)
    references mia_brain.concept_nodes(concept_id, resident_id),
  foreign key (target_concept_id, resident_id)
    references mia_brain.concept_nodes(concept_id, resident_id),
  check (source_concept_id <> target_concept_id),
  check (provenance_class <> 'UNKNOWN' or (uncertainty is not null and length(trim(uncertainty)) > 0))
);

create index if not exists concept_edges_source_idx
  on mia_brain.concept_edges(resident_id, source_concept_id);
create index if not exists concept_edges_target_idx
  on mia_brain.concept_edges(resident_id, target_concept_id);

alter table mia_brain.cognitive_state_versions enable row level security;
alter table mia_brain.concept_nodes enable row level security;
alter table mia_brain.concept_edges enable row level security;

revoke all on table mia_brain.cognitive_state_versions from public, anon, authenticated;
revoke all on table mia_brain.concept_nodes from public, anon, authenticated;
revoke all on table mia_brain.concept_edges from public, anon, authenticated;

grant select, insert on table mia_brain.cognitive_state_versions to service_role;
grant select, insert on table mia_brain.concept_nodes to service_role;
grant select, insert on table mia_brain.concept_edges to service_role;

create trigger cognitive_state_versions_append_only
  before update or delete on mia_brain.cognitive_state_versions
  for each row execute function mia_brain.reject_immutable_mutation();

create trigger concept_nodes_append_only
  before update or delete on mia_brain.concept_nodes
  for each row execute function mia_brain.reject_immutable_mutation();

create trigger concept_edges_append_only
  before update or delete on mia_brain.concept_edges
  for each row execute function mia_brain.reject_immutable_mutation();

comment on table mia_brain.cognitive_state_versions is
  'Append-only, evidence-linked per-resident cognitive dimension snapshots. No runtime writes enabled by this migration.';
comment on table mia_brain.concept_nodes is
  'Append-only resident-private concept registry. Candidates are not approved knowledge.';
comment on table mia_brain.concept_edges is
  'Append-only resident-scoped concept graph; composite foreign keys prevent cross-resident concept edges.';
