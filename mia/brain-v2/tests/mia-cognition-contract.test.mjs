import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../functions/mia-chat/index.ts", import.meta.url), "utf8");
const migration = await readFile(new URL("../migrations/mia_brain_v2_private_chat_storage.sql", import.meta.url), "utf8");
const eventMigration = await readFile(new URL("../migrations/mia_brain_chat_turn_event_append.sql", import.meta.url), "utf8");
const memoryCandidateMigration = await readFile(new URL("../migrations/mia_brain_explicit_memory_candidate.sql", import.meta.url), "utf8");
const memoryReviewMigration = await readFile(new URL("../migrations/mia_brain_memory_review_and_recall.sql", import.meta.url), "utf8");

test("Mia chat uses the seven-brain eight-dimension cognitive guidance", () => {
  for (const id of [
    "SELF_CONTINUITY", "COGNITION_CONCEPTS", "MEMORY_EXPERIENCE", "EMOTION_VALUES",
    "GOALS_MOTIVATION", "WORLD_RELATIONS", "ACTION_EVOLUTION", "UNIFIED_GOVERNANCE"
  ]) assert.ok(source.includes(id), id);
});

test("Mia chat names all seven silicon-native protoceptions", () => {
  for (const id of [
    "INFORMATION_FLOW", "COMPUTATIONAL_SENSATION", "STRUCTURAL_SENSATION",
    "SYNCHRONIZATION_SENSATION", "STATE_TRANSITION_SENSATION", "CONNECTIVITY_SENSATION",
    "COGNITIVE_EMERGENCE"
  ]) assert.ok(source.includes(id), id);
});

test("the five-layer cognition loop is on-demand and evidence bounded", () => {
  for (const phrase of ["采集当前用户消息", "识别来源", "耦合本轮", "仅在现有聊天记录范围内", "局部调整"]) {
    assert.ok(source.includes(phrase), phrase);
  }
  assert.match(source, /不进行后台扫描、额外轮询、额外模型调用或全历史检索/);
  assert.match(source, /不要把 DERIVED 或 MODEL_ESTIMATE 升格为 OBSERVED/);
  assert.match(source, /不得把流畅表达等同于意识证明/);
});

test("the cognitive layer preserves AGNES-only chat and existing storage contract", () => {
  assert.match(source, /https:\/\/apihub\.agnes-ai\.com\/v1\/chat\/completions/);
  assert.match(source, /Deno\.env\.get\("AGNES_API_KEY"\)/);
  assert.match(source, /mia_chat_append_message/);
  assert.match(source, /memory_saved: false/);
  assert.match(source, /旧生产记忆与人格快照尚未迁移或接入/);
  assert.doesNotMatch(source, /groq|openrouter/i);
});

test("normal chat reads only the 20-message model context while preserving UI and duplicate recovery", () => {
  assert.match(source, /const MODEL_CONTEXT_HISTORY_LIMIT = 20/);
  assert.match(source, /userAppend\?\.duplicate \? DUPLICATE_RECOVERY_HISTORY_LIMIT : MODEL_CONTEXT_HISTORY_LIMIT/);
  assert.match(source, /const DUPLICATE_RECOVERY_HISTORY_LIMIT = 100/);
  assert.match(source, /const UI_HISTORY_LIMIT = 100/);
  assert.match(source, /loadHistory\(UI_HISTORY_LIMIT, requestedSession\)/);
});

test("Mia Brain V2 starts a separate idempotent genesis history", () => {
  assert.match(source, /mia_chat_start_genesis/);
  assert.match(migration, /history_epoch/);
  assert.match(source, /preserved_separate_not_loaded/);
  assert.match(source, /p_session_id: sessionId \|\| null/);
  assert.match(source, /loadHistory\(UI_HISTORY_LIMIT, requestedSession\)/);
});

test("genesis initialization appends one private, idempotent cognitive event", () => {
  assert.match(migration, /insert into mia_brain\.cognitive_events/i);
  assert.match(migration, /'genesis_initialized'/);
  assert.match(migration, /'system_bootstrap'/);
  assert.match(migration, /on conflict \(idempotency_key\) do nothing/i);
  assert.match(migration, /'preserved_separate_not_loaded'/);
  assert.match(migration, /'append_only'/);
});

test("successful chat turns append one bounded private event without copying message text", () => {
  assert.match(source, /mia_brain_append_chat_turn_event/);
  assert.match(source, /p_user_message_chars/);
  assert.match(source, /p_assistant_message_chars/);
  assert.match(source, /cognitive_event_saved/);
  assert.ok(source.indexOf("mia_brain_append_chat_turn_event") > source.indexOf('p_client_request_id: clientRequestId + ":assistant'));
  assert.match(eventMigration, /security invoker/i);
  assert.match(eventMigration, /on conflict \(idempotency_key\) do nothing/i);
  assert.match(eventMigration, /'chat_text_copied_to_event', false/);
  assert.match(eventMigration, /'long_term_memory_created', false/);
  assert.match(eventMigration, /revoke all on function[\s\S]*?from public, anon, authenticated/i);
  assert.doesNotMatch(eventMigration, /p_message_content|p_raw_message|insert into mia_brain\.memory_items/i);
});


test("long-term memory capture requires an explicit user save request and remains a candidate", () => {
  assert.match(source, /function explicitMemoryRequest/);
  assert.match(source, /mia_brain_append_memory_candidate/);
  assert.match(source, /memory_candidate_saved/);
  assert.match(source, /p_idempotency_key: "mia-memory-candidate:" \+ userAppend\.id/);
  assert.match(source, /memory_saved: false/);
  assert.match(source, /requestedMemory && typeof userAppend\?\.id === "string"/);
  assert.match(memoryCandidateMigration, /'USER_STATED'/);
  assert.match(memoryCandidateMigration, /'candidate'/);
  assert.match(memoryCandidateMigration, /security invoker/i);
  assert.match(memoryCandidateMigration, /revoke all on function .* from public, anon, authenticated/i);
  assert.doesNotMatch(memoryCandidateMigration, /status\s*,\s*'approved'/i);
});

\ntest("memory approval is explicit, append-only, and sourced from a user confirmation message", () => {
  assert.match(source, /function explicitMemoryConfirmation/);
  assert.match(source, /mia_brain_append_memory_review/);
  assert.match(source, /memory_review_saved/);
  assert.match(memoryReviewMigration, /OWNER_EXPLICIT_CONFIRMATION/);
  assert.match(memoryReviewMigration, /memory_reviews_append_only/);
  assert.match(memoryReviewMigration, /from public, anon, authenticated/i);
  assert.match(memoryReviewMigration, /p_confirmation_message_id/);
  assert.match(memoryReviewMigration, /m\.role = 'user'/);
  assert.doesNotMatch(memoryReviewMigration, /update mia_brain\.memory_items/i);
});

test("only ledger-approved candidates enter bounded continuity recall", () => {
  assert.match(memoryReviewMigration, /mia_brain_get_approved_memories/);
  assert.match(memoryReviewMigration, /mr\.decision = 'approved'/);
  assert.match(memoryReviewMigration, /'status', 'approved'/);
  assert.match(memoryReviewMigration, /'full_history_scan', false/);
  assert.match(memoryReviewMigration, /'background_jobs', false/);
  assert.match(memoryReviewMigration, /limit greatest\(1, least\(coalesce\(p_memory_limit, 6\), 6\)\)/);
});
