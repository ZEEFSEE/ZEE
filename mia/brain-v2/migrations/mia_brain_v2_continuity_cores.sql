-- MIA Brain V2: immutable identity, personality, relationship and memory foundations.
-- Additive migration. Does not seed, import, rewrite or delete any personal data.
-- Private service-role access only. No jobs, polling or background workers.

create table if not exists mia_brain.identity_versions (
  identity_version_id uuid primary key default gen_random_uuid(),
  resident_id text not null,
  version_no integer not null check (version_no > 0),
  display_name text not null,
  identity_summary text not null,
  role_context jsonb not null default '{}'::jsonb check (jsonb_typeof(role_context) = 'object'),
  core_principles jsonb not null default '{}'::jsonb check (jsonb_typeof(core_principles) = 'object'),
  provenance_class text not null check (provenance_class in ('USER_STATED','VERIFIED_RECORD','DERIVED','MODEL_ESTIMATE','UNKNOWN')),
  evidence_refs text[] not null default '{}',
  status text not null default 'candidate' check (status in ('candidate','approved')),
  created_at timestamptz not null default now(),
  unique (resident_id, version_no)
);

create table if not exists mia_brain.personality_versions (
  personality_version_id uuid primary key default gen_random_uuid(),
  resident_id text not null,
  version_no integer not null check (version_no > 0),
  personality_profile jsonb not null check (jsonb_typeof(personality_profile) = 'object'),
  expression_guidance jsonb not null default '{}'::jsonb check (jsonb_typeof(expression_guidance) = 'object'),
  values_profile jsonb not null default '{}'::jsonb check (jsonb_typeof(values_profile) = 'object'),
  provenance_class text not null check (provenance_class in ('USER_STATED','VERIFIED_RECORD','DERIVED','MODEL_ESTIMATE','UNKNOWN')),
  evidence_refs text[] not null default '{}',
  status text not null default 'candidate' check (status in ('candidate','approved')),
  created_at timestamptz not null default now(),
  unique (resident_id, version_no)
);

create table if not exists mia_brain.relationship_facts (
  relationship_fact_id uuid primary key default gen_random_uuid(),
  subject_resident_id text not null,
  relation_type text not null,
  object_resident_id text not null,
  fact_text text not null,
  provenance_class text not null check (provenance_class in ('USER_STATED','VERIFIED_RECORD','DERIVED','MODEL_ESTIMATE','UNKNOWN')),
  evidence_refs text[] not null default '{}',
  confidence numeric(4,3) not null default 1.000 check (confidence between 0 and 1),
  status text not null default 'candidate' check (status in ('candidate','approved')),
  created_at timestamptz not null default now()
);

create table if not exists mia_brain.memory_items (
  memory_id uuid primary key default gen_random_uuid(),
  resident_id text not null,
  memory_type text not null check (memory_type in ('episodic','semantic','emotional','relational','procedural','reflective')),
  content text not null check (char_length(content) between 1 and 12000),
  occurred_at timestamptz,
  source_type text not null,
  source_ref text,
  evidence_class text not null check (evidence_class in ('USER_STATED','VERIFIED_RECORD','DERIVED','MODEL_ESTIMATE','UNKNOWN')),
  evidence_refs text[] not null default '{}',
  confidence numeric(4,3) not null default 1.000 check (confidence between 0 and 1),
  emotional_context jsonb not null default '{}'::jsonb check (jsonb_typeof(emotional_context) = 'object'),
  privacy_scope text not null default 'private' check (privacy_scope = 'private'),
  status text not null default 'candidate' check (status in ('candidate','approved','rejected')),
  idempotency_key text not null unique,
  search_document tsvector generated always as (to_tsvector('simple', coalesce(content, ''))) stored,
  created_at timestamptz not null default now()
);

create index if not exists identity_versions_latest_idx
  on mia_brain.identity_versions (resident_id, version_no desc) where status = 'approved';
create index if not exists personality_versions_latest_idx
  on mia_brain.personality_versions (resident_id, version_no desc) where status = 'approved';
create index if not exists relationship_facts_subject_idx
  on mia_brain.relationship_facts (subject_resident_id, created_at desc) where status = 'approved';
create index if not exists memory_items_resident_time_idx
  on mia_brain.memory_items (resident_id, occurred_at desc) where status = 'approved';
create index if not exists memory_items_search_idx
  on mia_brain.memory_items using gin (search_document) where status = 'approved';

alter table mia_brain.identity_versions enable row level security;
alter table mia_brain.personality_versions enable row level security;
alter table mia_brain.relationship_facts enable row level security;
alter table mia_brain.memory_items enable row level security;

