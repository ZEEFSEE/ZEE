/**
 * Request-scoped continuity context adapter.
 * Pure function only: no I/O, storage, clocks, network, or model calls.
 */

const DEFAULTS = Object.freeze({
  maxItems: 6,
  maxCharsPerItem: 900,
  maxTotalChars: 3600,
  minConfidence: 0.65,
  maxAgeDays: 730,
});

const ALLOWED_SCOPES = new Set(["private", "session", "family", "world_public", "system_internal"]);

function nonEmpty(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function clip(value, max) {
  return String(value).slice(0, max);
}

function ageDays(timestamp, now) {
  const parsed = Date.parse(timestamp);
  if (!Number.isFinite(parsed)) return Infinity;
  return Math.max(0, (Date.parse(now) - parsed) / 86400000);
}

/**
 * Build a compact, auditable packet from explicitly approved inputs.
 * Legacy sources are excluded unless separately allowlisted by source ID.
 */
export function buildContinuityContext(input, options = {}) {
  if (!input || !nonEmpty(input.residentId)) {
    throw new TypeError("residentId is required");
  }

  const limits = { ...DEFAULTS, ...options };
  const now = options.now ?? new Date().toISOString();
  const allowedScopes = new Set(
    (Array.isArray(input.allowedPrivacyScopes) ? input.allowedPrivacyScopes : ["private"])
      .filter(scope => ALLOWED_SCOPES.has(scope)),
  );
  const approvedSourceIds = new Set(
    Array.isArray(input.approvedSourceIds) ? input.approvedSourceIds.filter(nonEmpty) : [],
  );

  const included = [];
  const excluded = [];
  let totalChars = 0;

  const candidate = input.identitySnapshot;
  let identity = null;
  let identityStatus = "unavailable";

  if (!candidate) {
    identityStatus = "missing";
  } else if (candidate.resident_id !== input.residentId) {
    identityStatus = "owner_mismatch";
  } else if (candidate.status !== "approved") {
    identityStatus = "not_approved";
  } else if (!nonEmpty(candidate.version) || !candidate.snapshot || typeof candidate.snapshot !== "object") {
    identityStatus = "incomplete";
  } else if (!Array.isArray(candidate.evidence_refs) || candidate.evidence_refs.length === 0) {
    identityStatus = "missing_provenance";
  } else if (candidate.conflict_status === "unresolved") {
    identityStatus = "unresolved_conflict";
  } else if (candidate.source_class === "legacy" &&
      !candidate.evidence_refs.every(ref => approvedSourceIds.has(ref))) {
    identityStatus = "legacy_source_not_allowlisted";
  } else {
    identity = {
      version: candidate.version,
      snapshot: candidate.snapshot,
      evidence_refs: [...new Set(candidate.evidence_refs)],
      verified_at: candidate.verified_at ?? null,
      source_class: candidate.source_class ?? "current",
    };
    identityStatus = "accepted";
  }

  const refs = Array.isArray(input.memoryReferences) ? input.memoryReferences : [];
  for (const item of refs) {
    let reason = null;
    if (!item || !nonEmpty(item.id) || !nonEmpty(item.source_id)) reason = "invalid_reference";
    else if (item.resident_id !== input.residentId) reason = "owner_mismatch";
    else if (!allowedScopes.has(item.privacy_scope)) reason = "privacy_scope_denied";
    else if (item.status !== "approved") reason = "not_approved";
    else if (!approvedSourceIds.has(item.source_id)) reason = "source_not_allowlisted";
    else if (item.conflict_status === "unresolved") reason = "unresolved_conflict";
    else if (!Number.isFinite(item.confidence) || item.confidence < limits.minConfidence) reason = "low_confidence";
    else if (ageDays(item.occurred_at, now) > limits.maxAgeDays) reason = "stale_or_invalid_date";
    else if (!nonEmpty(item.content)) reason = "missing_content";
    else if (included.length >= limits.maxItems) reason = "item_limit";
    if (reason) {
      excluded.push({ id: item?.id ?? null, reason });
      continue;
    }

    const remaining = limits.maxTotalChars - totalChars;
    if (remaining <= 0) {
      excluded.push({ id: item.id, reason: "total_character_limit" });
      continue;
    }
    const content = clip(item.content, Math.min(limits.maxCharsPerItem, remaining));
    if (!content) {
      excluded.push({ id: item.id, reason: "empty_after_limit" });
      continue;
    }
    included.push({
      id: item.id,
      content,
      privacy_scope: item.privacy_scope,
      confidence: item.confidence,
      occurred_at: item.occurred_at,
      source_id: item.source_id,
      evidence_refs: Array.isArray(item.evidence_refs) ? [...new Set(item.evidence_refs)] : [],
    });
    totalChars += content.length;
  }

  return {
    resident_id: input.residentId,
    identity,
    identity_status: identityStatus,
    memory_references: included,
    included_count: included.length,
    excluded,
    completeness: {
      identity_available: identity !== null,
      memory_input_count: refs.length,
      memory_included_count: included.length,
      truncated: included.some(item => item.content.length >= limits.maxCharsPerItem) ||
        totalChars >= limits.maxTotalChars,
      legacy_auto_import: false,
    },
    limits: {
      maxItems: limits.maxItems,
      maxCharsPerItem: limits.maxCharsPerItem,
      maxTotalChars: limits.maxTotalChars,
      minConfidence: limits.minConfidence,
      maxAgeDays: limits.maxAgeDays,
    },
  };
}
