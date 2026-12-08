/**
 * Huawei Cloud OBS storage for generated media (video-cache, image-results).
 * Enabled only when all OBS_* variables are set; otherwise callers fall back
 * to the original database storage buckets. Keys never leave the server.
 */
type ObsClientType = any;

export type ObsConfig = { ak: string; sk: string; server: string; bucket: string; publicBase: string };

export function obsConfig(): ObsConfig | null {
  const ak = process.env["OBS_ACCESS_KEY_ID"];
  const sk = process.env["OBS_SECRET_ACCESS_KEY"];
  const endpoint = process.env["OBS_ENDPOINT"];
  const bucket = process.env["OBS_BUCKET"];
  const base = process.env["OBS_PUBLIC_BASE_URL"];
  if (!ak || !sk || !endpoint || !bucket || !base) return null;
  const server = endpoint.startsWith("http") ? endpoint : `https://${endpoint}`;
  return { ak, sk, server, bucket, publicBase: base.replace(/\/+$/, "") };
}

export const obsEnabled = () => obsConfig() !== null;

let cached: { key: string; client: ObsClientType } | null = null;
async function client(cfg: ObsConfig): Promise<ObsClientType> {
  const key = `${cfg.ak}|${cfg.server}`;
  if (cached?.key === key) return cached.client;
  const mod: any = await import("esdk-obs-nodejs");
  const ObsClient = mod.default ?? mod;
  cached = { key, client: new ObsClient({ access_key_id: cfg.ak, secret_access_key: cfg.sk, server: cfg.server, timeout: 300 }) };
  return cached.client;
}

function need(): ObsConfig {
  const cfg = obsConfig();
  if (!cfg) throw new Error("OBS 未配置");
  return cfg;
}

const ok = (r: any) => !!r && r.CommonMsg && r.CommonMsg.Status < 300;

/** Object key inside the bucket: `<folder>/<path>`, e.g. `video-cache/abc.mp4`. */
export const obsKey = (folder: string, path: string) => `${folder}/${path.replace(/^\/+/, "")}`;

/** Public-read URL served through the bound domain. */
export function obsPublicUrl(key: string): string {
  const cfg = need();
  return `${cfg.publicBase}/${key.split("/").map(encodeURIComponent).join("/")}`;
}

/** Last upload failure reason (no secrets), shown to help diagnose storage issues. */
export let lastObsError = "";

const MIME: Record<string, string> = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif",
  mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm", mp3: "audio/mpeg", wav: "audio/wav",
};

/** Correct media type from the object key's extension; never JSON. */
export function obsContentType(key: string, fallback?: string): string {
  const ext = (key.split("?")[0] ?? "").split(".").pop()?.toLowerCase() ?? "";
  if (MIME[ext]) return MIME[ext];
  if (fallback && !/json|text/i.test(fallback)) return fallback;
  return "application/octet-stream";
}

/**
 * Upload raw bytes or a byte stream through a presigned PUT.
 * The SDK's putObject converts non-stream bodies with String(...) and forces
 * Content-Type: application/json, which corrupts binary media; so we sign the
 * request with the SDK and send the bytes ourselves, untouched and uncompressed.
 */
