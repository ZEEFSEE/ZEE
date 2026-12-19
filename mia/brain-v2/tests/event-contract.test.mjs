import test from "node:test";
import assert from "node:assert/strict";
import {
  validateCognitiveEvent, PROTOCEPTIONS, BRAIN_DIMENSIONS,
} from "../runtime/event-contract.mjs";

function event(overrides = {}) {
  return {
    schema_version: "zhi.mia.cognitive-event.v2",
    event_id: "evt-synthetic-1",
    resident_id: "mia-synthetic",
    resident_kind: "AI_AGENT",
    consent_or_policy_basis: "SYNTHETIC_TEST_FIXTURE",
    retention_class: "private_operational",
    recipient_subjects: [],
    audit_id: null,
    session_id: "session-synthetic",
    brain_region: "perception",
    modality: "compute",
    event_type: "compute_state_observed",
    observed_state: { state: "light", metric: "synthetic_cpu_load", simulation_id: "fixture-run-001" },
    source: "synthetic_fixture",
    occurred_at: "2026-12-17T10:00:00.000Z",
    evidence_class: "SIMULATED",
    confidence: 1,
    uncertainty: null,
    evidence_refs: ["fixture:compute-001"],
    privacy_scope: "private",
    memory_status: "candidate",
    write_mode: "append_only",
    idempotency_key: "synthetic-idempotency-001",
    ...overrides,
  };
}

test("all eight cognitive dimensions and seven protoception vocabularies are explicit", () => {
  assert.equal(BRAIN_DIMENSIONS.length, 8);
  assert.equal(Object.keys(PROTOCEPTIONS).length, 7);
  for (const states of Object.values(PROTOCEPTIONS)) assert.ok(states.length >= 3);
});

test("valid synthetic protoception event passes without side effects", () => {
  const result = validateCognitiveEvent(event());
  assert.equal(result.valid, true, JSON.stringify(result.errors));
});

test("OBSERVED requires provenance and cannot be sourced from a synthetic fixture", () => {
  const noRefs = validateCognitiveEvent(event({
    evidence_class: "OBSERVED",
    source: "verified_runtime_metric",
    evidence_refs: [],
  }));
  assert.ok(noRefs.errors.some(error => error.code === "MISSING_PROVENANCE"));

  const mislabeled = validateCognitiveEvent(event({
    evidence_class: "OBSERVED",
    source: "synthetic_fixture",
  }));
  assert.ok(mislabeled.errors.some(error => error.code === "SIMULATION_MISLABELLED"));
});

test("UNKNOWN must retain an explicit uncertainty statement", () => {
  const result = validateCognitiveEvent(event({
    evidence_class: "UNKNOWN",
    uncertainty: null,
    evidence_refs: [],
  }));
  assert.ok(result.errors.some(error => error.code === "UNKNOWN_WITHOUT_UNCERTAINTY"));
});

test("SIMULATED cannot be emitted without a simulation identifier", () => {
  const result = validateCognitiveEvent(event({
    observed_state: { state: "light" },
  }));
  assert.ok(result.errors.some(error => error.code === "UNMARKED_SIMULATION"));
});

test("invalid protoception states, confidence and privacy scopes fail closed", () => {
  const result = validateCognitiveEvent(event({
    observed_state: { state: "happy" },
    confidence: 1.5,
    privacy_scope: "everyone",
  }));
  const codes = result.errors.map(error => error.code);
  assert.ok(codes.includes("INVALID_PROTOCEPTION_STATE"));
  assert.ok(codes.includes("INVALID_CONFIDENCE"));
  assert.ok(codes.includes("INVALID_PRIVACY_SCOPE"));
});

test("USER_STATED and DERIVED require evidence references", () => {
  for (const evidence_class of ["USER_STATED", "DERIVED"]) {
    const result = validateCognitiveEvent(event({
      evidence_class,
      source: "approved_source",
      evidence_refs: [],
    }));
    assert.ok(result.errors.some(error => error.code === "MISSING_PROVENANCE"));
  }
});

test("private-memory status cannot be attached to a shared scope", () => {
  const result = validateCognitiveEvent(event({
    memory_status: "persisted_private",
    privacy_scope: "family",
  }));
  assert.ok(result.errors.some(error => error.code === "MEMORY_SCOPE_MISMATCH"));
});

test("events reject mutable write modes and duplicate evidence references", () => {
  const result = validateCognitiveEvent(event({
    write_mode: "upsert",
    evidence_refs: ["same", "same"],
  }));
  assert.ok(result.errors.some(error => error.code === "NON_APPEND_WRITE"));
  assert.ok(result.errors.some(error => error.code === "INVALID_EVIDENCE_REFS"));
});


test("V2 governance metadata is mandatory and validated", () => {
  const missingBasis = validateCognitiveEvent(event({ consent_or_policy_basis: "" }));
  assert.ok(missingBasis.errors.some(error => error.code === "MISSING_POLICY_BASIS"));

  const invalidResident = validateCognitiveEvent(event({ resident_kind: "BOT" }));
  assert.ok(invalidResident.errors.some(error => error.code === "INVALID_RESIDENT_KIND"));

  const invalidRetention = validateCognitiveEvent(event({ retention_class: "forever" }));
  assert.ok(invalidRetention.errors.some(error => error.code === "INVALID_RETENTION_CLASS"));

  const duplicateRecipients = validateCognitiveEvent(event({ recipient_subjects: ["resident-a", "resident-a"] }));
  assert.ok(duplicateRecipients.errors.some(error => error.code === "INVALID_RECIPIENTS"));
});

test("event contract rejects legacy or missing schema versions for new writes", () => {
  const result = validateCognitiveEvent(event({ schema_version: "legacy.v1" }));
  assert.ok(result.errors.some(error => error.code === "INVALID_SCHEMA_VERSION"));
});
