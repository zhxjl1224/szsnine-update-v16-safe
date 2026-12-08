import { sanitizeUpstream } from "./qora.server";
import { adaptChannelB, type ChannelBModel } from "./channel-b";
import { providerFailure } from "./task-reuse";

export async function channelBRequest(path: string, init: RequestInit = {}) {
  const key = process.env["ONIONCREATE_API_KEY"];
  if (!key) throw new Error("渠道B暂未配置");
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${key}`);
  return fetch(`https://ai.onioncreate.xyz${path}`, { ...init, headers, redirect: init.redirect ?? "error" });
}

export async function channelB(path: string, init: RequestInit = {}): Promise<any> {
  const response = await channelBRequest(path, init);
  const text = await response.text();
  let body: any;
  try { body = JSON.parse(text); } catch { body = {}; }
  if (!response.ok) {
    console.error("Channel B request", response.status, text);
    const message = String(body.error?.message ?? body.error_message ?? body.message ?? body.error ?? `服务返回错误（${response.status}）`);
    const error = new Error(path.startsWith("/v1/videos") ? providerFailure(message) : sanitizeUpstream(message)) as Error & { status: number };
    error.status = response.status;
    throw error;
  }
  return body;
}

export async function channelBModels() {
  const result = await channelB("/v1/models");
  return (result.data as ChannelBModel[]).map(adaptChannelB);
}