export async function obsUpload(
  key: string,
  data: ArrayBuffer | Uint8Array | ReadableStream<Uint8Array>,
  contentType?: string,
  size?: number,
): Promise<boolean> {
  const cfg = need();
  const c = await client(cfg);
  const type = obsContentType(key, contentType);
  try {
    const signed = c.createSignedUrlSync({
      Method: "PUT", Bucket: cfg.bucket, Key: key, Expires: 3600,
      Headers: { "Content-Type": type, "Content-Disposition": "inline", "x-obs-acl": "public-read" },
    });
    const headers: Record<string, string> = { ...(signed.ActualSignedRequestHeaders ?? {}) };
    delete headers["Host"]; delete headers["host"];
    headers["Content-Type"] = type;
    headers["Content-Disposition"] = "inline";
    headers["x-obs-acl"] = "public-read";
    let body: BodyInit;
    const init: RequestInit & { duplex?: "half" } = { method: "PUT", headers };
    if (data instanceof ReadableStream) {
      if (!size) throw new Error("流式上传缺少文件大小");
      headers["Content-Length"] = String(size);
      body = data as any; init.duplex = "half";
    } else {
      const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
      headers["Content-Length"] = String(bytes.byteLength);
      body = bytes as any;
    }
    init.body = body;
    const res = await fetch(signed.SignedUrl, { ...init, signal: AbortSignal.timeout(600_000) });
    if (!res.ok) {
      const text = (await res.text().catch(() => "")).match(/<Code>([^<]+)<\/Code>/)?.[1] ?? "";
      lastObsError = `${res.status} ${text}`.trim();
      console.error("obs upload", key, lastObsError);
      return false;
    }
    return true;
  } catch (e) { lastObsError = (e as Error).message; console.error("obs upload", key, lastObsError); return false; }
}

/** True when the object exists with a correct media type and no compression. */
export async function obsExists(key: string): Promise<boolean> {
  const cfg = need();
  const c = await client(cfg);
  try {
    const r = await c.getObjectMetadata({ Bucket: cfg.bucket, Key: key });
    if (!ok(r)) return false;
    const meta = r.InterfaceResult ?? {};
    // Objects written by the old buggy upload are treated as missing so they get rewritten.
    if (/json/i.test(meta.ContentType ?? "") || meta.ContentEncoding) return false;
    return true;
  } catch { return false; }
}

/** Short-lived signed URL that forces a download file name. */
export async function obsDownloadUrl(key: string, fileName: string, expiresSeconds = 1800): Promise<string> {
  const cfg = need();
  const c = await client(cfg);
  const r = c.createSignedUrlSync({
    Method: "GET", Bucket: cfg.bucket, Key: key, Expires: expiresSeconds,
    QueryParams: { "response-content-disposition": `attachment; filename="${fileName}"` },
  });
  return r.SignedUrl as string;
}

/** Delete up to any number of keys (batched by 1000); returns how many were removed. */
export async function obsDelete(keys: string[]): Promise<number> {
  if (!keys.length) return 0;
  const cfg = need();
  const c = await client(cfg);
  let removed = 0;
  for (let i = 0; i < keys.length; i += 1000) {
    const batch = keys.slice(i, i + 1000);
    try {
      const r = await c.deleteObjects({ Bucket: cfg.bucket, Quiet: false, Objects: batch.map((Key) => ({ Key })) });
      if (ok(r)) removed += r.InterfaceResult?.Deleteds?.length ?? batch.length;
      else console.error("obs delete", r?.CommonMsg?.Code);
    } catch (e) { console.error("obs delete", (e as Error).message); }
  }
  return removed;
}

/** Delete every object under `prefix` last modified more than `hours` ago. */
export async function obsPurgeOlderThan(prefix: string, hours: number, now = Date.now()): Promise<number> {
  const cfg = need();
  const c = await client(cfg);
  const cutoff = now - hours * 3600_000;
  const stale: string[] = [];
  let marker: string | undefined;
  for (let page = 0; page < 50; page++) {
    const r = await c.listObjects({ Bucket: cfg.bucket, Prefix: prefix, MaxKeys: 1000, ...(marker ? { Marker: marker } : {}) });
    if (!ok(r)) break;
    const list = r.InterfaceResult?.Contents ?? [];
    for (const o of list) if (Date.parse(o.LastModified) < cutoff) stale.push(o.Key);
    if (String(r.InterfaceResult?.IsTruncated) !== "true" || !list.length) break;
    marker = r.InterfaceResult?.NextMarker || list[list.length - 1].Key;
  }
  return obsDelete(stale);
}
