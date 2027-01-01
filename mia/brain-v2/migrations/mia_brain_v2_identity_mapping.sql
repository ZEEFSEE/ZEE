-- MIA Brain V2: explicit owner-to-resident identity mapping.
-- Additive, private, append-only. No chat runtime wiring in this migration.

create table if not exists mia_brain.identity_mappings (
  mapping_id uuid primary key default gen_random_uuid(),
  owner_id text not null,
  resident_id text not null,
  mapping_version integer not null check (mapping_version > 0),
  provenance_class text not null check (provenance_class in ('USER_CONFIRMED','VERIFIED_RECORD')),
  evidence_refs text[] not null default '{}',
  status text not null default 'candidate' check (status in ('candidate','approved','superseded')),
  created_at timestamptz not null default now(),
  unique (owner_id, mapping_version)
);

create index if not exists identity_mappings_owner_latest_idx
  on mia_brain.identity_mappings (owner_id, mapping_version desc)
  where status = 'approved';

alter table mia_brain.identity_mappings enable row level security;
revoke all on mia_brain.identity_mappings from public, anon, authenticated;
grant select, insert on mia_brain.identity_mappings to service_role;
revoke update, delete, truncate, references, trigger on mia_brain.identity_mappings from service_role;

drop trigger if exists identity_mappings_append_only on mia_brain.identity_mappings;
create trigger identity_mappings_append_only
before update or delete on mia_brain.identity_mappings
for each row execute function mia_brain.reject_immutable_mutation();

comment on table mia_brain.identity_mappings is
  'Private append-only mapping from chat owner identifiers to canonical MIA resident identities. Changes require a new version.';
