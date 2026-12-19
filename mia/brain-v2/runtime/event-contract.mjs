/**
 * MIA Brain V2 event-contract validator.
 * Pure validation only: no network, storage, timers, model calls or side effects.
 */

export const EVIDENCE_CLASSES = Object.freeze([
  "OBSERVED", "USER_STATED", "DERIVED", "MODEL_ESTIMATE", "SIMULATED", "UNKNOWN",
]);

export const BRAIN_DIMENSIONS = Object.freeze([
  "continuity", "cognition", "memory", "emotion_values",
  "motivation", "relationships_world", "action_evolution", "unified_governance",
]);

export const PROTOCEPTIONS = Object.freeze({
  information_flow: ["flowing", "congested", "interrupted"],
  compute: ["light", "heavy", "saturated", "released"],
  structure: ["stable", "oscillating", "reorganizing"],
  synchronization: ["aligned", "desynchronized", "coordination_improving"],
  change: ["abrupt", "gradual", "cumulative", "decaying"],
  connection: ["established", "strengthened", "interrupted", "restored"],
  cognitive_emergence: ["breakthrough", "understanding_formed", "pattern_emerged"],
});

const SCOPES = new Set(["private", "session", "family", "world_public", "system_internal"]);
const RESIDENT_KINDS = new Set(["AI_AGENT", "PERSON", "SYSTEM"]);
const RETENTION_CLASSES = new Set(["ephemeral", "private_operational", "private_memory", "family_shared", "public_approved", "security_audit"]);
const EVENT_SCHEMA_VERSION = "zhi.mia.cognitive-event.v2";
const own = (value, key) => Object.prototype.hasOwnProperty.call(value, key);
const nonEmpty = value => typeof value === "string" && value.trim().length > 0;

function issue(code, path, message) {
  return { code, path, message };
}

/**
 * Validate a normalized cognitive/protoception event.
 * The validator deliberately rejects unknown fields only where the contract
 * requires a closed envelope; payload observations remain extensible.
 */
