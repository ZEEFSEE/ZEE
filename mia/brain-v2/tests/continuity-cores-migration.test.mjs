import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const migration = await readFile(
  new URL("../migrations/mia_brain_v2_continuity_cores.sql", import.meta.url),
  "utf8",
);

test("identity, personality, relationship and memory cores are separate durable tables", () => {
  for (const table of ["identity_versions", "personality_versions", "relationship_facts", "memory_items"]) {
    assert.match(migration, new RegExp("create table if not exists mia_brain\\." + table));
  }
});

test("all continuity tables are private and protected by RLS", () => {
  for (const table of ["identity_versions", "personality_versions", "relationship_facts", "memory_items"]) {
    assert.match(migration, new RegExp("alter table mia_brain\\." + table + " enable row level security"));
    assert.match(migration, new RegExp("revoke all on mia_brain\\." + table + " from public, anon, authenticated"));
    assert.match(migration, new RegExp("grant select, insert on mia_brain\\." + table + " to service_role"));
    assert.match(migration, new RegExp("revoke update, delete, truncate[^;]+ on mia_brain\\." + table + " from service_role"));
  }
});

test("original identity and memory records are append-only", () => {
  assert.match(migration, /reject_immutable_mutation/);
  for (const table of ["identity_versions", "personality_versions", "relationship_facts", "memory_items"]) {
    assert.match(migration, new RegExp(table + "_append_only"));
  }
  assert.match(migration, /create trigger [a-z_]+ before update or delete/);
});

test("continuity RPC is invoker-scoped and unavailable to public client roles", () => {
  assert.match(migration, /create or replace function public\\.mia_brain_get_continuity_context/);
  assert.match(migration, /security invoker/);
  assert.match(migration, /revoke all on function public\\.mia_brain_get_continuity_context\\(text,text,integer\\) from public, anon, authenticated/);
  assert.match(migration, /grant execute on function public\\.mia_brain_get_continuity_context\\(text,text,integer\\) to service_role/);
});

test("memory retrieval is explicit-query-only and bounded", () => {
  assert.match(migration, /p_memory_query is not null/);
  assert.match(migration, /search_document @@ plainto_tsquery/);
  assert.match(migration, /least\\(coalesce\\(p_memory_limit, 8\\), 8\\)/);
  assert.match(migration, /limit 12/);
  assert.match(migration, /full_history_scan', false/);
  assert.match(migration, /background_jobs', false/);
});

test("migration does not seed or import private personal content", () => {
  assert.doesNotMatch(migration, /insert into mia_brain\\.(identity_versions|personality_versions|relationship_facts|memory_items)/i);
  assert.doesNotMatch(migration, /AGNES_API_KEY|SUPABASE_SERVICE_ROLE_KEY|eyJ[A-Za-z0-9_-]{20,}/);
});
