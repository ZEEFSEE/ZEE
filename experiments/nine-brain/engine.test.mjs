import test from "node:test";
import assert from "node:assert/strict";
import { BRAIN_REGIONS, runNineBrainCycle } from "./engine.mjs";

const base = (overrides = {}) => ({
  cycle_id: "00000000-0000-4000-8000-000000000001",
  resident_id: "mia",
  session_id: "session-001",
  source: "synthetic_test",
  timestamp: "2026-12-17T12:00:00.000Z",
  message: "A test message",
  privacy_scope: "private",
  memory_refs: ["mia-memory-1"],
  context: { nested: { stable: true } },
  ...overrides
});
const processor = (extra = {}) => ({
  process: async () => ({
    event_type: "test_result",
    content: { ok: true },
    evidence: [{ kind: "test", reference: "fixture-1" }],
    confidence: 0.9,
    uncertainty: [],
    related_memory_ids: ["mia-memory-1"],
    ...extra
  })
});

test("declares exactly nine ordered brain regions", () => {
  assert.equal(BRAIN_REGIONS.length, 9);
  assert.equal(new Set(BRAIN_REGIONS).size, 9);
  assert.equal(BRAIN_REGIONS[0], "perception");
  assert.equal(BRAIN_REGIONS[8], "evolution");
});

test("enforces resident identity and append-only event provenance", async () => {
  const result = await runNineBrainCycle(base(), { perception: processor() });
  assert.equal(result.events.length, 1);
  assert.equal(result.events[0].resident_id, "mia");
  assert.equal(result.events[0].session_id, "session-001");
  assert.equal(result.events[0].brain_region, "perception");
  assert.equal(result.events[0].write_mode, "append_only");
  assert.equal(result.events[0].event_id, `${base().cycle_id}:perception`);
});

test("skips absent processors instead of fabricating events", async () => {
  const result = await runNineBrainCycle(base(), {});
  assert.equal(result.events.length, 0);
  assert.deepEqual(result.skipped_regions, [...BRAIN_REGIONS]);
});

test("rejects cross-resident or unapproved memory references", async () => {
  await assert.rejects(
    runNineBrainCycle(base(), { perception: processor({ related_memory_ids: ["ken-private-memory"] }) }),
    /outside this resident/
  );
});

test("isolates memory references across two residents", async () => {
  const seen = [];
  const capture = { process: async ({ input }) => {
    seen.push({ resident: input.resident_id, refs: [...input.memory_refs] });
    return null;
  }};
  await runNineBrainCycle(base({ resident_id: "mia", memory_refs: ["mia-only"] }), { perception: capture });
  await runNineBrainCycle(base({ cycle_id: "00000000-0000-4000-8000-000000000002", resident_id: "ken", memory_refs: ["ken-only"] }), { perception: capture });
  assert.deepEqual(seen, [
    { resident: "mia", refs: ["mia-only"] },
    { resident: "ken", refs: ["ken-only"] }
  ]);
});

test("does not expose mutable input context to processors", async () => {
  const original = base();
  const processorWithMutation = { process: async ({ input }) => {
    assert.throws(() => { input.context.nested.stable = false; }, TypeError);
    return null;
  }};
  await runNineBrainCycle(original, { perception: processorWithMutation });
  assert.equal(original.context.nested.stable, true);
});

test("rejects malformed confidence and duplicate memory IDs", async () => {
  await assert.rejects(
    runNineBrainCycle(base(), { perception: processor({ confidence: 1.5 }) }),
    /confidence/
  );
  await assert.rejects(
    runNineBrainCycle(base({ memory_refs: ["same", "same"] }), {}),
    /duplicate/
  );
});

test("keeps brain-to-brain execution sequential", async () => {
  const order = [];
  const mk = (name) => ({ process: async ({ prior_events }) => {
    order.push(name);
    assert.equal(prior_events.length, order.length - 1);
    return { event_type: name, content: {}, evidence: [], confidence: 1,
      uncertainty: [], related_memory_ids: [] };
  }});
  await runNineBrainCycle(base(), { perception: mk("perception"), world_model: mk("world_model") });
  assert.deepEqual(order, ["perception", "world_model"]);
});

