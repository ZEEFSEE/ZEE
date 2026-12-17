/**
 * Dependency-free runtime for the isolated MIA nine-brain experiment.
 * No network, storage, timers, provider SDKs, Supabase or implicit persistence.
 */
export const BRAIN_REGIONS = Object.freeze([
  "perception", "world_model", "layered_memory", "affective_memory",
  "emotion_regulation", "autonomous_thought", "logic_causality",
  "metacognition", "evolution"
]);

const SOURCES = new Set(["chat", "user_supplied", "approved_context", "synthetic_test"]);
const SCOPES = new Set(["private", "family", "world_public"]);

function cloneJson(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}
function deepFreeze(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}
function snapshotInput(input) {
  return deepFreeze({
    ...input,
    memory_refs: [...input.memory_refs],
    context: cloneJson(input.context ?? {})
  });
}
function assertInput(input) {
  if (!input || typeof input !== "object") throw new Error("input is required");
  if (typeof input.cycle_id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.cycle_id)) throw new Error("cycle_id must be a valid UUID");
  for (const key of ["resident_id", "session_id"]) {
    if (typeof input[key] !== "string" || !input[key].trim()) throw new Error(`${key} is required`);
  }
  if (!SOURCES.has(input.source)) throw new Error("unsupported event source");
  if (!SCOPES.has(input.privacy_scope)) throw new Error("unsupported privacy scope");
  if (typeof input.message !== "string" || !input.message.trim()) throw new Error("message is required");
  if (typeof input.timestamp !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:[.]\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(input.timestamp) || !Number.isFinite(Date.parse(input.timestamp))) {
    throw new Error("timestamp must be a valid ISO date-time");
  }
  if (!Array.isArray(input.memory_refs) ||
      input.memory_refs.some((id) => typeof id !== "string" || !id.trim())) {
    throw new Error("memory_refs must contain only non-empty string IDs");
  }
  if (new Set(input.memory_refs).size !== input.memory_refs.length) {
    throw new Error("memory_refs must not contain duplicate IDs");
  }
}
function assertPayload(value) {
  if (value === null) return;
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("invalid brain event payload");
  if (typeof value.event_type !== "string" || !value.event_type.trim()) throw new Error("event_type is required");
  if (!value.content || typeof value.content !== "object" || Array.isArray(value.content)) {
    throw new Error("event content must be an object");
  }
  if (!Array.isArray(value.evidence) || !Array.isArray(value.uncertainty) ||
      !Array.isArray(value.related_memory_ids)) throw new Error("evidence, uncertainty and related_memory_ids must be arrays");
  if (value.evidence.some((item) => !item || typeof item.kind !== "string" ||
      typeof item.reference !== "string")) throw new Error("each evidence item requires kind and reference strings");
  if (value.uncertainty.some((item) => typeof item !== "string") ||
      value.related_memory_ids.some((item) => typeof item !== "string")) {
    throw new Error("uncertainty and related_memory_ids must contain strings");
  }
  if (typeof value.confidence !== "number" || !Number.isFinite(value.confidence) ||
      value.confidence < 0 || value.confidence > 1) throw new Error("confidence must be between 0 and 1");
}
export async function runNineBrainCycle(rawInput, processors = {}) {
  assertInput(rawInput);
  if (!processors || typeof processors !== "object" || Array.isArray(processors)) throw new Error("processors must be an object");
  const input = snapshotInput(rawInput);
  const events = [];
  const skipped_regions = [];
  const allowedMemoryIds = new Set(input.memory_refs);

  for (const region of BRAIN_REGIONS) {
    const processor = processors[region];
    if (!processor) {
      skipped_regions.push(region);
      continue;
    }
    if (typeof processor.process !== "function") throw new Error(`invalid processor for ${region}`);
    const payload = await processor.process({ input, prior_events: deepFreeze([...events]) });
    assertPayload(payload);
    if (payload === null) continue;
    if (payload.related_memory_ids.some((id) => !allowedMemoryIds.has(id))) {
      throw new Error("brain processor referenced a memory outside this resident's approved memory_refs");
    }
    const event = {
      event_type: payload.event_type,
      content: cloneJson(payload.content),
      evidence: cloneJson(payload.evidence),
      confidence: payload.confidence,
      uncertainty: [...payload.uncertainty],
      related_memory_ids: [...payload.related_memory_ids],
      ...(payload.causal_links === undefined ? {} : { causal_links: [...payload.causal_links] }),
      ...(payload.emotional_context === undefined ? {} : { emotional_context: cloneJson(payload.emotional_context) }),
      event_id: `${input.cycle_id}:${region}`,
      resident_id: input.resident_id,
      session_id: input.session_id,
      brain_region: region,
      source: input.source,
      timestamp: input.timestamp,
      privacy_scope: input.privacy_scope,
      write_mode: "append_only"
    };
    events.push(deepFreeze(event));
  }
  return deepFreeze({ events, skipped_regions });
}
