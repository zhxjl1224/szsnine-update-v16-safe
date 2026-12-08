import { sanitizeUpstream } from "./qora.server";
import { channelDModelsFromList, type ChannelDModel } from "./channel-d";
import { providerFailure } from "./task-reuse";
import { CHANNEL_C_BUCKET } from "./channel-c.server";

export const JUNLI_BASE = "https://nanobanana.junlistudio.com";

export async function channelDRequest(path: string, init: RequestInit = {}) {
  const key = process.env["JUNLI_STUDIO_API_KEY"];
  if (!key) throw new Error("Muse 暂未配置");
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${key}`);
  return fetch(`${JUNLI_BASE}${path}`, { ...init, headers, redirect: "error" });
}

export async function channelD(path: string, init: RequestInit = {}): Promise<any> {
  const response = await channelDRequest(path, init);
  const text = await response.text();
  let body: any;
  try { body = JSON.parse(text); } catch { body = {}; }
  if (!response.ok) {
    console.error("Channel D request failed", response.status);
    const message = String(body.error?.message ?? body.detail ?? body.message ?? `服务返回错误（${response.status}）`);
    const error = new Error(path.startsWith("/v1/videos") ? providerFailure(message) : sanitizeUpstream(message)) as Error & { status: number };
    error.status = response.status;
    throw error;
  }
  return body;
}

export async function channelDModels() {
  const result = await channelD("/v1/models");
  return channelDModelsFromList((result.data ?? []) as ChannelDModel[]);
}

/** Muse accepts URLs for reference media; staged files are signed short-lived. */
export async function channelDReferenceUrls(admin: any, userId: string, refs: { id: string; role: string }[]) {
  const payload: { reference_images: string[]; reference_videos: string[]; audio_references: string[] } = { reference_images: [], reference_videos: [], audio_references: [] };
  for (const ref of refs) {
    const kind = ref.role === "reference_audio" ? "audio" : ref.role === "reference_video" ? "video" : "image";
    if (!ref.id.startsWith(`${userId}/${kind}/`) || !/^[0-9a-f-]{36}\/(image|audio|video)\/[0-9a-f-]{36}$/i.test(ref.id)) throw new Error("参考素材不属于当前账号");
    const { data, error } = await admin.storage.from(CHANNEL_C_BUCKET).createSignedUrl(ref.id, 3600);
    if (error || !data?.signedUrl) throw new Error("参考素材已失效，请重新上传");
    (kind === "audio" ? payload.audio_references : kind === "video" ? payload.reference_videos : payload.reference_images).push(data.signedUrl);
  }
  return payload;
}
