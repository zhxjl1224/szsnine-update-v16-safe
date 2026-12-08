import { imageModelsFromLive, type ImageKeyGroup } from "./image-models";
import { providerFailure } from "./task-reuse";

const BASE = "https://nanobanana.junlistudio.com/v1";

function key(group: ImageKeyGroup) {
  const k = process.env[group === 1 ? "JUNLI_IMAGE_KEY_1" : "JUNLI_IMAGE_KEY_2"];
  if (!k) throw new Error("图片服务暂未配置");
  return k;
}

export async function imageRequest(group: ImageKeyGroup, path: string, init: RequestInit = {}): Promise<any> {
  if (group === "C") {
    const { channelC } = await import("./channel-c.server");
    return channelC(`/v1${path}`, init);
  }
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${key(group)}`);
  const r = await fetch(BASE + path, { ...init, headers, redirect: "error" });
  const text = await r.text();
  let body: any; try { body = JSON.parse(text); } catch { body = {}; }
  if (!r.ok) {
    console.error("Image request failed", r.status);
    const error = new Error(providerFailure(String(body.error?.message ?? body.detail ?? body.message ?? `服务返回错误（${r.status}）`))) as Error & { status: number };
    error.status = r.status;
    throw error;
  }
  return body;
}

export async function imageUpstreamModels() {
  const ids = new Set<string>();
  const results = await Promise.allSettled(([1, 2] as const).map((g) => imageRequest(g, "/models")));
  for (const r of results) if (r.status === "fulfilled") for (const m of r.value.data ?? []) if (typeof m.id === "string") ids.add(m.id);
  if (results.every((r) => r.status === "rejected")) throw new Error("图片模型读取失败");
  return imageModelsFromLive(ids);
}

/** Download one generated image (b64 or temporary URL) into bytes. */
/** Detect the real image type from its first bytes. */
export function sniffImageType(b: Uint8Array, fallback = "image/png"): string {
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return "image/png";
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45) return "image/webp";
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return "image/gif";
  return /^image\//.test(fallback) ? fallback : "image/png";
}

export async function imageBytes(item: { b64_json?: string; url?: string }) {
  if (typeof item.b64_json === "string" && item.b64_json) {
    const bin = atob(item.b64_json.replace(/^data:[^,]*,/, "").replace(/\s+/g, "")); const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return { bytes: out, type: sniffImageType(out) };
  }
  if (typeof item.url === "string" && item.url.startsWith("https://")) {
    const r = await fetch(item.url);
    if (!r.ok) throw new Error("图片下载失败");
    const bytes = new Uint8Array(await r.arrayBuffer());
    return { bytes, type: sniffImageType(bytes, r.headers.get("content-type") ?? "image/png") };
  }
  throw new Error("图片结果缺失");
}
