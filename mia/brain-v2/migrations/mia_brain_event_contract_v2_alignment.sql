-- MIA Brain V2: align the production event ledger with the versioned V2 event envelope.
-- Additive only: legacy rows are not rewritten, no chat API/prompt/provider change,
-- no new query in the normal chat path, and no background work.

alter table mia_brain.cognitive_events
  add column if not exists schema_version text not null default 'legacy.v1',
  add column if not exists resident_kind text,
  add column if not exists evidence_class text,
  add column if not exists consent_or_policy_basis text,
  add column if not exists retention_class text,
  add column if not exists recipient_subjects text[] not null default '{}'::text[],
  add column if not exists audit_id uuid;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'cognitive_events_schema_version_nonempty') then
    alter table mia_brain.cognitive_events
      add constraint cognitive_events_schema_version_nonempty
      check (length(trim(schema_version)) > 0);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'cognitive_events_resident_kind_check') then
    alter table mia_brain.cognitive_events
      add constraint cognitive_events_resident_kind_check
      check (resident_kind is null or resident_kind = any (array['AI_AGENT','PERSON','SYSTEM']));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'cognitive_events_evidence_class_check') then
    alter table mia_brain.cognitive_events
      add constraint cognitive_events_evidence_class_check
      check (evidence_class is null or evidence_class = any (array['OBSERVED','USER_STATED','DERIVED','MODEL_ESTIMATE','SIMULATED','UNKNOWN']));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'cognitive_events_retention_class_check') then
    alter table mia_brain.cognitive_events
      add constraint cognitive_events_retention_class_check
      check (retention_class is null or retention_class = any (array['ephemeral','private_operational','private_memory','family_shared','public_approved','security_audit']));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'cognitive_events_v2_required_fields_check') then
    alter table mia_brain.cognitive_events
      add constraint cognitive_events_v2_required_fields_check
      check (
        schema_version <> 'zhi.mia.cognitive-event.v2'
        or (
          resident_kind is not null
          and evidence_class is not null
          and consent_or_policy_basis is not null
          and length(trim(consent_or_policy_basis)) > 0
          and retention_class is not null
        )
      );
  end if;
  if not exists (select 1 from pg_constraint where conname = 'cognitive_events_v2_evidence_refs_check') then
    alter table mia_brain.cognitive_events
      add constraint cognitive_events_v2_evidence_refs_check
      check (
        schema_version <> 'zhi.mia.cognitive-event.v2'
        or evidence_class not in ('OBSERVED','USER_STATED','DERIVED','MODEL_ESTIMATE')
        or cardinality(evidence_refs) > 0
      );
  end if;
  if not exists (select 1 from pg_constraint where conname = 'cognitive_events_v2_unknown_uncertainty_check') then
    alter table mia_brain.cognitive_events
      add constraint cognitive_events_v2_unknown_uncertainty_check
      check (
        schema_version <> 'zhi.mia.cognitive-event.v2'
        or evidence_class <> 'UNKNOWN'
        or (uncertainty is not null and length(trim(uncertainty)) > 0)
      );
  end if;
  if not exists (select 1 from pg_constraint where conname = 'cognitive_events_v2_simulation_id_check') then
    alter table mia_brain.cognitive_events
      add constraint cognitive_events_v2_simulation_id_check
      check (
        schema_version <> 'zhi.mia.cognitive-event.v2'
        or evidence_class <> 'SIMULATED'
        or observed_state ? 'simulation_id'
      );
  end if;
  if not exists (select 1 from pg_constraint where conname = 'cognitive_events_v2_private_memory_scope_check') then
    alter table mia_brain.cognitive_events
      add constraint cognitive_events_v2_private_memory_scope_check
      check (
        schema_version <> 'zhi.mia.cognitive-event.v2'
        or memory_status <> 'persisted_private'
        or privacy_scope = 'private'
      );
  end if;
end
$$;

comment on column mia_brain.cognitive_events.schema_version is
  'Version of the normalized event envelope. Existing rows retain legacy.v1; new V2 writers must set zhi.mia.cognitive-event.v2.';
comment on column mia_brain.cognitive_events.resident_kind is
  'AI_AGENT, PERSON, or SYSTEM. Ken remains a PERSON and is not modeled as an AI agent.';
comment on column mia_brain.cognitive_events.evidence_class is
  'OBSERVED, USER_STATED, DERIVED, MODEL_ESTIMATE, SIMULATED, or UNKNOWN; never infer a missing legacy class.';
comment on column mia_brain.cognitive_events.consent_or_policy_basis is
  'Explicit user consent or policy basis required for sharing or high-impact actions.';
comment on column mia_brain.cognitive_events.retention_class is
  'Retention category; does not itself authorize deletion.';
comment on column mia_brain.cognitive_events.recipient_subjects is
  'Explicitly authorized recipient resident IDs; empty means no cross-subject delivery.';
comment on column mia_brain.cognitive_events.audit_id is
  'Optional link to the governance audit ledger, to be populated after that ledger is deployed.';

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
     or p_idempotency_key is null or length(trim(p_idempotency_key)) = 0
     or p_user_message_id is null or length(trim(p_user_message_id)) = 0
     or p_assistant_message_id is null or length(trim(p_assistant_message_id)) = 0 then
    raise exception 'invalid_event_identity_or_evidence';
  end if;

  insert into mia_brain.cognitive_events (
    resident_id, session_id, brain_region, modality, event_type,
    observed_state, source, occurred_at, confidence, uncertainty,
    evidence_refs, privacy_scope, memory_status, write_mode,
    idempotency_key, interpretation, fact_summary,
    schema_version, resident_kind, evidence_class,
    consent_or_policy_basis, retention_class, recipient_subjects, audit_id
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
    'This event records verified chat-flow metadata only; it does not infer emotion, intent, or semantic memory.',
    array['chat-message:' || p_user_message_id, 'chat-message:' || p_assistant_message_id],
    'private', 'not_persisted', 'append_only', p_idempotency_key,
    'A user-initiated chat turn completed successfully; only bounded operational metadata was recorded.',
    'Chat turn completed; message content remains in private chat storage.',
    'zhi.mia.cognitive-event.v2', 'AI_AGENT', 'OBSERVED',
    'USER_INITIATED_CHAT', 'private_operational', '{}'::text[], null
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
