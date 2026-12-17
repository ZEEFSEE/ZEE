-- MIA Brain V2 private chat storage.
-- Applied to project oqhdqdigxugbwblgkknb on 2026-12-17.
-- Append-only message records; no public/client role access.

create table if not exists mia_brain.chat_sessions (
  session_id uuid primary key default gen_random_uuid(),
  owner_id text not null,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  metadata jsonb not null default '{}'::jsonb,
  constraint chat_sessions_owner_session_unique unique (owner_id, session_id)
);

create table if not exists mia_brain.chat_messages (
  id uuid primary key default gen_random_uuid(),
  owner_id text not null,
  session_id uuid not null,
  sequence_no bigint not null check (sequence_no > 0),
  role text not null check (role in ('user','assistant')),
  content text not null check (char_length(content) between 1 and 20000),
  client_request_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint chat_messages_session_owner_fk
    foreign key (owner_id, session_id)
    references mia_brain.chat_sessions(owner_id, session_id),
  constraint chat_messages_session_sequence_unique unique (session_id, sequence_no)
);

create index if not exists chat_messages_owner_session_sequence_idx
  on mia_brain.chat_messages(owner_id, session_id, sequence_no desc);
create unique index if not exists chat_messages_owner_request_id_unique
  on mia_brain.chat_messages(owner_id, client_request_id)
  where client_request_id is not null;

alter table mia_brain.chat_sessions enable row level security;
alter table mia_brain.chat_messages enable row level security;

revoke all on mia_brain.chat_sessions from public, anon, authenticated;
revoke all on mia_brain.chat_messages from public, anon, authenticated;
grant select, insert, update on mia_brain.chat_sessions to service_role;
grant select, insert on mia_brain.chat_messages to service_role;
revoke update, delete, truncate, references, trigger on mia_brain.chat_messages from service_role;
revoke delete, truncate, references, trigger on mia_brain.chat_sessions from service_role;

drop function if exists public.mia_chat_history(text, integer);

create or replace function public.mia_chat_history(
  p_owner_id text,
  p_limit integer default 100,
  p_session_id uuid default null
)
returns jsonb
language sql
security invoker
set search_path = ''
as $
  with selected as (
    select s.session_id
    from mia_brain.chat_sessions s
    where s.owner_id = p_owner_id
      and (p_session_id is null or s.session_id = p_session_id)
    order by
      case when p_session_id is null then s.last_message_at end desc,
      case when p_session_id is null then s.created_at end desc
    limit 1
  ), rows as (
    select m.id, m.role, m.content, m.created_at, m.sequence_no, m.metadata, m.client_request_id
    from mia_brain.chat_messages m
    join selected s on s.session_id = m.session_id
    where m.owner_id = p_owner_id
    order by m.sequence_no desc
    limit greatest(1, least(coalesce(p_limit,100),200))
  )
  select jsonb_build_object(
    'session_id', (select session_id from selected),
    'messages', coalesce((
      select jsonb_agg(to_jsonb(rows) order by rows.sequence_no asc) from rows
    ), '[]'::jsonb)
  );
$;

create or replace function public.mia_chat_create_session(p_owner_id text)
returns uuid
language sql
security invoker
set search_path = ''
as $$
  insert into mia_brain.chat_sessions(owner_id)
  values (p_owner_id)
  returning session_id;
$$;

