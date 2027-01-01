-- MIA Brain V2: append one bounded operational event after a successful user chat turn.
-- No raw message text, emotion inference, long-term memory creation, or background activity.
-- Service-role-only execution; event insertion is idempotent and append-only.

create or replace function public.mia_brain_append_chat_turn_event(
  p_session_id text,
  p_idempotency_key text,
  p_user_message_id text,
  p_assistant_message_id text,
  p_user_message_chars integer,
  p_assistant_message_chars integer,
  p_context_message_count integer,
  p_continuity_status text
)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_rows integer := 0;
begin
  if p_session_id is null or length(trim(p_session_id)) = 0
     or p_idempotency_key is null or length(trim(p_idempotency_key)) = 0 then
    raise exception 'invalid_event_identity';
  end if;

  insert into mia_brain.cognitive_events (
    resident_id, session_id, brain_region, modality, event_type,
    observed_state, source, occurred_at, confidence, uncertainty,
    evidence_refs, privacy_scope, memory_status, write_mode,
    idempotency_key, interpretation, fact_summary
  ) values (
    'cb6d01b4-0e3f-46ee-8946-360aa91db1ea',
    p_session_id, 'cognition', 'information_flow', 'chat_turn_completed',
    jsonb_build_object(
      'user_message_chars', greatest(0, least(coalesce(p_user_message_chars, 0), 2000)),
      'assistant_message_chars', greatest(0, least(coalesce(p_assistant_message_chars, 0), 20000)),
      'context_message_count', greatest(0, least(coalesce(p_context_message_count, 0), 20)),
      'continuity_status', left(coalesce(p_continuity_status, 'unknown'), 64),
      'chat_text_copied_to_event', false,
      'long_term_memory_created', false
    ),
    'mia-chat-runtime', now(), 1.000,
    'This event records chat flow metadata only; it does not infer emotion, intent, or semantic memory.',
    array_remove(array[
      case when p_user_message_id is not null then 'chat-message:' || p_user_message_id end,
      case when p_assistant_message_id is not null then 'chat-message:' || p_assistant_message_id end
    ], null),
    'private', 'not_persisted', 'append_only', p_idempotency_key,
    'A user-initiated chat turn completed successfully; only bounded operational metadata was recorded.',
    'Chat turn completed; message content remains in private chat storage.'
  )
  on conflict (idempotency_key) do nothing;

  get diagnostics v_rows = row_count;
  return jsonb_build_object('inserted', v_rows > 0, 'idempotency_key', p_idempotency_key);
end;
$$;

revoke all on function public.mia_brain_append_chat_turn_event(text,text,text,text,integer,integer,integer,text)
  from public, anon, authenticated;
grant execute on function public.mia_brain_append_chat_turn_event(text,text,text,text,integer,integer,integer,text)
  to service_role;
