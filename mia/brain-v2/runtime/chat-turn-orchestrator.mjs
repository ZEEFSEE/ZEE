/**
 * MIA Brain V2 isolated chat-turn orchestrator.
 *
 * Pure request-scoped coordinator. It has no network, database, timer, queue,
 * polling, or background-worker implementation. Production adapters are not
 * provided here; tests inject synthetic dependencies only.
 */

export const DEFAULT_BUDGET = Object.freeze({
  identityReads: 1,
  continuityReads: 1,
  memoryReferences: 8,
  relationshipReferences: 4,
  sourceExpansions: 3,
  retrievalRounds: 1,
});

const ALLOWED_SCOPES = new Set(["private", "session", "family", "world_public", "system_internal"]);

function assertFunction(value, name) {
  if (typeof value !== "function") throw new TypeError(`Missing dependency: ${name}`);
}

function boundedItems(value, limit) {
  return Array.isArray(value) ? value.slice(0, limit) : [];
}

function isPermitted(item, residentId, scopes) {
  return item &&
    item.resident_id === residentId &&
    ALLOWED_SCOPES.has(item.privacy_scope) &&
    scopes.has(item.privacy_scope);
}

function safeUnknown(code, detail) {
  return { code, detail };
}

/**
 * Execute exactly one user-initiated turn. All dependencies are injected;
 * the module itself never connects to AGNES, Supabase, or any external system.
 */