create or replace function public.mia_chat_append_message(
  p_owner_id text,
  p_session_id uuid,
  p_role text,
  p_content text,
  p_client_request_id text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_existing mia_brain.chat_messages%rowtype;
  v_seq bigint;
  v_row mia_brain.chat_messages%rowtype;
begin
  if p_role not in ('user','assistant') then
    raise exception 'invalid_role';
  end if;
  if p_content is null or char_length(p_content) < 1 or char_length(p_content) > 20000 then
    raise exception 'invalid_content_length';
  end if;

  if p_client_request_id is not null then
    select * into v_existing
    from mia_brain.chat_messages
    where owner_id = p_owner_id and client_request_id = p_client_request_id
    limit 1;
    if found then
      return jsonb_build_object(
        'id',v_existing.id,'session_id',v_existing.session_id,
        'sequence_no',v_existing.sequence_no,'role',v_existing.role,
        'content',v_existing.content,'created_at',v_existing.created_at,
        'duplicate',true
      );
    end if;
  end if;

  perform 1
  from mia_brain.chat_sessions
  where owner_id = p_owner_id and session_id = p_session_id
  for update;
  if not found then raise exception 'session_not_found'; end if;

  if p_client_request_id is not null then
    select * into v_existing
    from mia_brain.chat_messages
    where owner_id = p_owner_id and client_request_id = p_client_request_id
    limit 1;
    if found then
      return jsonb_build_object(
        'id',v_existing.id,'session_id',v_existing.session_id,
        'sequence_no',v_existing.sequence_no,'role',v_existing.role,
        'content',v_existing.content,'created_at',v_existing.created_at,
        'duplicate',true
      );
    end if;
  end if;

  select coalesce(max(sequence_no),0)+1 into v_seq
  from mia_brain.chat_messages
  where owner_id = p_owner_id and session_id = p_session_id;

  insert into mia_brain.chat_messages(
    owner_id,session_id,sequence_no,role,content,client_request_id
  ) values (
    p_owner_id,p_session_id,v_seq,p_role,p_content,p_client_request_id
  ) returning * into v_row;

  update mia_brain.chat_sessions
  set last_message_at = v_row.created_at
  where owner_id = p_owner_id and session_id = p_session_id;

  return jsonb_build_object(
    'id',v_row.id,'session_id',v_row.session_id,
    'sequence_no',v_row.sequence_no,'role',v_row.role,
    'content',v_row.content,'created_at',v_row.created_at,
    'duplicate',false
  );
end;
$$;

revoke all on function public.mia_chat_create_session(text) from public, anon, authenticated;
revoke all on function public.mia_chat_append_message(text,uuid,text,text,text) from public, anon, authenticated;
grant execute on function public.mia_chat_history(text,integer,uuid) to service_role;
grant execute on function public.mia_chat_create_session(text) to service_role;
grant execute on function public.mia_chat_append_message(text,uuid,text,text,text) to service_role;


-- Genesis boundary: idempotently create one fresh Mia Brain V2 history session.
create or replace function public.mia_chat_start_genesis(p_owner_id text)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_session_id uuid;
  v_epoch constant text := 'mia-brain-v2-genesis-2026-12-17';
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_owner_id || ':' || v_epoch, 0));
  select s.session_id into v_session_id
  from mia_brain.chat_sessions s
  where s.owner_id = p_owner_id
    and s.metadata->>'history_epoch' = v_epoch
  order by s.created_at asc
  limit 1;
  if v_session_id is null then
    insert into mia_brain.chat_sessions(owner_id, metadata)
    values (p_owner_id, jsonb_build_object(
      'history_epoch', v_epoch,
      'genesis_label', 'Mia Brain V2 Genesis',
      'genesis_date', '2026-12-17',
      'legacy_history_policy', 'preserved_separate_not_loaded'
    ))
    returning session_id into v_session_id;
  end if;

  -- Record one factual bootstrap event; never copy user chat content here.
  insert into mia_brain.cognitive_events (
    resident_id, session_id, brain_region, modality, event_type,
    observed_state, source, occurred_at, confidence, uncertainty,
    privacy_scope, memory_status, write_mode, idempotency_key,
    interpretation, fact_summary
  ) values (
    p_owner_id, v_session_id::text, 'continuity', 'cognitive_emergence',
    'genesis_initialized',
    jsonb_build_object(
      'history_epoch', v_epoch,
      'genesis_session_id', v_session_id,
      'legacy_history', 'preserved_separate_not_loaded',
      'background_activity', 'disabled'
    ),
    'system_bootstrap', now(), 1.000, null,
    'private', 'candidate', 'append_only',
    p_owner_id || ':' || v_epoch || ':genesis-event',
    'A new isolated MIA Brain V2 history epoch was initialized.',
    'Mia Brain V2 Genesis initialized; legacy history remains separate.'
  )
  on conflict (idempotency_key) do nothing;

  return v_session_id;
end;
$$;
revoke all on function public.mia_chat_start_genesis(text) from public, anon, authenticated;
grant execute on function public.mia_chat_start_genesis(text) to service_role;
