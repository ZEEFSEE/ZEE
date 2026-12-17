/**
 * MIA Nine-Brain isolated orchestrator.
 *
 * Pure in-memory orchestration only: no network, storage, timers, provider SDKs,
 * Supabase, or implicit persistence. A host must explicitly provide processors.
 */

export const BRAIN_REGIONS = [
  "perception",
  "world_model",
  "layered_memory",
  "affective_memory",
  "emotion_regulation",
  "autonomous_thought",
  "logic_causality",
  "metacognition",
  "evolution",
] as const;

export type BrainRegion = (typeof BRAIN_REGIONS)[number];
export type PrivacyScope = "private" | "family" | "world_public";
export type EventSource = "chat" | "user_supplied" | "approved_context" | "synthetic_test";

export interface EvidenceRef {
  kind: string;
  reference: string;
  excerpt?: string;
}

export interface CognitiveEvent {
  event_id: string;
  resident_id: string;
  session_id: string;
  brain_region: BrainRegion;
  event_type: string;
  source: EventSource;
  timestamp: string;
  content: Record<string, unknown>;
  evidence: EvidenceRef[];
  confidence: number;
  uncertainty: string[];
  related_memory_ids: string[];
  causal_links?: string[];
  emotional_context?: Record<string, unknown>;
  privacy_scope: PrivacyScope;
  write_mode: "append_only";
}

export interface CognitiveInput {
  /** Unique host-generated UUID for this cognitive cycle. */
  cycle_id: string;
  resident_id: string;
  session_id: string;
  source: EventSource;
  timestamp: string;
  message: string;
  privacy_scope: PrivacyScope;
  /** Immutable references only; the engine never mutates or persists them. */
  memory_refs: readonly string[];
  context?: Readonly<Record<string, unknown>>;
}

export interface BrainContext {
  input: Readonly<CognitiveInput>;
  prior_events: readonly CognitiveEvent[];
}

export interface BrainProcessor {
  process(context: BrainContext): Promise<Omit<CognitiveEvent,
    "event_id" | "resident_id" | "session_id" | "brain_region" |
    "source" | "timestamp" | "privacy_scope" | "write_mode"> | null>;
}

export type BrainProcessors = Partial<Record<BrainRegion, BrainProcessor>>;

export interface CycleResult {
  events: CognitiveEvent[];
  skipped_regions: BrainRegion[];
}

function assertInput(input: CognitiveInput): void {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(input.cycle_id)) {
    throw new Error("cycle_id must be a valid UUID");
  }
  if (!input.resident_id.trim() || !input.session_id.trim()) {
    throw new Error("resident_id and session_id are required");
  }
  if (!["chat", "user_supplied", "approved_context", "synthetic_test"].includes(input.source)) {
    throw new Error("unsupported event source");
  }
  if (!["private", "family", "world_public"].includes(input.privacy_scope)) {
    throw new Error("unsupported privacy scope");
  }
  if (!input.message.trim()) throw new Error("message is required");
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:[.]\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(input.timestamp) || !Number.isFinite(Date.parse(input.timestamp))) {
    throw new Error("timestamp must be a valid ISO date-time");
  }
  if (!Array.isArray(input.memory_refs) || input.memory_refs.some((id) => typeof id !== "string" || !id.trim())) {
    throw new Error("memory_refs must contain only non-empty string IDs");
  }
  if (new Set(input.memory_refs).size !== input.memory_refs.length) {
    throw new Error("memory_refs must not contain duplicate IDs");
  }
}

function assertProcessorOutput(
  value: Awaited<ReturnType<BrainProcessor["process"]>>,
): void {
  if (value === null) return;
  if (!value || typeof value !== "object" || Array.isArray(value.content)) {
    throw new Error("brain processor returned an invalid event payload");
  }
  if (!value.event_type || typeof value.event_type !== "string") {
    throw new Error("event_type is required");
  }
  if (!value.content || typeof value.content !== "object" || Array.isArray(value.content)) {
    throw new Error("event content must be an object");
  }
  if (!Array.isArray(value.evidence) || !Array.isArray(value.uncertainty) ||
      !Array.isArray(value.related_memory_ids)) {
    throw new Error("evidence, uncertainty and related_memory_ids must be arrays");
  }
  if (value.uncertainty.some((item) => typeof item !== "string") ||
      value.related_memory_ids.some((item) => typeof item !== "string")) {
    throw new Error("uncertainty and related_memory_ids must contain strings");
  }
  if (value.evidence.some((item) => !item || typeof item.kind !== "string" || typeof item.reference !== "string")) {
    throw new Error("each evidence item requires kind and reference strings");
  }
  if (!Number.isFinite(value.confidence) || value.confidence < 0 || value.confidence > 1) {
    throw new Error("confidence must be between 0 and 1");
  }
}

function cloneJson<T>(value: T): T {
  return value === undefined ? value : JSON.parse(JSON.stringify(value)) as T;
}

function deepFreeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value as Record<string, unknown>)) deepFreeze(child);
  }
  return value;
}

function snapshotInput(input: CognitiveInput): Readonly<CognitiveInput> {
  return deepFreeze({
    ...input,
    memory_refs: [...input.memory_refs],
    context: cloneJson(input.context ?? {}),
  });
}

function createEventId(cycleId: string, region: BrainRegion): string {
  // cycle_id must be a host-generated UUID, unique across all cognitive cycles.
  return `${cycleId}:${region}`;
}

export async function runNineBrainCycle(
  input: CognitiveInput,
  processors: BrainProcessors,
): Promise<CycleResult> {
  assertInput(input);
  if (!processors || typeof processors !== "object" || Array.isArray(processors)) throw new Error("processors must be an object");
  const safeInput = snapshotInput(input);
  const events: CognitiveEvent[] = [];
  const allowedMemoryIds = new Set(safeInput.memory_refs);
  const skipped_regions: BrainRegion[] = [];

  for (const region of BRAIN_REGIONS) {
    const processor = processors[region];
    if (!processor) {
      skipped_regions.push(region);
      continue;
    }
    if (typeof processor.process !== "function") {
      throw new Error(`invalid processor for ${region}`);
    }

    const payload = await processor.process({
      input: safeInput,
      prior_events: deepFreeze([...events]),
    });
    assertProcessorOutput(payload);
    if (payload === null) continue;
    if (payload.related_memory_ids.some((id) => !allowedMemoryIds.has(id))) {
      throw new Error("brain processor referenced a memory outside this resident's approved memory_refs");
    }

    // Enforce identity, provenance, privacy and append-only semantics at the boundary.
    events.push(deepFreeze({
      event_type: payload.event_type,
      content: cloneJson(payload.content),
      evidence: cloneJson(payload.evidence),
      confidence: payload.confidence,
      uncertainty: [...payload.uncertainty],
      related_memory_ids: [...payload.related_memory_ids],
      ...(payload.causal_links === undefined ? {} : { causal_links: [...payload.causal_links] }),
      ...(payload.emotional_context === undefined ? {} : { emotional_context: cloneJson(payload.emotional_context) }),
      event_id: createEventId(safeInput.cycle_id, region),
      resident_id: safeInput.resident_id,
      session_id: safeInput.session_id,
      brain_region: region,
      source: safeInput.source,
      timestamp: safeInput.timestamp,
      privacy_scope: safeInput.privacy_scope,
      write_mode: "append_only",
    }));
  }

  return deepFreeze({ events, skipped_regions });
}
