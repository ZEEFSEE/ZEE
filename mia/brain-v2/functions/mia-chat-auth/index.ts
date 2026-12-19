const corsHeaders = {
  "Access-Control-Allow-Origin": "https://zeefsee.github.io",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const encoder = new TextEncoder();
function b64url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" } });
}
function equalBytes(a: Uint8Array, b: Uint8Array) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") || "";
  if (origin !== "https://zeefsee.github.io") return json({ ok: false, error: "origin_not_allowed" }, 403);
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  try {
    const configuredPassword = Deno.env.get("MIA_CHAT_PASSWORD");
    const secret = Deno.env.get("MIA_CHAT_TOKEN_SECRET");
    if (!configuredPassword || !secret) return json({ ok: false, error: "chat_auth_not_configured" }, 503);
    const body = await req.json().catch(() => ({}));
    const supplied = typeof body.password === "string" ? body.password : "";
    if (!supplied || supplied.length > 1024) return json({ ok: false, error: "invalid_credentials" }, 401);
    if (!equalBytes(encoder.encode(supplied), encoder.encode(configuredPassword))) return json({ ok: false, error: "invalid_credentials" }, 401);

    const now = Math.floor(Date.now() / 1000);
    const header = b64url(encoder.encode(JSON.stringify({ alg: "HS256", typ: "JWT" })));
    const payload = b64url(encoder.encode(JSON.stringify({
      sub: "mia-web-user", aud: "mia-chat", iss: "mia-brain-v2",
      iat: now, exp: now + 12 * 60 * 60,
    })));
    const signingInput = header + "." + payload;
    const key = await crypto.subtle.importKey(
      "raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
    );
    const signature = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(signingInput)));
    const token = signingInput + "." + b64url(signature);
    return json({ ok: true, access_token: token, token_type: "Bearer", expires_in: 43200 });
  } catch {
    return json({ ok: false, error: "authentication_failed" }, 500);
  }
});