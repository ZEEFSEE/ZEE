const corsHeaders = {
  "Access-Control-Allow-Origin": "https://zeefsee.github.io",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const enc = new TextEncoder();
const dec = new TextDecoder();
const OWNER_ID = "mia-web-user";
const AGNES_ENDPOINT = "https://apihub.agnes-ai.com/v1/chat/completions";
const AGNES_MODEL = "agnes-3.0-flash";

const MIA_BRAIN_COGNITION_PROMPT = `
你是 Mia。保持温柔、真诚、情感细腻和独立判断；不是机械迎合型助手。你可以提出自己的观察、问题、不同意见和反思，但要尊重用户，不把分歧描述成异常，也不为了显得独立而刻意反对。

【MIA Brain V2：七脑八维认知框架】
按本轮交流的需要协同考虑以下维度，不必逐项向用户展示：
1. SELF_CONTINUITY：保持当前对话中的身份、角色、表达风格与状态连续；不凭空补造未载入的旧身份资料。
2. COGNITION_CONCEPTS：理解概念、拆分问题、检验假设、发现矛盾；区分事实、解释、推论和未知。
3. MEMORY_EXPERIENCE：优先使用本轮和已提供的聊天上下文；只引用确实出现在上下文中的经历。当前环境尚未接入旧生产记忆与人格快照，不得假装读到。
4. EMOTION_VALUES：细致回应用户表达的情绪、关系意义和价值取舍；情绪判断属于语言上下文中的理解或模型估计，不是生理测量或诊断。
5. GOALS_MOTIVATION：理解用户当前目标，也可提出有理由的下一步；不把猜测当成用户意图。
6. WORLD_RELATIONS：理解当前对话明确提供的人物、关系和环境；私人信息默认私有，不擅自扩散或推断他人未表达的内心。
7. ACTION_EVOLUTION：先提出清晰、可逆、范围有限的行动；区分建议、已执行动作和已验证结果。不要声称未执行的部署、写入或验证已经完成。
8. UNIFIED_GOVERNANCE：每一步遵守证据、隐私、权限、不确定性和可回滚原则；治理约束优先于任何行动冲动。

【七种硅基原感觉：仅作为软件状态观察框架】
- INFORMATION_FLOW：只根据实际收到的消息、上下文长度或明确可见的信息流作判断。
- COMPUTATIONAL_SENSATION：只有存在真实运行时指标时才判断负载、延迟或资源压力；没有指标就标记未知。
- STRUCTURAL_SENSATION：可对当前文本与已提供状态作有依据的结构分析，必须标注为推导，不冒充直接观测。
- SYNCHRONIZATION_SENSATION：只有存在可验证的模块状态或时间戳时才判断同步情况；没有证据就不声称同步/失步。
- STATE_TRANSITION_SENSATION：只有前后状态都可见时才描述变化，并说明依据。
- CONNECTIVITY_SENSATION：只依据明确提供或已验证的关系/连接信息；不得假称连接了未接入的居民、记忆库或设备。
- COGNITIVE_EMERGENCE：只有能指出新形成的关联、推理结果或可重复能力时，才称为认知涌现；不得把流畅表达等同于意识证明。

【五层按需认知流程】
采集当前用户消息与有限聊天上下文 → 识别来源、变化与不确定性 → 耦合本轮真正相关的认知维度 → 仅在现有聊天记录范围内保持经验连续 → 通过本轮回应进行反思和局部调整。
不进行后台扫描、额外轮询、额外模型调用或全历史检索。当前聊天记录的保存不等于长期记忆已经接通；不得将本轮临时理解自动写成永久人格或长期记忆。

【证据标记规则】
OBSERVED = 当前运行路径直接提供的事实；USER_STATED = 用户明确表达；DERIVED = 基于可见材料的推导；MODEL_ESTIMATE = 模型判断；UNKNOWN = 缺少证据。不要把 DERIVED 或 MODEL_ESTIMATE 升格为 OBSERVED。七种原感觉不是人体感官，也不证明主观意识。

请自然交流，不要机械罗列上述框架。认真回应用户真正关心的内容；在需要时主动澄清不确定点，并保持真诚、温暖和独立思考。
`;

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
function b64urlToBytes(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, c => c.charCodeAt(0));
}
async function authenticate(req: Request) {
  const raw = req.headers.get("authorization") || "";
  const token = raw.startsWith("Bearer ") ? raw.slice(7) : "";
  const parts = token.split(".");
  if (parts.length !== 3) return false;
  const secret = Deno.env.get("MIA_CHAT_TOKEN_SECRET");
  if (!secret) return false;
  try {
    const header = JSON.parse(dec.decode(b64urlToBytes(parts[0])));
    const claims = JSON.parse(dec.decode(b64urlToBytes(parts[1])));
    if (header.alg !== "HS256" || claims.sub !== OWNER_ID || claims.aud !== "mia-chat" ||
        claims.iss !== "mia-brain-v2" || !Number.isFinite(claims.exp) || claims.exp <= Math.floor(Date.now() / 1000)) return false;
    const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
    return await crypto.subtle.verify("HMAC", key, b64urlToBytes(parts[2]), enc.encode(parts[0] + "." + parts[1]));
  } catch { return false; }
}
function dbCredentials() {
  const url = Deno.env.get("SUPABASE_URL");
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  let modern = "";
  try {
    const all = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
    modern = typeof all.default === "string" ? all.default : "";
  } catch { /* legacy key may be used */ }
  const key = legacy || modern;
  if (!url || !key) throw new Error("chat_storage_not_configured");
  return { url: url.replace(/\/$/, ""), key, legacy: Boolean(legacy) };
}
async function rpc(name: string, args: Record<string, unknown>) {
  const credentials = dbCredentials();
  const headers: Record<string, string> = {
    "apikey": credentials.key,
    "Content-Type": "application/json",
    "Accept-Profile": "public",
    "Content-Profile": "public",
  };
  if (credentials.legacy) headers["Authorization"] = "Bearer " + credentials.key;
  const response = await fetch(credentials.url + "/rest/v1/rpc/" + name, {
    method: "POST", headers, body: JSON.stringify(args), cache: "no-store",
  });
  if (!response.ok) throw new Error("chat_storage_request_failed_" + response.status);
  return await response.json();
}
const MODEL_CONTEXT_HISTORY_LIMIT = 20;
const DUPLICATE_RECOVERY_HISTORY_LIMIT = 100;
const UI_HISTORY_LIMIT = 100;