export async function runChatTurn(input, deps, options = {}) {
  if (!input || typeof input.message !== "string" || input.message.trim() === "") {
    throw new TypeError("A non-empty user-initiated message is required");
  }

  for (const name of [
    "authorize",
    "loadIdentity",
    "loadContinuity",
    "retrieveMemories",
    "retrieveRelationships",
    "expandSources",
    "generateWithAgnes",
  ]) assertFunction(deps?.[name], name);

  const budget = Object.freeze({ ...DEFAULT_BUDGET, ...(options.budget ?? {}) });
  const metrics = {
    authorizationChecks: 0,
    identityReads: 0,
    continuityReads: 0,
    retrievalRounds: 0,
    memoryReferences: 0,
    relationshipReferences: 0,
    sourceExpansions: 0,
    appendAttempted: false,
    appendSucceeded: false,
    contextIncomplete: false,
    permissionDenied: false,
  };

  metrics.authorizationChecks += 1;
  const authorization = await deps.authorize({
    sessionId: input.sessionId ?? null,
    residentId: input.residentId,
  });

  if (!authorization?.allowed || authorization.residentId !== input.residentId) {
    metrics.permissionDenied = true;
    return {
      status: "denied",
      response: null,
      context: null,
      metrics,
    };
  }

  const scopes = new Set(
    Array.isArray(authorization.allowedPrivacyScopes)
      ? authorization.allowedPrivacyScopes.filter(scope => ALLOWED_SCOPES.has(scope))
      : [],
  );

  // One bounded read per approved snapshot; no synchronization loop.
  metrics.identityReads += 1;
  metrics.continuityReads += 1;
  const [identityResult, continuityResult] = await Promise.all([
    deps.loadIdentity({ residentId: input.residentId, limit: 1 }),
    deps.loadContinuity({ residentId: input.residentId, limit: 1 }),
  ]);

  const identityCandidate = identityResult?.record ?? null;
  const continuityCandidate = continuityResult?.record ?? null;
  const identity = identityCandidate?.resident_id === input.residentId ? identityCandidate : null;
  const continuity = continuityCandidate?.resident_id === input.residentId ? continuityCandidate : null;
  if (!identity || !continuity || identityResult?.complete === false || continuityResult?.complete === false) {
    metrics.contextIncomplete = true;
  }

  // One normal retrieval round only. The current message is passed to the
  // injected planner; this module never persists it or emits it to telemetry.
  metrics.retrievalRounds += 1;
  const [memoryResult, relationshipResult] = await Promise.all([
    deps.retrieveMemories({
      residentId: input.residentId,
      sessionId: input.sessionId ?? null,
      message: input.message,
      limit: budget.memoryReferences,
      allowedPrivacyScopes: [...scopes],
      fullHistory: false,
    }),
    deps.retrieveRelationships({
      residentId: input.residentId,
      sessionId: input.sessionId ?? null,
      message: input.message,
      limit: budget.relationshipReferences,
      allowedPrivacyScopes: [...scopes],
      fullHistory: false,
    }),
  ]);

  if (memoryResult?.complete === false || relationshipResult?.complete === false) {
    metrics.contextIncomplete = true;
  }

  const memories = boundedItems(memoryResult?.items, budget.memoryReferences)
    .filter(item => isPermitted(item, input.residentId, scopes));
  const relationships = boundedItems(relationshipResult?.items, budget.relationshipReferences)
    .filter(item => isPermitted(item, input.residentId, scopes));

  metrics.memoryReferences = memories.length;
  metrics.relationshipReferences = relationships.length;

  const candidateRefs = [
    ...memories.flatMap(item => Array.isArray(item.evidence_refs) ? item.evidence_refs : []),
    ...relationships.flatMap(item => Array.isArray(item.evidence_refs) ? item.evidence_refs : []),
  ];
  const selectedRefs = [...new Set(candidateRefs)].slice(0, budget.sourceExpansions);

  let sourceDetails = [];
  if (selectedRefs.length > 0) {
    const expansion = await deps.expandSources({
      residentId: input.residentId,
      references: selectedRefs,
      limit: budget.sourceExpansions,
      allowedPrivacyScopes: [...scopes],
    });
    sourceDetails = boundedItems(expansion?.items, budget.sourceExpansions)
      .filter(item =>
        item &&
        item.resident_id === input.residentId &&
        ALLOWED_SCOPES.has(item.privacy_scope) &&
        scopes.has(item.privacy_scope) &&
        selectedRefs.includes(item.ref)
      );
    if (expansion?.complete === false) metrics.contextIncomplete = true;
    metrics.sourceExpansions = sourceDetails.length;
  }

  const allowedEvidenceRefs = new Set([
    ...memories.flatMap(item => Array.isArray(item.evidence_refs) ? item.evidence_refs : []),
    ...relationships.flatMap(item => Array.isArray(item.evidence_refs) ? item.evidence_refs : []),
  ]);
  const verifiedFacts = boundedItems(memoryResult?.verifiedFacts, 8)
    .filter(item => item && allowedEvidenceRefs.has(item.evidenceRef));
  const interpretations = boundedItems(memoryResult?.interpretations, 8)
    .filter(item => item && allowedEvidenceRefs.has(item.evidenceRef));

  const context = {
    request: {
      sessionId: input.sessionId ?? null,
      requestId: input.requestId ?? null,
      occurredAt: input.occurredAt ?? null,
    },
    identity: identity ? {
      version: identity.version ?? null,
      snapshot: identity.snapshot ?? null,
    } : null,
    continuity: continuity ? {
      version: continuity.version ?? null,
      lastVerifiedAt: continuity.lastVerifiedAt ?? null,
      snapshot: continuity.snapshot ?? null,
    } : null,
    verified_facts: verifiedFacts,
    interpretations,
    emotional_context: memoryResult?.emotionalContext ?? null,
    relationships,
    memory_references: memories,
    source_details: sourceDetails,
    goals_and_intent: memoryResult?.goalsAndIntent ?? null,
    unknowns: [
      ...(Array.isArray(memoryResult?.unknowns) ? memoryResult.unknowns : []),
      ...(Array.isArray(relationshipResult?.unknowns) ? relationshipResult.unknowns : []),
      ...(!identity ? [safeUnknown("identity_unavailable", "No approved identity snapshot was returned")] : []),
      ...(!continuity ? [safeUnknown("continuity_unavailable", "No verified continuity snapshot was returned")] : []),
    ],
    permissions: {
      residentId: input.residentId,
      allowedPrivacyScopes: [...scopes],
      operations: ["read_bounded_context", "generate_response"],
    },
    budget: {
      ...metrics,
      limits: budget,
      exhausted: metrics.memoryReferences >= budget.memoryReferences ||
        metrics.relationshipReferences >= budget.relationshipReferences ||
        metrics.sourceExpansions >= budget.sourceExpansions,
    },
  };

  // AGNES-only boundary: caller must inject the existing approved AGNES path.
  // No alternate provider is accepted or selected by this module.
  const generated = await deps.generateWithAgnes({
    message: input.message,
    context,
    sessionId: input.sessionId ?? null,
  });

  let persistence = "not_requested";
  if (input.meaningfulEvent && typeof deps.appendEvent === "function") {
    if (typeof input.idempotencyKey !== "string" || input.idempotencyKey.trim() === "") {
      persistence = "rejected_missing_idempotency_key";
    } else {
      metrics.appendAttempted = true;
      try {
        const result = await deps.appendEvent({
          residentId: input.residentId,
          sessionId: input.sessionId ?? null,
          event: input.meaningfulEvent,
          idempotencyKey: input.idempotencyKey,
          writeMode: "append_only",
        });
        metrics.appendSucceeded = result?.inserted === true || result?.duplicate === true;
        persistence = result?.duplicate ? "already_recorded" : metrics.appendSucceeded ? "recorded" : "not_confirmed";
      } catch {
        persistence = "failed";
      }
    }
  }

  return {
    status: "ok",
    response: generated?.response ?? null,
    context,
    persistence,
    metrics,
  };
}
