create table if not exists mia_brain.memory_reviews (
  review_id uuid primary key default gen_random_uuid(),
  memory_id uuid not null references mia_brain.memory_items(memory_id),
  resident_id text not null,
  decision text not null check (decision in ('approved','rejected')),
  reviewer_class text not null check (reviewer_class = 'OWNER_EXPLICIT_CONFIRMATION'),
  evidence_ref text not null,
  idempotency_key text not null unique,
  created_at timestamptz not null default now()
);

alter table mia_brain.memory_reviews enable row level security;
revoke all on mia_brain.memory_reviews from public, anon, authenticated;
grant select, insert on mia_brain.memory_reviews to service_role;
revoke update, delete, truncate, references, trigger on mia_brain.memory_reviews from service_role;
create trigger memory_reviews_append_only
before update or delete on mia_brain.memory_reviews
for each row execute function mia_brain.reject_immutable_mutation();

create index if not exists memory_reviews_latest_idx
  on mia_brain.memory_reviews(memory_id, created_at desc, review_id desc);
create index if not exists memory_items_candidate_resident_time_idx
  on mia_brain.memory_items(resident_id, occurred_at desc)
  where status = 'candidate';
create index if not exists memory_items_candidate_search_idx
  on mia_brain.memory_items using gin(search_document)
  where status = 'candidate';

