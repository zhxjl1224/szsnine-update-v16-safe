import { providerFailure } from "./task-reuse";
const BASE = "https://qorastudio.cn/api/v1";

/** Strip upstream URLs/brand from messages before they reach users. */
export function sanitizeUpstream(msg: string) {
  const cleaned = msg
    .replace(/https?:\/\/\S+|www\.\S+/gi, "")
    .replace(/\S*(?:qora|onioncreate|yingman|mirror-canvas)\S*/gi, "服务")
    .replace(/\s{2,}/g, " ")
    .trim();
  return !cleaned || cleaned === "服务" ? "服务返回错误" : cleaned;
}

export function qoraKey() {
  const k = process.env["QORA_API_KEY"];
  if (!k) throw new Error("服务暂未配置，请联系站长");
  return k;
}

export async function channelARequest(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${qoraKey()}`);
  return fetch(BASE + path, { ...init, headers, redirect: init.redirect ?? "error" });
}

export async function qora(path: string, init: RequestInit & { idem?: string } = {}) {
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${qoraKey()}`);
  if (init.body) headers.set("Content-Type", "application/json");
  if (init.idem) headers.set("Idempotency-Key", init.idem);
  const r = await fetch(BASE + path, { ...init, headers, redirect: "error" });
  let j: any = null;
  try { j = await r.json(); } catch { /* empty */ }
  if (!r.ok) {
    const msg = path.startsWith("/video/generations") ? providerFailure(j?.error?.message || j?.message || `服务返回错误（${r.status}）`) : sanitizeUpstream(j?.error?.message || j?.message || `服务返回错误（${r.status}）`);
    const e = new Error(msg) as Error & { status?: number };
    e.status = r.status;
    throw e;
  }
  return j;
}

export function qoraContentUrl(qoraId: string) {
  return `${BASE}/video/generations/${qoraId}/content`;
}

const OSS_HOSTS = [
  "https://qorastudio.oss-cn-hongkong.aliyuncs.com",
  "https://qorastudio1.oss-cn-shanghai.aliyuncs.com",
];

export async function uploadAsset(bytes: Uint8Array<ArrayBuffer>, type: string, filename: string) {
  const hash = await crypto.subtle.digest("SHA-256", bytes);
  const source = [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
  const auth = await qora("/assets/direct", {
    method: "POST",
    body: JSON.stringify({ action: "authorize", source, size: bytes.length, type }),
  });
  let ready = auth;
  if (auth.status !== "ready") {
    const host = new URL(auth.host);
    if (auth.status !== "uploading" || !OSS_HOSTS.includes(host.origin) || !auth.fields) {
      throw new Error("上传授权异常，请稍后再试");
    }
    const form = new FormData();
    for (const [k, v] of Object.entries(auth.fields as Record<string, string>)) form.append(k, v);
    form.append("file", new Blob([bytes], { type }), filename);
    try { const up = await fetch(host, { method: "POST", body: form }); await up.body?.cancel(); } catch { /* confirm anyway */ }
    ready = await qora("/assets/direct", { method: "POST", body: JSON.stringify({ action: "complete", id: auth.id }) });
  }
  if (ready.status !== "ready") throw new Error("素材尚未可用，请重试");
  return ready.id as string;
}
