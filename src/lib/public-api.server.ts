// Public developer API helpers: key authentication, JSON responses, remote reference fetching.
const encoder = new TextEncoder();

export async function hashApiKey(key: string) {
  const digest = await crypto.subtle.digest("SHA-256", encoder.encode(key));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, content-type",
  "access-control-allow-methods": "GET, POST, OPTIONS",
};

export function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", ...CORS } });
}

export function apiError(message: string, status = 400) {
  return json({ error: { message } }, status);
}

export const preflight = () => new Response(null, { status: 204, headers: CORS });

/** Resolves `Authorization: Bearer szs_...` to the owning user, or null. */
export async function authenticateApiKey(request: Request): Promise<string | null> {
  const header = request.headers.get("authorization") ?? "";
  const key = header.replace(/^Bearer\s+/i, "").trim();
  if (!/^szs_[a-f0-9]{48}$/.test(key)) return null;
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.from("api_keys").select("id,user_id").eq("key_hash", await hashApiKey(key)).is("revoked_at", null).maybeSingle();
  if (!data) return null;
  await supabaseAdmin.from("api_keys").update({ last_used_at: new Date().toISOString() }).eq("id", data.id);
  return data.user_id;
}

const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];

/** Downloads a caller-supplied https image; only the selected model may set a byte ceiling. */
export async function fetchReferenceImage(url: string, maxBytes?: number): Promise<File> {
  let parsed: URL;
  try { parsed = new URL(url); } catch { throw new Error("参考图链接无效"); }
  if (parsed.protocol !== "https:") throw new Error("参考图链接必须是 https");
  const r = await fetch(parsed, { signal: AbortSignal.timeout(15000) }).catch(() => null);
  if (!r?.ok) throw new Error("参考图下载失败");
  const type = (r.headers.get("content-type") ?? "").split(";")[0]?.trim() ?? "";
  if (!IMAGE_TYPES.includes(type)) throw new Error("参考图需为 PNG/JPG/WebP");
  const declared = Number(r.headers.get("content-length"));
  if (maxBytes !== undefined && Number.isFinite(declared) && declared > maxBytes) throw new Error("当前模型的参考图大小超过上限，请压缩后重试");
  const bytes = await r.arrayBuffer();
  if (bytes.byteLength <= 0) throw new Error("参考图文件为空");
  if (maxBytes !== undefined && bytes.byteLength > maxBytes) throw new Error("当前模型的参考图大小超过上限，请压缩后重试");
  return new File([bytes], parsed.pathname.split("/").pop() || "reference", { type });
}

export const CHANNEL_NAME: Record<string, string> = { A: "渠道A", B: "渠道B", C: "渠道C", D: "Muse Video" };
