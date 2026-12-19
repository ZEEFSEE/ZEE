import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(
  new URL("../migrations/mia_brain_v2_continuity_cores.sql", import.meta.url),
  "utf8",
);

test("identity, personality, relationship and memory cores are separate durable tables", () => {
  for (const table of ["identity_versions", "personality_versions", "relationship_facts", "memory_items"]) {
    assert.ok(migration.includes("create table if not exists mia_brain." + table));
  }
});

test("all continuity tables are private and protected by RLS", () => {
  for (const table of ["identity_versions", "personality_versions", "relationship_facts", "memory_items"]) {
    assert.ok(migration.includes("alter table mia_brain." + table + " enable row level security"));
    assert.ok(migration.includes("revoke all on mia_brain." + table + " from public, anon, authenticated"));
    assert.ok(migration.includes("grant select, insert on mia_brain." + table + " to service_role"));
    assert.ok(migration.includes("revoke update, delete, truncate, references, trigger on mia_brain." + table + " from service_role"));
  }
});

test("original identity and memory records are append-only", () => {
  assert.ok(migration.includes("reject_immutable_mutation"));
  for (const table of ["identity_versions", "personality_versions", "relationship_facts", "memory_items"]) {
    assert.ok(migration.includes(table + "_append_only"));
  }
  assert.ok(migration.includes("before update or delete on mia_brain."));
});

test("continuity RPC is invoker-scoped and unavailable to public client roles", () => {
  assert.ok(migration.includes("create or replace function public.mia_brain_get_continuity_context("));
  assert.ok(migration.includes("security invoker"));
  assert.ok(migration.includes("revoke all on function public.mia_brain_get_continuity_context(text,text,integer) from public, anon, authenticated"));
  assert.ok(migration.includes("grant execute on function public.mia_brain_get_continuity_context(text,text,integer) to service_role"));
});

test("memory retrieval is explicit-query-only and bounded", () => {
  assert.ok(migration.includes("p_memory_query is not null"));
  assert.ok(migration.includes("search_document @@ plainto_tsquery"));
  assert.ok(migration.includes("least(coalesce(p_memory_limit, 8), 8)"));
  assert.ok(migration.includes("limit 12"));
  assert.ok(migration.includes("'full_history_scan', false"));
  assert.ok(migration.includes("'background_jobs', false"));
});

test("migration does not seed or import private personal content", () => {
  assert.doesNotMatch(migration, /insert into mia_brain\.(identity_versions|personality_versions|relationship_facts|memory_items)/i);
  assert.doesNotMatch(migration, /AGNES_API_KEY|SUPABASE_SERVICE_ROLE_KEY|eyJ[A-Za-z0-9_-]{20,}/);
});