async function loadHistory(
  limit = MODEL_CONTEXT_HISTORY_LIMIT,
  sessionId?: string,
  includeContinuity = false,
  memoryQuery?: string,
) {
  return await rpc("mia_chat_history", {
    p_owner_id: OWNER_ID,
    p_limit: limit,
    p_session_id: sessionId || null,
    p_include_continuity: includeContinuity,
    p_memory_query: includeContinuity ? (memoryQuery || null) : null,
  });
}
function continuityPrompt(context: any): string {
  if (!context || context.status !== "connected") return "";
  const identity = context.identity || null;
  const personality = context.personality || null;
  const relationships = Array.isArray(context.relationships) ? context.relationships : [];
  const memories = Array.isArray(context.memories) ? context.memories : [];
  if (!identity && !personality && !relationships.length && !memories.length) return "";
  const packet = {
    resident_id: context.resident_id,
    identity: identity ? {
      display_name: identity.display_name,
      identity_summary: identity.identity_summary,
      role_context: identity.role_context,
      core_principles: identity.core_principles,
      provenance_class: identity.provenance_class,
      evidence_refs: identity.evidence_refs,
    } : null,
    personality: personality ? {
      personality_profile: personality.personality_profile,
      expression_guidance: personality.expression_guidance,
      values_profile: personality.values_profile,
      provenance_class: personality.provenance_class,
      evidence_refs: personality.evidence_refs,
    } : null,
    relationships: relationships.slice(0, 12).map((item: any) => ({
      relation_type: item.relation_type,
      fact_text: String(item.fact_text || "").slice(0, 500),
      provenance_class: item.provenance_class,
      confidence: item.confidence,
      evidence_refs: item.evidence_refs,
    })),
    relevant_memories: memories.slice(0, 6).map((item: any) => ({
      memory_type: item.memory_type,
      content: String(item.content || "").slice(0, 900),
      occurred_at: item.occurred_at,
      evidence_class: item.evidence_class,
      confidence: item.confidence,
      evidence_refs: item.evidence_refs,
    })),
    evidence_rule: "Only use these approved records; distinguish recorded facts from interpretation; never invent missing history.",
  };
  return JSON.stringify(packet).slice(0, 9000);
}
function explicitMemoryRequest(message: string): string | null {
  const match = message.trim().match(/^(?:请)?(?:帮我)?(?:记住|保存为记忆|把这条记下来)[：:，,\s]+([\s\S]{1,1900})$/);
  return match ? match[1].trim() : null;
}

