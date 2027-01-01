-- MIA Brain V2 Phase 4: resident-owned world entities and relationship edges.
-- Existing relationship_facts remain intact; no legacy rows are copied or inferred.
-- Empty schema only; no chat integration, model calls, or background work.

create table if not exists mia_brain.world_entities (
  entity_id uuid primary key default gen_random_uuid(),
  owner_resident_id text not null,
  entity_type text not null check (entity_type = any (array[
    'person','place','object','organization','event','virtual_scene','knowledge_source'
  ])),
  display_label text not null check (length(trim(display_label)) > 0),
  attributes jsonb not null default '{}'::jsonb
    check (jsonb_typeof(attributes) = 'object'),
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
  unique (entity_id, owner_resident_id),
  check (provenance_class <> 'UNKNOWN' or (uncertainty is not null and length(trim(uncertainty)) > 0))
);

create table if not exists mia_brain.world_relation_edges (
  world_edge_id uuid primary key default gen_random_uuid(),
  owner_resident_id text not null,
  subject_entity_id uuid not null,
  relation_type text not null check (length(trim(relation_type)) > 0),
  object_entity_id uuid not null,
  valid_from timestamptz,
  valid_to timestamptz,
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
  foreign key (subject_entity_id, owner_resident_id)
    references mia_brain.world_entities(entity_id, owner_resident_id),
  foreign key (object_entity_id, owner_resident_id)
    references mia_brain.world_entities(entity_id, owner_resident_id),
  check (subject_entity_id <> object_entity_id),
  check (valid_to is null or valid_from is null or valid_to >= valid_from),
  check (provenance_class <> 'UNKNOWN' or (uncertainty is not null and length(trim(uncertainty)) > 0))
);

create index if not exists world_entities_owner_type_idx
  on mia_brain.world_entities(owner_resident_id, entity_type, created_at desc);
create index if not exists world_relation_subject_idx
  on mia_brain.world_relation_edges(owner_resident_id, subject_entity_id);
create index if not exists world_relation_object_idx
  on mia_brain.world_relation_edges(owner_resident_id, object_entity_id);

alter table mia_brain.world_entities enable row level security;
alter table mia_brain.world_relation_edges enable row level security;

revoke all on table mia_brain.world_entities from public, anon, authenticated;
revoke all on table mia_brain.world_relation_edges from public, anon, authenticated;

grant select, insert on table mia_brain.world_entities to service_role;
grant select, insert on table mia_brain.world_relation_edges to service_role;

create trigger world_entities_append_only
  before update or delete on mia_brain.world_entities
  for each row execute function mia_brain.reject_immutable_mutation();

create trigger world_relation_edges_append_only
  before update or delete on mia_brain.world_relation_edges
  for each row execute function mia_brain.reject_immutable_mutation();

comment on table mia_brain.world_entities is
  'Append-only resident-owned world entity registry; privacy defaults to private and no legacy data is auto-imported.';
comment on table mia_brain.world_relation_edges is
  'Append-only resident-owned world relation graph; composite foreign keys prohibit cross-owner edges.';
