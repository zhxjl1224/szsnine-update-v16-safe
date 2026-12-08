import { channelCModelsFromList, channelCImageModelsFromList, type ChannelCModel } from "./channel-c";
import { providerFailure } from "./task-reuse";

export const CHANNEL_C_BUCKET = "channel-c-references";

export async function channelCRequest(path: string, init: RequestInit = {}) {
  const key = process.env["YINGMAN_API_KEY"];
  if (!key) throw new Error("渠道C暂未配置");
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${key}`);
  return fetch(`https://yingman.xlapis.com${path}`, { ...init, headers, redirect: init.redirect ?? "error" });
}

export async function channelC(path: string, init: RequestInit = {}): Promise<any> {
  const response = await channelCRequest(path, init);
  const text = await response.text();
  let body: any;
  try { body = JSON.parse(text); } catch { body = {}; }
  if (!response.ok) {
    // Do not log provider bodies: they can contain signed media URLs.
    console.error("Channel C request failed", response.status);
    const message = String(body.error?.message ?? body.detail ?? body.message ?? `服务返回错误（${response.status}）`);
    const error = new Error(providerFailure(message)) as Error & { status: number };
    error.status = response.status;
    throw error;
  }
  return body;
}

export async function channelCModels() {
  const result = await channelC("/v1/models");
  return channelCModelsFromList((result.data ?? []) as ChannelCModel[]);
}

export async function channelCImageModels() {
  const result = await channelC("/v1/models");
  return channelCImageModelsFromList((result.data ?? []) as ChannelCModel[]);
}

// No asset endpoint is documented for C: stage local uploads privately and
// let its documented JSON reference fields import short-lived signed URLs.
export async function storeChannelCReference(admin: any, userId: string, kind: string, bytes: Uint8Array<ArrayBuffer>, type: string) {
  const path = `${userId}/${kind}/${crypto.randomUUID()}`;
  const { error } = await admin.storage.from(CHANNEL_C_BUCKET).upload(path, bytes, { contentType: type, upsert: false });
  if (error) throw new Error("素材上传失败，请重试");
  return path;
}

export async function channelCReferenceUrls(admin: any, userId: string, refs: { id: string; role: string }[]) {
  const payload: { input_images: string[]; input_videos: string[]; input_audios: string[] } = { input_images: [], input_videos: [], input_audios: [] };
  for (const ref of refs) {
    const kind = ref.role === "reference_audio" ? "audio" : ref.role === "reference_video" ? "video" : "image";
    if (!ref.id.startsWith(`${userId}/${kind}/`) || !/^[0-9a-f-]{36}\/(image|audio|video)\/[0-9a-f-]{36}$/i.test(ref.id)) throw new Error("参考素材不属于当前账号");
    const { data, error } = await admin.storage.from(CHANNEL_C_BUCKET).createSignedUrl(ref.id, 3600);
    if (error || !data?.signedUrl) throw new Error("参考素材已失效，请重新上传");
    const key = kind === "audio" ? "input_audios" : kind === "video" ? "input_videos" : "input_images";
    payload[key].push(data.signedUrl);
  }
  return payload;
}