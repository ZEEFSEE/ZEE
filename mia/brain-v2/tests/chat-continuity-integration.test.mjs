import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const runtime = await readFile(new URL("functions/mia-chat/index.ts", root), "utf8");
const migration = await readFile(new URL("migrations/mia_chat_history_continuity_context.sql", root), "utf8");

test("chat history RPC resolves owner mapping and bounded approved context in one request", () => {
  assert.match(runtime, /p_include_continuity:\s*includeContinuity/);
  assert.match(runtime, /p_memory_query:\s*includeContinuity \? \(memoryQuery \|\| null\)/);
  assert.match(runtime, /loadHistory\([\s\S]*?true,[\s\S]*?String\(body\.message \|\| ""\)/);
  assert.match(migration, /mia_brain\.identity_mappings/);
  assert.match(migration, /im\.status = 'approved'/);
  assert.match(migration, /limit 6/);
  assert.match(migration, /limit 12/);
  assert.match(migration, /p_include_continuity boolean default false/);
});

test("continuity packet includes only approved records and is strictly bounded", () => {
  assert.match(migration, /i\.status = 'approved'/);
  assert.match(migration, /p\.status = 'approved'/);
  assert.match(migration, /status = 'approved'/);
  assert.match(runtime, /continuityPrompt\(continuityContext\)/);
  assert.match(runtime, /slice\(0, 9000\)/);
  assert.match(runtime, /relevant_memories: memories\.slice\(0, 6\)/);
  assert.match(runtime, /relationships: relationships\.slice\(0, 12\)/);
});

test("history-only calls do not request continuity retrieval", () => {
  assert.match(runtime, /async function loadHistory\([\s\S]*?includeContinuity = false/);
  assert.match(runtime, /p_memory_query: includeContinuity \? \(memoryQuery \|\| null\) : null/);
  assert.match(runtime, /if \(action === "history"\)[\s\S]*?loadHistory\(UI_HISTORY_LIMIT, requestedSession\)/);
});

test("AGNES remains the sole model provider and no background scheduler is introduced", () => {
  assert.match(runtime, /AGNES_ENDPOINT/);
  assert.match(runtime, /AGNES_API_KEY/);
  assert.doesNotMatch(runtime, /groq|openai\.com\/v1\/chat/i);
  assert.doesNotMatch(migration, /cron\.schedule|pg_cron|create trigger/i);
});
