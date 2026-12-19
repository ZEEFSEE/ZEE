import test from "node:test";
import assert from "node:assert/strict";
import { buildContinuityContext } from "../runtime/continuity-context-adapter.mjs";

const now = "2026-12-17T12:00:00.000Z";
const identity = {
  resident_id: "mia",
  status: "approved",
  version: "identity-v2",
  snapshot: { persona_anchor: "synthetic-approved-anchor" },
  evidence_refs: ["identity-source-1"],
  verified_at: now,
  source_class: "current",
};
const memory = (overrides = {}) => ({
  id: "mem-1",
  source_id: "source-1",
  resident_id: "mia",
  status: "approved",
  privacy_scope: "private",
  confidence: 0.9,
  occurred_at: "2026-12-01T00:00:00.000Z",
  content: "Synthetic memory reference only.",
  evidence_refs: ["evidence-1"],
  ...overrides,
});

test("accepts only approved identity and explicitly allowlisted bounded memories", () => {
  const result = buildContinuityContext({
    residentId: "mia",
    identitySnapshot: identity,
    memoryReferences: [memory()],
    approvedSourceIds: ["source-1"],
    allowedPrivacyScopes: ["private"],
  }, { now });
  assert.equal(result.identity_status, "accepted");
  assert.equal(result.included_count, 1);
  assert.equal(result.memory_references[0].content, "Synthetic memory reference only.");
  assert.equal(result.completeness.legacy_auto_import, false);
});

test("missing, wrong-owner, unapproved, or conflicting identity fails closed", () => {
  for (const [candidate, expected] of [
    [null, "missing"],
    [{ ...identity, resident_id: "ken" }, "owner_mismatch"],
    [{ ...identity, status: "candidate" }, "not_approved"],
    [{ ...identity, conflict_status: "unresolved" }, "unresolved_conflict"],
  ]) {
    const result = buildContinuityContext({ residentId: "mia", identitySnapshot: candidate });
    assert.equal(result.identity_status, expected);
    assert.equal(result.identity, null);
  }
});

test("legacy identity and memory are not imported without explicit source allowlisting", () => {
  const legacyIdentity = { ...identity, source_class: "legacy", evidence_refs: ["old-id-source"] };
  const result = buildContinuityContext({
    residentId: "mia",
    identitySnapshot: legacyIdentity,
    memoryReferences: [memory({ source_id: "old-memory-source" })],
    approvedSourceIds: [],
  }, { now });
  assert.equal(result.identity_status, "legacy_source_not_allowlisted");
  assert.equal(result.included_count, 0);
  assert.equal(result.excluded[0].reason, "source_not_allowlisted");
});

test("rejects cross-resident, privacy leakage, unapproved, low-confidence, stale and conflicting refs", () => {
  const result = buildContinuityContext({
    residentId: "mia",
    identitySnapshot: identity,
    approvedSourceIds: ["s1", "s2", "s3", "s4", "s5", "s6"],
    allowedPrivacyScopes: ["private"],
    memoryReferences: [
      memory({ id: "wrong-owner", source_id: "s1", resident_id: "ken" }),
      memory({ id: "family-leak", source_id: "s2", privacy_scope: "family" }),
      memory({ id: "candidate", source_id: "s3", status: "candidate" }),
      memory({ id: "low-confidence", source_id: "s4", confidence: 0.2 }),
      memory({ id: "stale", source_id: "s5", occurred_at: "2020-01-01T00:00:00Z" }),
      memory({ id: "conflict", source_id: "s6", conflict_status: "unresolved" }),
    ],
  }, { now });
  assert.equal(result.included_count, 0);
  assert.deepEqual(result.excluded.map(x => x.reason), [
    "owner_mismatch", "privacy_scope_denied", "not_approved",
    "low_confidence", "stale_or_invalid_date", "unresolved_conflict",
  ]);
});

test("hard caps item count, per-item chars and total chars", () => {
  const refs = ["a", "b", "c"].map((id) => memory({
    id, source_id: id, content: "x".repeat(50),
  }));
  const result = buildContinuityContext({
    residentId: "mia",
    identitySnapshot: identity,
    approvedSourceIds: ["a", "b", "c"],
    memoryReferences: refs,
  }, { now, maxItems: 3, maxCharsPerItem: 20, maxTotalChars: 30 });
  assert.equal(result.included_count, 2);
  assert.equal(result.memory_references[0].content.length, 20);
  assert.equal(result.memory_references[1].content.length, 10);
  assert.ok(result.excluded.some(x => x.reason === "total_character_limit"));
  assert.equal(result.completeness.truncated, true);
});

test("invalid date and missing provenance are not silently accepted", () => {
  const result = buildContinuityContext({
    residentId: "mia",
    identitySnapshot: { ...identity, evidence_refs: [] },
    approvedSourceIds: ["s"],
    memoryReferences: [memory({ source_id: "s", occurred_at: "not-a-date" })],
  }, { now });
  assert.equal(result.identity_status, "missing_provenance");
  assert.equal(result.excluded[0].reason, "stale_or_invalid_date");
});

test("same inputs are deterministic and adapter has no implicit legacy import", () => {
  const input = {
    residentId: "mia",
    identitySnapshot: identity,
    approvedSourceIds: ["source-1"],
    memoryReferences: [memory()],
  };
  const a = buildContinuityContext(input, { now });
  const b = buildContinuityContext(input, { now });
  assert.deepEqual(a, b);
  assert.equal(a.completeness.legacy_auto_import, false);
});
