import { videoSignature, validVideoSignature } from "./video-access.server";
import { isPastRetention } from "./task-retention";

type Store = "obs" | "cloud";
type DownloadTarget = { path: string; store: Store };
const PATH = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\/[1-9]\d*\.(png|jpg|jpeg|webp)$/i;
const MAX_BYTES = 128 * 1024 * 1024;
const TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp" };

/** Only stored generated images; never accept arbitrary URLs as server fetch targets. */
export function parseDownloadTarget(raw: string, obsBase: string | null, cloudBase: string): DownloadTarget {
  const url = new URL(raw);
  if (url.username || url.password || !["https:", "http:"].includes(url.protocol)) throw new Error("图片地址无效");
  const candidates: Array<{ base: string; prefix: string; store: Store }> = [
    { base: cloudBase, prefix: "/storage/v1/object/sign/image-results/", store: "cloud" },
    { base: cloudBase, prefix: "/storage/v1/object/public/image-results/", store: "cloud" },
    ...(obsBase ? [{ base: obsBase, prefix: `${new URL(obsBase).pathname.replace(/\/$/, "")}/image-results/`, store: "obs" as const }] : []),
  ];
  for (const candidate of candidates) {
    if (url.origin !== new URL(candidate.base).origin || !url.pathname.startsWith(candidate.prefix)) continue;
    const path = decodeURIComponent(url.pathname.slice(candidate.prefix.length));
    if (PATH.test(path)) return { path, store: candidate.store };
  }
  throw new Error("仅支持下载本站生成的图片");
}

export function imageDownloadName(name: string, path: string) {
  const ext = path.split(".").pop()?.toLowerCase() ?? "png";
  const stem = name.replace(/[\x00-\x1f\x7f\\/":;<>|?*]/g, "_").replace(/\.[^.]+$/, "").trim().slice(0, 100) || "Szsnine-image";
  return `${stem}.${ext}`;
}

function scope(path: string, store: Store, name: string) { return `image-download:${store}:${path}:${name}`; }
function secret() { return process.env["VIDEO_ACCESS_SECRET"] || process.env["LOVABLE_API_KEY"]; }

export async function createImageDownloadTicket(context: { supabase: any; userId: string; claims?: any }, data: { url: string; name: string }) {
  const { obsConfig } = await import("./obs-storage.server");
  const cloudBase = process.env["SUPABASE_URL"];
  if (!cloudBase) throw new Error("图片下载服务暂不可用");
  const target = parseDownloadTarget(data.url, obsConfig()?.publicBase ?? null, cloudBase);
  const taskId = target.path.split("/")[1];
  const { data: task, error } = await context.supabase.from("image_generations")
    .select("id,user_id,images,status,created_at").eq("id", taskId).maybeSingle();
  if (error || !task || task.status !== "completed" || !Array.isArray(task.images) || !task.images.includes(target.path)) throw new Error("图片暂不可下载");
  if (task.user_id !== context.userId) {
    const { assertAdminGuarded } = await import("./admin-guard.server");
    await assertAdminGuarded(context);
  }
  if (isPastRetention(task.status, task.created_at)) throw new Error("图片已过期清除");
  const key = secret();
  if (!key) throw new Error("图片下载服务暂不可用");
  const name = imageDownloadName(data.name, target.path);
  const expires = Date.now() + 5 * 60_000;
  const signature = await videoSignature(scope(target.path, target.store, name), expires, key);
  const query = new URLSearchParams({ path: target.path, store: target.store, name, expires: String(expires), signature });
  return { url: `/api/public/download?${query}` };
}

/** Streams bytes unchanged with attachment headers; no compression or remote redirect to the browser. */
export async function streamImageAttachment(source: string, name: string, path: string, signal?: AbortSignal, fetcher: typeof fetch = fetch): Promise<Response> {
  const abort = signal ? AbortSignal.any([signal, AbortSignal.timeout(120_000)]) : AbortSignal.timeout(120_000);
  let response: Response;
  try { response = await fetcher(source, { redirect: "error", signal: abort }); }
  catch { return new Response("图片下载失败，请稍后重试", { status: 502 }); }
  if (!response.ok || !response.body) return new Response("图片暂不可下载", { status: response.status === 404 ? 404 : 502 });
  const size = Number(response.headers.get("content-length") ?? 0);
  if (size > MAX_BYTES) { await response.body.cancel(); return new Response("图片文件过大", { status: 413 }); }
  const type = response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (type && !Object.values(TYPES).includes(type) && type !== "application/octet-stream") {
    await response.body.cancel(); return new Response("图片文件格式异常", { status: 502 });
  }
  const reader = response.body.getReader();
  let first: ReadableStreamReadResult<Uint8Array>;
  try { first = await reader.read(); } catch { return new Response("图片读取失败", { status: 502 }); }
  if (first.done || !first.value.byteLength) return new Response("图片文件为空", { status: 502 });
  let bytes = first.value.byteLength;
  const firstChunk = first.value;
  let initial = true;
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      if (initial) { initial = false; controller.enqueue(firstChunk); return; }
      try {
        const chunk = await reader.read();
        if (chunk.done) { controller.close(); return; }
        bytes += chunk.value.byteLength;
        if (bytes > MAX_BYTES) { await reader.cancel(); controller.error(new Error("图片文件过大")); return; }
        controller.enqueue(chunk.value);
      } catch { controller.error(new Error("图片下载中断，请重试")); }
    },
    cancel(reason) { return reader.cancel(reason); },
  });
  const fallbackType = TYPES[path.split(".").pop()?.toLowerCase() ?? "png"] ?? "image/png";
  const safeName = imageDownloadName(name, path);
  return new Response(body, { headers: {
    "content-type": type && type !== "application/octet-stream" ? type : fallbackType,
    "content-disposition": `attachment; filename="Szsnine-image.${path.split(".").pop()}"; filename*=UTF-8''${encodeURIComponent(safeName)}`,
    "cache-control": "private, no-store", "x-content-type-options": "nosniff",
    // fetch may decompress the upstream body; never forward its length/encoding.
  } });
}

export async function serveImageDownload(request: Request): Promise<Response> {
  const params = new URL(request.url).searchParams;
  const path = params.get("path") ?? "";
  const store = params.get("store");
  const name = params.get("name") ?? "";
  const key = secret();
  if (!PATH.test(path) || !["obs", "cloud"].includes(store ?? "") || name !== imageDownloadName(name, path) || !key
    || !await validVideoSignature(scope(path, store as Store, name), Number(params.get("expires")), params.get("signature") ?? "", key)) {
    return new Response("下载链接无效或已过期", { status: 403 });
  }
  // A signed capability was issued only after authenticated ownership/admin checks.
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: task } = await supabaseAdmin.from("image_generations").select("images,status,created_at")
    .eq("id", path.split("/")[1] ?? "").maybeSingle();
  if (!task || task.status !== "completed" || !Array.isArray(task.images) || !task.images.includes(path) || isPastRetention(task.status, task.created_at)) {
    return new Response("图片已不可用或已过期清除", { status: 404 });
  }
  try {
    let source: string;
    if (store === "obs") {
      const { obsPublicUrl, obsKey } = await import("./obs-storage.server");
      source = obsPublicUrl(obsKey("image-results", path));
    } else {
      const { data, error } = await supabaseAdmin.storage.from("image-results").createSignedUrl(path, 60);
      if (error || !data?.signedUrl) return new Response("图片暂不可下载", { status: 404 });
      source = data.signedUrl;
    }
    return await streamImageAttachment(source, name, path, request.signal);
  } catch { return new Response("图片下载服务暂不可用", { status: 502 }); }
}