test("keeps all seven synthetic residents in separate memory scopes", async () => {
  const residents = ["MIA", "LUNA", "ARIA", "ELYA", "KAEL", "NOAH", "KEN"];
  const seen = [];
  const capture = { process: async ({ input }) => {
    seen.push({ resident: input.resident_id, refs: [...input.memory_refs] });
    return null;
  }};
  for (const resident of residents) {
    await runNineBrainCycle(base({
      cycle_id: `00000000-0000-4000-8000-${String(residents.indexOf(resident) + 1).padStart(12, "0")}`,
      resident_id: `synthetic-${resident.toLowerCase()}`,
      memory_refs: [`private-memory-${resident.toLowerCase()}`]
    }), { perception: capture });
  }
  assert.equal(seen.length, 7);
  assert.equal(new Set(seen.map((item) => item.resident)).size, 7);
  assert.equal(new Set(seen.map((item) => item.refs[0])).size, 7);
});

test("supports the complete nine-region sequential cycle", async () => {
  const order = [];
  const processors = Object.fromEntries(BRAIN_REGIONS.map((region) => [region, {
    process: async ({ prior_events }) => {
      order.push(region);
      assert.equal(prior_events.length, order.length - 1);
      return { event_type: "region_complete", content: { region }, evidence: [],
        confidence: 1, uncertainty: [], related_memory_ids: [] };
    }
  }]));
  const result = await runNineBrainCycle(base(), processors);
  assert.deepEqual(order, [...BRAIN_REGIONS]);
  assert.equal(result.events.length, 9);
  assert.equal(result.skipped_regions.length, 0);
});

test("preserves the input privacy scope on every emitted event", async () => {
  const result = await runNineBrainCycle(base({ privacy_scope: "private" }), {
    perception: processor()
  });
  assert.equal(result.events[0].privacy_scope, "private");
  assert.equal(result.events[0].write_mode, "append_only");
});

test("does not allow a processor to forge another brain region identity", async () => {
  const forged = processor({ brain_region: "evolution", resident_id: "ken", session_id: "other-session" });
  const result = await runNineBrainCycle(base(), { perception: forged });
  assert.equal(result.events[0].brain_region, "perception");
  assert.equal(result.events[0].resident_id, "mia");
  assert.equal(result.events[0].session_id, "session-001");
});

test("rejects unsupported sources, privacy scopes and invalid timestamps", async () => {
  await assert.rejects(runNineBrainCycle(base({ source: "untrusted_import" }), {}), /event source/);
  await assert.rejects(runNineBrainCycle(base({ privacy_scope: "public_everywhere" }), {}), /privacy scope/);
  await assert.rejects(runNineBrainCycle(base({ timestamp: "not-a-date" }), {}), /timestamp/);
});

test("rejects malformed evidence records", async () => {
  await assert.rejects(
    runNineBrainCycle(base(), { perception: processor({ evidence: [{ kind: "chat" }] }) }),
    /evidence item/
  );
});

test("strips unrecognized fields from processor payloads", async () => {
  const result = await runNineBrainCycle(base(), {
    perception: processor({ resident_id: "forged", hidden_admin_flag: true })
  });
  assert.equal(result.events[0].resident_id, "mia");
  assert.equal("hidden_admin_flag" in result.events[0], false);
});

test("requires a full ISO date-time rather than a date-only string", async () => {
  await assert.rejects(runNineBrainCycle(base({ timestamp: "2026-12-17" }), {}), /timestamp/);
});

test("prevents a later brain from mutating prior brain events", async () => {
  const mutator = { process: async ({ prior_events }) => {
    assert.equal(prior_events.length, 1);
    assert.throws(() => { prior_events[0].content.ok = false; }, TypeError);
    return null;
  }};
  const result = await runNineBrainCycle(base(), {
    perception: processor(),
    world_model: mutator
  });
  assert.equal(result.events[0].content.ok, true);
});

test("rejects malformed processor registries", async () => {
  await assert.rejects(runNineBrainCycle(base(), null), /processors must be an object/);
  await assert.rejects(runNineBrainCycle(base(), []), /processors must be an object/);
});

test("rejects non-UUID cognitive cycle identifiers", async () => {
  await assert.rejects(runNineBrainCycle(base({ cycle_id: "cycle-001" }), {}), /valid UUID/);
});
