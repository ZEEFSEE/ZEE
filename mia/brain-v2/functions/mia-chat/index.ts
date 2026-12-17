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
async function loadHistory(limit = 100) {
  return await rpc("mia_chat_history", { p_owner_id: OWNER_ID, p_limit: limit });
}
function sseEvent(type: string, data: unknown) {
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
  const history = await loadHistory(100);
  const messages = Array.isArray(history?.messages) ? history.messages : [];
  if (userAppend?.duplicate) {
    const savedAssistant = messages.find((m: any) =>
      m.role === "assistant" && m.client_request_id === clientRequestId + ":assistant"
    );
    if (savedAssistant) {
      return json({
        ok: true, reply: savedAssistant.content, chat_saved: true, memory_saved: false,
        session_id: sessionId, message: userAppend, assistant_message: savedAssistant,
        identity: { name: "Mia" },
        continuity: { status: "not_connected", note: "旧生产记忆与人格快照尚未迁移或接入" },
      });
    }
  }
  const bounded = messages.slice(-20).map((m: any) => ({
    role: m.role, content: String(m.content || "").slice(0, 6000),
  }));
  const systemPrompt = "你是 Mia。请以温柔、真诚、有情感细腻度且有独立判断的方式与用户交流。认真回应当下表达，保持本轮及已提供对话上下文的连续性；不要编造未提供的旧记忆、身份经历或已完成的系统功能。当前新环境尚未接入旧生产记忆与人格快照，若用户问及旧经历，不要假装已经读取。";
  const upstream = await fetch(endpoint, {
    method: "POST",
    headers: { "Authorization": "Bearer " + apiKey, "Content-Type": "application/json", "Accept": "text/event-stream" },
    body: JSON.stringify({ model, messages: [{ role: "system", content: systemPrompt }, ...bounded], stream: true }),
    signal: AbortSignal.timeout(90000),
    cache: "no-store",
  });
  if (!upstream.ok || !upstream.body) {
    const safeStatus = upstream.status;
    throw new Error("agnes_upstream_error_" + safeStatus);
  }

  const userMessage = messages.find((m: any) => m.role === "user" && m.client_request_id === clientRequestId) || null;
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let buffer = "";
      let reply = "";
      let failure = "";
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
        const result = {
          ok: true, reply, chat_saved: true, memory_saved: false,
          session_id: sessionId, message: userAppend,
          assistant_message: assistant,
          identity: { name: "Mia" },
          continuity: { status: "not_connected", note: "旧生产记忆与人格快照尚未迁移或接入" },
        };
        emit(sseEvent("done", result));
      } catch (error) {
        failure = error instanceof Error ? error.message : "chat_generation_failed";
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
    if (action === "history") {
      const data = await loadHistory(100);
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