create or replace function public.mia_brain_append_memory_review(
  p_content text,
  p_confirmation_message_id uuid,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_memory_id uuid;
  v_review_id uuid;
  v_latest_decision text;
begin
  if p_content is null or char_length(trim(p_content)) < 1 or char_length(p_content) > 2000 then
    raise exception 'invalid_memory_confirmation';
  end if;
  if p_confirmation_message_id is null or p_idempotency_key is null
     or length(trim(p_idempotency_key)) < 8 then
    raise exception 'invalid_memory_review_evidence';
  end if;

  if not exists (
    select 1 from mia_brain.chat_messages m
    where m.id = p_confirmation_message_id
      and m.owner_id = 'mia-web-user'
      and m.role = 'user'
  ) then
    raise exception 'source_confirmation_message_not_found';
  end if;

  select mi.memory_id into v_memory_id
  from mia_brain.memory_items mi
  where mi.resident_id = 'cb6d01b4-0e3f-46ee-8946-360aa91db1ea'
    and mi.status = 'candidate'
    and mi.content = trim(p_content)
  order by mi.created_at desc, mi.memory_id desc
  limit 1;

  if v_memory_id is null then
    raise exception 'matching_memory_candidate_not_found';
  end if;

  select mr.decision into v_latest_decision
  from mia_brain.memory_reviews mr
  where mr.memory_id = v_memory_id
  order by mr.created_at desc, mr.review_id desc
  limit 1;

  if v_latest_decision = 'approved' then
    return jsonb_build_object(
      'approved', true,
      'already_approved', true,
      'memory_id', v_memory_id
    );
  end if;

  insert into mia_brain.memory_reviews (
    memory_id, resident_id, decision, reviewer_class, evidence_ref, idempotency_key
  ) values (
    v_memory_id,
    'cb6d01b4-0e3f-46ee-8946-360aa91db1ea',
    'approved',
    'OWNER_EXPLICIT_CONFIRMATION',
    'chat-message:' || p_confirmation_message_id::text,
    p_idempotency_key
  )
  on conflict (idempotency_key) do nothing
  returning review_id into v_review_id;

  if v_review_id is null then
    select review_id into v_review_id
    from mia_brain.memory_reviews
    where idempotency_key = p_idempotency_key;
  end if;

  return jsonb_build_object(
    'approved', v_review_id is not null,
    'already_approved', false,
    'memory_id', v_memory_id,
    'review_id', v_review_id
  );
end;
$function$;

revoke all on function public.mia_brain_append_memory_review(text,uuid,text) from public, anon, authenticated;
grant execute on function public.mia_brain_append_memory_review(text,uuid,text) to service_role;

create or replace function public.mia_brain_get_approved_memories(
  p_resident_id text,
  p_memory_query text,
  p_memory_limit integer
)
returns jsonb
language sql
security invoker
set search_path = ''
as $function$
  select coalesce(jsonb_agg(
    jsonb_build_object(
      'memory_id', picked.memory_id,
      'resident_id', picked.resident_id,
      'memory_type', picked.memory_type,
      'content', picked.content,
      'occurred_at', picked.occurred_at,
      'source_type', picked.source_type,
      'source_ref', picked.source_ref,
      'evidence_class', picked.evidence_class,
      'evidence_refs', picked.evidence_refs,
      'confidence', picked.confidence,
      'emotional_context', picked.emotional_context,
      'privacy_scope', picked.privacy_scope,
      'status', 'approved',
      'approval_record_id', picked.review_id,
      'approved_at', picked.reviewed_at
    )
    order by picked.rank_score desc, picked.occurred_at desc nulls last
  ), '[]'::jsonb)
  from (
    select
      mi.memory_id, mi.resident_id, mi.memory_type, mi.content, mi.occurred_at,
      mi.source_type, mi.source_ref, mi.evidence_class, mi.evidence_refs,
      mi.confidence, mi.emotional_context, mi.privacy_scope,
      mr.review_id, mr.created_at as reviewed_at,
      ts_rank(mi.search_document, plainto_tsquery('simple', p_memory_query)) as rank_score
    from mia_brain.memory_items mi
    join lateral (
      select r.review_id, r.decision, r.created_at
      from mia_brain.memory_reviews r
      where r.memory_id = mi.memory_id
      order by r.created_at desc, r.review_id desc
      limit 1
    ) mr on mr.decision = 'approved'
    where mi.resident_id = p_resident_id
      and mi.status = 'candidate'
      and p_memory_query is not null
      and length(trim(p_memory_query)) > 0
      and (
        mi.search_document @@ plainto_tsquery('simple', p_memory_query)
        or position(lower(trim(p_memory_query)) in lower(mi.content)) > 0
      )
    order by rank_score desc, mi.occurred_at desc nulls last
    limit greatest(1, least(coalesce(p_memory_limit, 6), 6))
  ) picked;
$function$;

revoke all on function public.mia_brain_get_approved_memories(text,text,integer) from public, anon, authenticated;
grant execute on function public.mia_brain_get_approved_memories(text,text,integer) to service_role;

create or replace function public.mia_chat_history(
  p_owner_id text,
  p_limit integer default 100,
  p_session_id uuid default null,
  p_include_continuity boolean default false,
  p_memory_query text default null
)
returns jsonb
language sql
security invoker
set search_path = ''
as $function$
  with selected as (
    select s.session_id
    from mia_brain.chat_sessions s
    where s.owner_id = p_owner_id
      and (p_session_id is null or s.session_id = p_session_id)
    order by
      case when p_session_id is null then s.last_message_at end desc,
      case when p_session_id is null then s.created_at end desc
    limit 1
  ),
  rows as (
    select m.id, m.role, m.content, m.created_at, m.sequence_no, m.metadata, m.client_request_id
    from mia_brain.chat_messages m
    join selected s on s.session_id = m.session_id
    where m.owner_id = p_owner_id
    order by m.sequence_no desc
    limit greatest(1, least(coalesce(p_limit,100),200))
  ),
  mapped as (
    select im.resident_id, im.mapping_version
    from mia_brain.identity_mappings im
    where p_include_continuity
      and im.owner_id = p_owner_id
      and im.status = 'approved'
    order by im.mapping_version desc
    limit 1
  ),
  continuity as (
    select jsonb_build_object(
      'status', case when mapped.resident_id is null then 'identity_mapping_missing' else 'connected' end,
      'resident_id', mapped.resident_id,
      'mapping_version', mapped.mapping_version,
      'identity', (
        select to_jsonb(i) - 'created_at'
        from mia_brain.identity_versions i
        where i.resident_id = mapped.resident_id and i.status = 'approved'
        order by i.version_no desc limit 1
      ),
      'personality', (
        select to_jsonb(p) - 'created_at'
        from mia_brain.personality_versions p
        where p.resident_id = mapped.resident_id and p.status = 'approved'
        order by p.version_no desc limit 1
      ),
      'relationships', coalesce((
        select jsonb_agg(to_jsonb(r) - 'created_at' order by r.created_at desc)
        from (
          select relationship_fact_id, subject_resident_id, relation_type,
                 object_resident_id, fact_text, provenance_class, evidence_refs, confidence, created_at
          from mia_brain.relationship_facts
          where mapped.resident_id is not null
            and status = 'approved'
            and (subject_resident_id = mapped.resident_id or object_resident_id = mapped.resident_id)
          order by created_at desc limit 12
        ) r
      ), '[]'::jsonb),
      'memories', public.mia_brain_get_approved_memories(mapped.resident_id, p_memory_query, 6),
      'retrieval_policy', jsonb_build_object(
        'identity_versions', 1,
        'personality_versions', 1,
        'relationship_limit', 12,
        'memory_limit', 6,
        'memory_search', 'explicit_user_message_only',
        'approval_ledger', true,
        'full_history_scan', false,
        'background_jobs', false
      )
    ) as payload
    from (select 1) seed
    left join mapped on true
  )
  select jsonb_build_object(
    'session_id', (select session_id from selected),
    'messages', coalesce((
      select jsonb_agg(to_jsonb(rows) order by rows.sequence_no asc) from rows
    ), '[]'::jsonb),
    'continuity', case
      when p_include_continuity then (select payload from continuity)
      else null
    end
  );
$function$;

revoke all on function public.mia_chat_history(text,integer,uuid,boolean,text) from public, anon, authenticated;
grant execute on function public.mia_chat_history(text,integer,uuid,boolean,text) to service_role;
