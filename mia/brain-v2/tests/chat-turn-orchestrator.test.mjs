import test from "node:test";
import assert from "node:assert/strict";
import { runChatTurn, DEFAULT_BUDGET } from "../runtime/chat-turn-orchestrator.mjs";

function fixture(overrides = {}) {
  const calls = [];
  const deps = {
    authorize: async args => { calls.push(["authorize", args]); return { allowed: true, residentId: "mia", allowedPrivacyScopes: ["private", "family"] }; },
    loadIdentity: async args => { calls.push(["identity", args]); return { complete: true, record: { resident_id: "mia", version: "id-v1", snapshot: { persona: "approved" } } }; },
    loadContinuity: async args => { calls.push(["continuity", args]); return { complete: true, record: { resident_id: "mia", version: "c-v1", lastVerifiedAt: "2026-12-17T00:00:00Z", snapshot: { state: "steady" } } }; },
    retrieveMemories: async args => {
      calls.push(["memories", args]);
      return {
        complete: true,
        items: [{ id: "m1", resident_id: "mia", privacy_scope: "private", evidence_refs: ["ev1"] }],
        verifiedFacts: [{ claim: "synthetic fact", evidenceRef: "ev1" }],
        interpretations: [{ claim: "synthetic interpretation", evidenceRef: "ev1", confidence: 0.6 }],
        emotionalContext: { relevance: "synthetic-only" },
        unknowns: [],
      };
    },
    retrieveRelationships: async args => {
      calls.push(["relationships", args]);
      return { complete: true, items: [{ id: "r1", resident_id: "mia", privacy_scope: "family", evidence_refs: ["ev2"] }], unknowns: [] };
    },
    expandSources: async args => { calls.push(["expand", args]); return { complete: true, items: args.references.map(ref => ({ ref, resident_id: "mia", privacy_scope: "private", synthetic: true })) }; },
    generateWithAgnes: async args => { calls.push(["agnes_stub", args]); return { response: "synthetic response" }; },
    ...overrides,
  };
  return { deps, calls };
}

const input = { residentId: "mia", sessionId: "s1", requestId: "req1", message: "synthetic question" };

test("one turn stays within bounded read limits and returns separated context", async () => {
  const { deps, calls } = fixture();
  const result = await runChatTurn(input, deps);
  assert.equal(result.status, "ok");
  assert.equal(result.response, "synthetic response");
  assert.equal(result.metrics.identityReads, 1);
  assert.equal(result.metrics.continuityReads, 1);
  assert.equal(result.metrics.retrievalRounds, 1);
  assert.equal(result.metrics.memoryReferences, 1);
  assert.equal(result.metrics.relationshipReferences, 1);
  assert.equal(result.metrics.sourceExpansions, 2);
  assert.equal(result.context.verified_facts[0].claim, "synthetic fact");
  assert.equal(result.context.interpretations[0].claim, "synthetic interpretation");
  assert.equal(calls.some(([name]) => name === "memories" && calls.find(([n]) => n === name)?.[1]?.fullHistory === true), false);
});

test("no message means no dependency calls", async () => {
  const { deps, calls } = fixture();
  await assert.rejects(() => runChatTurn({ ...input, message: " " }, deps), /non-empty/);
  assert.equal(calls.length, 0);
});

test("authorization mismatch fails closed before reads or generation", async () => {
  const { deps, calls } = fixture({
    authorize: async () => ({ allowed: true, residentId: "someone-else", allowedPrivacyScopes: ["private"] }),
  });
  const result = await runChatTurn(input, deps);
  assert.equal(result.status, "denied");
  assert.equal(result.metrics.permissionDenied, true);
  assert.equal(calls.length, 0);
});

test("cross-resident and out-of-scope references are discarded", async () => {
  const { deps } = fixture({
    retrieveMemories: async () => ({
      complete: true,
      items: [
        { id: "allowed", resident_id: "mia", privacy_scope: "private", evidence_refs: [] },
        { id: "wrong-resident", resident_id: "ken", privacy_scope: "private", evidence_refs: [] },
        { id: "wrong-scope", resident_id: "mia", privacy_scope: "world_public", evidence_refs: [] },
      ],
    }),
  });
  const result = await runChatTurn(input, deps);
  assert.deepEqual(result.context.memory_references.map(item => item.id), ["allowed"]);
});

test("missing snapshots are represented as incomplete, not empty memory", async () => {
  const { deps } = fixture({
    loadIdentity: async () => ({ complete: false, record: null }),
    loadContinuity: async () => ({ complete: false, record: null }),
    retrieveMemories: async () => ({ complete: false, items: [], unknowns: [{ code: "source_reduced" }] }),
  });
  const result = await runChatTurn(input, deps);
  assert.equal(result.metrics.contextIncomplete, true);
  assert.ok(result.context.unknowns.some(item => item.code === "identity_unavailable"));
  assert.ok(result.context.unknowns.some(item => item.code === "continuity_unavailable"));
  assert.equal(result.context.memory_references.length, 0);
});

test("reference expansion is deduplicated and hard-capped", async () => {
  const { deps, calls } = fixture({
    retrieveMemories: async () => ({
      complete: true,
      items: [{ id: "m", resident_id: "mia", privacy_scope: "private", evidence_refs: ["a", "b", "c", "d"] }],
    }),
    retrieveRelationships: async () => ({
      complete: true,
      items: [{ id: "r", resident_id: "mia", privacy_scope: "family", evidence_refs: ["a", "e"] }],
    }),
  });
  const result = await runChatTurn(input, deps, { budget: { sourceExpansions: 2 } });
  const expandCall = calls.find(([name]) => name === "expand")[1];
  assert.deepEqual(expandCall.references, ["a", "b"]);
  assert.equal(result.metrics.sourceExpansions, 2);
});

test("append is optional, append-only, and idempotency-key gated", async () => {
  let appended = null;
  const { deps } = fixture({
    appendEvent: async args => { appended = args; return { duplicate: true }; },
  });
  const result = await runChatTurn({
    ...input, meaningfulEvent: { type: "continuity_candidate" }, idempotencyKey: "opaque-key-1",
  }, deps);
  assert.equal(result.persistence, "already_recorded");
  assert.equal(appended.writeMode, "append_only");
  assert.equal(appended.idempotencyKey, "opaque-key-1");
});

test("append failure does not fail an otherwise successful response", async () => {
  const { deps } = fixture({ appendEvent: async () => { throw new Error("synthetic failure"); } });
  const result = await runChatTurn({
    ...input, meaningfulEvent: { type: "candidate" }, idempotencyKey: "opaque-key-2",
  }, deps);
  assert.equal(result.status, "ok");
  assert.equal(result.persistence, "failed");
  assert.equal(result.response, "synthetic response");
});

test("telemetry metrics do not include message text or source contents", async () => {
  const secretLikeText = "private-message-fixture-should-not-appear";
  const { deps } = fixture();
  const result = await runChatTurn({ ...input, message: secretLikeText }, deps);
  assert.equal(JSON.stringify(result.metrics).includes(secretLikeText), false);
  assert.equal(JSON.stringify(result.metrics).includes("synthetic fact"), false);
});

test("budget defaults remain explicit and no recurring primitives are registered", () => {
  assert.deepEqual(DEFAULT_BUDGET, {
    identityReads: 1,
    continuityReads: 1,
    memoryReferences: 8,
    relationshipReferences: 4,
    sourceExpansions: 3,
    retrievalRounds: 1,
  });
});
