-- MIA Brain V2: resolve chat owner and fetch compact continuity context
-- in the existing history RPC. One network round-trip per chat turn; no jobs.

drop function if exists public.mia_chat_history(text, integer, uuid);

create function public.mia_chat_history(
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
      'memories', coalesce((
        select jsonb_agg(to_jsonb(m) - 'search_document' - 'created_at'
                         order by ts_rank(m.search_document, plainto_tsquery('simple', p_memory_query)) desc,
                                  m.occurred_at desc nulls last)
        from (
          select memory_id, resident_id, memory_type, content, occurred_at,
                 source_type, source_ref, evidence_class, evidence_refs,
                 confidence, emotional_context, privacy_scope, status, search_document
          from mia_brain.memory_items
          where mapped.resident_id is not null
            and resident_id = mapped.resident_id
            and status = 'approved'
            and p_memory_query is not null
            and length(trim(p_memory_query)) > 0
            and search_document @@ plainto_tsquery('simple', p_memory_query)
          order by ts_rank(search_document, plainto_tsquery('simple', p_memory_query)) desc,
                   occurred_at desc nulls last
          limit 6
        ) m
      ), '[]'::jsonb),
      'retrieval_policy', jsonb_build_object(
        'identity_versions', 1,
        'personality_versions', 1,
        'relationship_limit', 12,
        'memory_limit', 6,
        'memory_search', 'explicit_user_message_only',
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

revoke all on function public.mia_chat_history(text, integer, uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.mia_chat_history(text, integer, uuid, boolean, text) to service_role;