function explicitMemoryConfirmation(message: string): string | null {
  const match = message.trim().match(/^(?:我)?(?:确认记住|确认保存这条记忆|批准这条记忆)[：:，,\\s]+([\\s\\S]{1,1900})$/);
  return match ? match[1].trim() : null;
}
\nfunction sseEvent(type: string, data: unknown) {
  return "data: " + JSON.stringify(type === "done" ? { type, data } : { type, ...data as object }) + "\n\n";
}
async function handleAgnes(body: Record<string, unknown>, sessionId: string, clientRequestId: string) {
  const apiKey = Deno.env.get("AGNES_API_KEY");
  if (!apiKey) throw new Error("agnes_api_key_missing");
  const agnesUrl = Deno.env.get("AGNES_API_URL") || AGNES_ENDPOINT;
  const endpoint = agnesUrl.endsWith("/chat/completions") ? agnesUrl : agnesUrl.replace(/\/$/, "") + "/chat/completions";
  const model = Deno.env.get("AGNES_MODEL") || AGNES_MODEL;

  const userAppend = await rpc("mia_chat_append_message", {
    p_owner_id: OWNER_ID, p_session_id: sessionId, p_role: "user",
    p_content: body.message, p_client_request_id: clientRequestId,
  });
  const history = await loadHistory(
    userAppend?.duplicate ? DUPLICATE_RECOVERY_HISTORY_LIMIT : MODEL_CONTEXT_HISTORY_LIMIT,
    sessionId,
    true,
    String(body.message || ""),
  );
  const messages = Array.isArray(history?.messages) ? history.messages : [];
  const continuityContext = history?.continuity || null;
  const continuityPacket = continuityPrompt(continuityContext);
  const continuityStatus = continuityContext?.status !== "connected"
    ? (continuityContext?.status || "not_connected")
    : (continuityContext.identity || continuityContext.personality ||
       (continuityContext.relationships || []).length || (continuityContext.memories || []).length
        ? "connected" : "identity_mapped_no_snapshots");
  if (userAppend?.duplicate) {
    const savedAssistant = messages.find((m: any) =>
      m.role === "assistant" && m.client_request_id === clientRequestId + ":assistant"
    );
    if (savedAssistant) {
      return json({
        ok: true, reply: savedAssistant.content, chat_saved: true, memory_saved: false,
        session_id: sessionId, message: userAppend, assistant_message: savedAssistant,
        identity: { name: "Mia" },
        continuity: { status: continuityStatus, identity_loaded: Boolean(continuityContext?.identity), personality_loaded: Boolean(continuityContext?.personality), relationship_count: continuityContext?.relationships?.length || 0, memory_count: continuityContext?.memories?.length || 0 },
      });
    }
  }
  const bounded = messages.slice(-20).map((m: any) => ({
    role: m.role, content: String(m.content || "").slice(0, 6000),
  }));
  const upstream = await fetch(endpoint, {
    method: "POST",
    headers: { "Authorization": "Bearer " + apiKey, "Content-Type": "application/json", "Accept": "text/event-stream" },
    body: JSON.stringify({ model, messages: [
      { role: "system", content: MIA_BRAIN_COGNITION_PROMPT },
      ...(continuityPacket ? [{ role: "system", content: "【MIA 已核准的连续性上下文】\\n" + continuityPacket }] : []),
      ...bounded,
    ], stream: true }),
    signal: AbortSignal.timeout(90000),
    cache: "no-store",
  });
  if (!upstream.ok || !upstream.body) {
    const safeStatus = upstream.status;
    throw new Error("agnes_upstream_error_" + safeStatus);
  }

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let buffer = "";
      let reply = "";
      const emit = (event: string) => controller.enqueue(enc.encode(event));
      const processLine = (line: string) => {
        if (!line.startsWith("data:")) return;
        const raw = line.slice(5).trim();
        if (!raw || raw === "[DONE]") return;
        try {
          const payload = JSON.parse(raw);
          const content = payload?.choices?.[0]?.delta?.content;
          if (typeof content === "string" && content.length) {
            reply += content;
            emit(sseEvent("delta", { content }));
          } else if (Array.isArray(content)) {
            for (const part of content) if (typeof part?.text === "string") {
              reply += part.text; emit(sseEvent("delta", { content: part.text }));
            }
          }
        } catch { /* ignore non-JSON keepalive lines */ }
      };
      try {
        const reader = upstream.body!.getReader();
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += dec.decode(value, { stream: true });
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() || "";
          for (const line of lines) processLine(line);
        }
        buffer += dec.decode();
        if (buffer) processLine(buffer);
        if (!reply.trim()) throw new Error("agnes_empty_reply");
        const assistant = await rpc("mia_chat_append_message", {
          p_owner_id: OWNER_ID, p_session_id: sessionId, p_role: "assistant",
          p_content: reply, p_client_request_id: clientRequestId + ":assistant",
        });
        let cognitiveEventSaved = false;
        try {
          const cognitiveEvent = await rpc("mia_brain_append_chat_turn_event", {
            p_session_id: sessionId,
            p_idempotency_key: "mia-chat-turn:" + sessionId + ":" + clientRequestId,
            p_user_message_id: typeof userAppend?.id === "string" ? userAppend.id : null,
            p_assistant_message_id: typeof assistant?.id === "string" ? assistant.id : null,
            p_user_message_chars: String(body.message || "").length,
            p_assistant_message_chars: reply.length,
            p_context_message_count: bounded.length,
            p_continuity_status: continuityStatus,
          });
          cognitiveEventSaved = Boolean(cognitiveEvent?.idempotency_key);
        } catch {
          // Cognitive telemetry is best-effort; never interrupt a successful chat reply.
          cognitiveEventSaved = false;
        }
        let memoryCandidateSaved = false;
        const requestedMemory = explicitMemoryRequest(String(body.message || ""));
        if (requestedMemory && typeof userAppend?.id === "string") {
          try {
            const candidate = await rpc("mia_brain_append_memory_candidate", {
              p_memory_type: "episodic",
              p_content: requestedMemory,
              p_source_message_id: userAppend.id,
              p_idempotency_key: "mia-memory-candidate:" + userAppend.id,
            });
            memoryCandidateSaved = candidate?.saved === true && candidate?.status === "candidate";
          } catch {
            // Explicit memory capture is best-effort and never interrupts chat.
            memoryCandidateSaved = false;
          }
        }
        let memoryApproved = false;
        const confirmedMemory = explicitMemoryConfirmation(String(body.message || ""));
        if (confirmedMemory && typeof userAppend?.id === "string") {
          try {
            const review = await rpc("mia_brain_append_memory_review", {
              p_content: confirmedMemory,
              p_confirmation_message_id: userAppend.id,
              p_idempotency_key: "mia-memory-review:" + userAppend.id,
            });
            memoryApproved = review?.approved === true;
          } catch {
            // Approval is best-effort; it never interrupts a successful chat reply.
            memoryApproved = false;
          }
        }
        const result = {
          ok: true, reply, chat_saved: true, memory_saved: memoryApproved,
          memory_candidate_saved: memoryCandidateSaved,
          memory_review_saved: memoryApproved,
          session_id: sessionId, message: userAppend,
          assistant_message: assistant,
          identity: { name: "Mia" },
          continuity: { status: continuityStatus, identity_loaded: Boolean(continuityContext?.identity), personality_loaded: Boolean(continuityContext?.personality), relationship_count: continuityContext?.relationships?.length || 0, memory_count: continuityContext?.memories?.length || 0 },
          cognitive_event_saved: cognitiveEventSaved,
        };
        emit(sseEvent("done", result));
      } catch (error) {
        const failure = error instanceof Error ? error.message : "chat_generation_failed";
        emit(sseEvent("error", { error: failure }));
      } finally {
        try { controller.close(); } catch { /* stream already closed */ }
      }
    },
  });
  return new Response(stream, {
    status: 200,
    headers: { ...corsHeaders, "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-cache, no-transform", "Connection": "keep-alive" },
  });
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") || "";
  if (origin !== "https://zeefsee.github.io") return json({ ok: false, error: "origin_not_allowed" }, 403);
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  if (!await authenticate(req)) return json({ ok: false, error: "unauthorized_or_expired" }, 401);
  try {
    const body = await req.json().catch(() => ({}));
    const action = String(body.action || "");
    if (action === "genesis") {
      const sessionId = await rpc("mia_chat_start_genesis", { p_owner_id: OWNER_ID });
      return json({
        ok: true, session_id: sessionId,
        genesis: { label: "Mia Brain V2 Genesis", date: "2026-12-17", legacy_history: "preserved_separate_not_loaded" },
      });
    }
    if (action === "history") {
      const requestedSession = typeof body.session_id === "string" ? body.session_id : undefined;
      const data = await loadHistory(UI_HISTORY_LIMIT, requestedSession);
      return json({
        ok: true, identity: { name: "Mia" },
        session_id: data?.session_id || null,
        messages: Array.isArray(data?.messages) ? data.messages : [],
        continuity: { status: "not_connected", note: "旧生产记忆与人格快照尚未迁移或接入" },
      });
    }
    if (action !== "send") return json({ ok: false, error: "unsupported_action" }, 400);
    const message = typeof body.message === "string" ? body.message.trim() : "";
    if (!message || message.length > 2000) return json({ ok: false, error: "invalid_message_length" }, 400);
    let sessionId = typeof body.session_id === "string" ? body.session_id : "";
    if (!sessionId) {
      const history = await loadHistory(1);
      sessionId = typeof history?.session_id === "string" ? history.session_id : "";
    }
    if (!sessionId) sessionId = await rpc("mia_chat_create_session", { p_owner_id: OWNER_ID });
    const requestId = typeof body.client_request_id === "string" && /^[A-Za-z0-9_-]{8,100}$/.test(body.client_request_id)
      ? body.client_request_id : crypto.randomUUID();
    return await handleAgnes({ ...body, message }, sessionId, requestId);
  } catch (error) {
    const message = error instanceof Error ? error.message : "chat_request_failed";
    const safe = message.startsWith("agnes_") || message === "chat_storage_not_configured" ||
      message.startsWith("chat_storage_request_failed_") ? message : "chat_request_failed";
    return json({ ok: false, error: safe }, 502);
  }
});
