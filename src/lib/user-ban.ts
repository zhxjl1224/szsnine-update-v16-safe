export const BANNED_MESSAGE = "该账号或网络已被平台封禁，无法注册或登录，如有疑问请联系站长";

/** Picks the caller's IP from proxy headers (first hop of x-forwarded-for). */
export function clientIp(headers: { get(name: string): string | null }) {
  const raw = headers.get("cf-connecting-ip") || headers.get("x-real-ip") || headers.get("x-forwarded-for") || "";
  return raw.split(",")[0]?.trim() || null;
}