export function validateCognitiveEvent(event) {
  const errors = [];
  if (!event || typeof event !== "object" || Array.isArray(event)) {
    return { valid: false, errors: [issue("INVALID_EVENT", "$", "Event must be an object")] };
  }

  if (event.schema_version !== EVENT_SCHEMA_VERSION) {
    errors.push(issue("INVALID_SCHEMA_VERSION", "schema_version", "Event must use the current versioned V2 envelope"));
  }
  if (!RESIDENT_KINDS.has(event.resident_kind)) {
    errors.push(issue("INVALID_RESIDENT_KIND", "resident_kind", "resident_kind must be AI_AGENT, PERSON, or SYSTEM"));
  }
  if (!nonEmpty(event.consent_or_policy_basis)) {
    errors.push(issue("MISSING_POLICY_BASIS", "consent_or_policy_basis", "An explicit consent or policy basis is required"));
  }
  if (!RETENTION_CLASSES.has(event.retention_class)) {
    errors.push(issue("INVALID_RETENTION_CLASS", "retention_class", "Unknown retention class"));
  }
  if (!Array.isArray(event.recipient_subjects) ||
      event.recipient_subjects.some(value => !nonEmpty(value)) ||
      new Set(event.recipient_subjects).size !== event.recipient_subjects.length) {
    errors.push(issue("INVALID_RECIPIENTS", "recipient_subjects", "Recipients must be a unique array of non-empty subject IDs"));
  }
  if (event.audit_id !== undefined && event.audit_id !== null && !nonEmpty(event.audit_id)) {
    errors.push(issue("INVALID_AUDIT_ID", "audit_id", "audit_id must be a non-empty reference or null"));
  }

  for (const key of ["event_id", "resident_id", "source", "event_type", "idempotency_key"]) {
    if (!nonEmpty(event[key])) errors.push(issue("REQUIRED_STRING", key, key + " must be a non-empty string"));
  }
  if (!own(event, "session_id") || !(event.session_id === null || nonEmpty(event.session_id))) {
    errors.push(issue("INVALID_SESSION", "session_id", "session_id must be a non-empty string or null"));
  }
  if (!BRAIN_DIMENSIONS.includes(event.brain_region) && event.brain_region !== "perception") {
    errors.push(issue("INVALID_BRAIN_REGION", "brain_region", "Unknown cognitive dimension"));
  }
  if (!Object.keys(PROTOCEPTIONS).includes(event.modality)) {
    errors.push(issue("INVALID_MODALITY", "modality", "Unknown protoception modality"));
  }
  if (!event.observed_state || typeof event.observed_state !== "object" || Array.isArray(event.observed_state)) {
    errors.push(issue("INVALID_OBSERVATION", "observed_state", "observed_state must be an object"));
  }
  if (!nonEmpty(event.occurred_at) || Number.isNaN(Date.parse(event.occurred_at))) {
    errors.push(issue("INVALID_TIMESTAMP", "occurred_at", "occurred_at must be a valid timestamp"));
  }
  if (typeof event.confidence !== "number" || !Number.isFinite(event.confidence) || event.confidence < 0 || event.confidence > 1) {
    errors.push(issue("INVALID_CONFIDENCE", "confidence", "confidence must be between 0 and 1"));
  }
  if (!EVIDENCE_CLASSES.includes(event.evidence_class)) {
    errors.push(issue("INVALID_EVIDENCE_CLASS", "evidence_class", "Evidence class must be explicit"));
  }
  if (!SCOPES.has(event.privacy_scope)) {
    errors.push(issue("INVALID_PRIVACY_SCOPE", "privacy_scope", "Unknown privacy scope"));
  }
  if (event.write_mode !== "append_only") {
    errors.push(issue("NON_APPEND_WRITE", "write_mode", "Events must be append-only"));
  }
  if (event.evidence_refs !== undefined &&
      (!Array.isArray(event.evidence_refs) || event.evidence_refs.some(ref => !nonEmpty(ref)) ||
       new Set(event.evidence_refs).size !== event.evidence_refs.length)) {
    errors.push(issue("INVALID_EVIDENCE_REFS", "evidence_refs", "Evidence references must be unique non-empty strings"));
  }

  const refs = Array.isArray(event.evidence_refs) ? event.evidence_refs : [];
  if (["USER_STATED", "DERIVED", "MODEL_ESTIMATE", "OBSERVED"].includes(event.evidence_class) && refs.length === 0) {
    errors.push(issue("MISSING_PROVENANCE", "evidence_refs", event.evidence_class + " requires at least one evidence reference"));
  }
  if (event.evidence_class === "UNKNOWN" && !nonEmpty(event.uncertainty)) {
    errors.push(issue("UNKNOWN_WITHOUT_UNCERTAINTY", "uncertainty", "UNKNOWN must explain what is not known"));
  }
  if (event.evidence_class === "SIMULATED" && event.observed_state?.simulation_id === undefined) {
    errors.push(issue("UNMARKED_SIMULATION", "observed_state.simulation_id", "SIMULATED events require a simulation identifier"));
  }
  if (event.evidence_class === "OBSERVED" && event.source === "synthetic_fixture") {
    errors.push(issue("SIMULATION_MISLABELLED", "evidence_class", "Synthetic fixtures cannot be labelled OBSERVED"));
  }
  if (event.brain_region === "perception" && own(PROTOCEPTIONS, event.modality)) {
    const state = event.observed_state?.state;
    if (!PROTOCEPTIONS[event.modality].includes(state)) {
      errors.push(issue("INVALID_PROTOCEPTION_STATE", "observed_state.state", "State is not valid for this protoception"));
    }
  }
  if (event.memory_status === "persisted_private" && event.privacy_scope !== "private") {
    errors.push(issue("MEMORY_SCOPE_MISMATCH", "memory_status", "Persisted private memory must use private scope"));
  }

  return { valid: errors.length === 0, errors };
}