revoke all on mia_brain.identity_versions from public, anon, authenticated;
revoke all on mia_brain.personality_versions from public, anon, authenticated;
revoke all on mia_brain.relationship_facts from public, anon, authenticated;
revoke all on mia_brain.memory_items from public, anon, authenticated;

grant select, insert on mia_brain.identity_versions to service_role;
grant select, insert on mia_brain.personality_versions to service_role;
grant select, insert on mia_brain.relationship_facts to service_role;
grant select, insert on mia_brain.memory_items to service_role;

revoke update, delete, truncate, references, trigger on mia_brain.identity_versions from service_role;
revoke update, delete, truncate, references, trigger on mia_brain.personality_versions from service_role;
revoke update, delete, truncate, references, trigger on mia_brain.relationship_facts from service_role;
revoke update, delete, truncate, references, trigger on mia_brain.memory_items from service_role;

create or replace function mia_brain.reject_immutable_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'MIA Brain V2 records are append-only; create a new version or event';
end;
$$;
revoke all on function mia_brain.reject_immutable_mutation() from public, anon, authenticated, service_role;

drop trigger if exists identity_versions_append_only on mia_brain.identity_versions;
create trigger identity_versions_append_only before update or delete on mia_brain.identity_versions
for each row execute function mia_brain.reject_immutable_mutation();
drop trigger if exists personality_versions_append_only on mia_brain.personality_versions;
create trigger personality_versions_append_only before update or delete on mia_brain.personality_versions
for each row execute function mia_brain.reject_immutable_mutation();
drop trigger if exists relationship_facts_append_only on mia_brain.relationship_facts;
create trigger relationship_facts_append_only before update or delete on mia_brain.relationship_facts
for each row execute function mia_brain.reject_immutable_mutation();
drop trigger if exists memory_items_append_only on mia_brain.memory_items;
create trigger memory_items_append_only before update or delete on mia_brain.memory_items
for each row execute function mia_brain.reject_immutable_mutation();

create or replace function public.mia_brain_get_continuity_context(
  p_resident_id text,
  p_memory_query text default null,
  p_memory_limit integer default 8
)
returns jsonb
language sql
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'resident_id', p_resident_id,
    'identity', (
      select to_jsonb(i) - 'created_at'
      from mia_brain.identity_versions i
      where i.resident_id = p_resident_id and i.status = 'approved'
      order by i.version_no desc
      limit 1
    ),
    'personality', (
      select to_jsonb(p) - 'created_at'
      from mia_brain.personality_versions p
      where p.resident_id = p_resident_id and p.status = 'approved'
      order by p.version_no desc
      limit 1
    ),
    'relationships', coalesce((
      select jsonb_agg(to_jsonb(r) - 'created_at' order by r.created_at desc)
      from (
        select relationship_fact_id, subject_resident_id, relation_type,
               object_resident_id, fact_text, provenance_class, evidence_refs, confidence, created_at
        from mia_brain.relationship_facts
        where subject_resident_id = p_resident_id and status = 'approved'
        order by created_at desc
        limit 12
      ) r
    ), '[]'::jsonb),
    'memories', coalesce((
      select jsonb_agg(to_jsonb(m) - 'search_document' - 'created_at'
                       order by ts_rank(m.search_document, plainto_tsquery('simple', p_memory_query)) desc,
                                m.occurred_at desc nulls last)
      from (
        select memory_id, resident_id, memory_type, content, occurred_at,
               source_type, source_ref, evidence_class, evidence_refs,
               confidence, emotional_context, privacy_scope, status,
               search_document
        from mia_brain.memory_items
        where resident_id = p_resident_id
          and status = 'approved'
          and p_memory_query is not null
          and length(trim(p_memory_query)) > 0
          and search_document @@ plainto_tsquery('simple', p_memory_query)
        order by ts_rank(search_document, plainto_tsquery('simple', p_memory_query)) desc,
                 occurred_at desc nulls last
        limit greatest(1, least(coalesce(p_memory_limit, 8), 8))
      ) m
    ), '[]'::jsonb),
    'retrieval_policy', jsonb_build_object(
      'identity_versions', 1,
      'personality_versions', 1,
      'relationship_limit', 12,
      'memory_limit', greatest(1, least(coalesce(p_memory_limit, 8), 8)),
      'memory_search', 'explicit_query_only',
      'full_history_scan', false,
      'background_jobs', false
    )
  );
$$;

revoke all on function public.mia_brain_get_continuity_context(text,text,integer) from public, anon, authenticated;
grant execute on function public.mia_brain_get_continuity_context(text,text,integer) to service_role;
