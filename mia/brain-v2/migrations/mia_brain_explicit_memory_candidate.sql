create or replace function public.mia_brain_append_memory_candidate(
  p_memory_type text,
  p_content text,
  p_source_message_id uuid,
  p_idempotency_key text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $function$
declare
  v_memory_id uuid;
begin
  if p_memory_type not in ('episodic','semantic','emotional','relational','procedural','reflective') then
    raise exception 'invalid_memory_type';
  end if;
  if p_content is null or char_length(trim(p_content)) < 1 or char_length(p_content) > 2000 then
    raise exception 'invalid_memory_content';
  end if;
  if p_source_message_id is null or p_idempotency_key is null or length(trim(p_idempotency_key)) < 8 then
    raise exception 'invalid_memory_evidence';
  end if;
  if not exists (
    select 1 from mia_brain.chat_messages m
    where m.id = p_source_message_id
      and m.owner_id = 'mia-web-user'
      and m.role = 'user'
  ) then
    raise exception 'source_user_message_not_found';
  end if;

  insert into mia_brain.memory_items (
    resident_id, memory_type, content, occurred_at, source_type, source_ref,
    evidence_class, evidence_refs, confidence, emotional_context,
    privacy_scope, status, idempotency_key
  ) values (
    'cb6d01b4-0e3f-46ee-8946-360aa91db1ea',
    p_memory_type,
    trim(p_content),
    now(),
    'explicit_user_save_request',
    'chat-message:' || p_source_message_id::text,
    'USER_STATED',
    array['chat-message:' || p_source_message_id::text],
    1.000,
    '{}'::jsonb,
    'private',
    'candidate',
    p_idempotency_key
  )
  on conflict (idempotency_key) do nothing
  returning memory_id into v_memory_id;

  if v_memory_id is null then
    select memory_id into v_memory_id
    from mia_brain.memory_items
    where idempotency_key = p_idempotency_key;
  end if;

  return jsonb_build_object(
    'saved', v_memory_id is not null,
    'status', 'candidate',
    'approved', false,
    'memory_id', v_memory_id
  );
end;
$function$;

revoke all on function public.mia_brain_append_memory_candidate(text,text,uuid,text) from public, anon, authenticated;
grant execute on function public.mia_brain_append_memory_candidate(text,text,uuid,text) to service_role;
grant usage on schema mia_brain to service_role;
grant select, insert on mia_brain.memory_items to service_role;
revoke all on mia_brain.memory_items from anon, authenticated;
