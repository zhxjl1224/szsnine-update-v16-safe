export type ChannelHealth = {
  channel: "A" | "D" | "B" | "C";
  name: string;
  connected: boolean;
  reason: string;
  httpStatus: number | null;
  checkedAt: string;
};

export function requireChannelHealthAdmin(admin: unknown, error: unknown) {
  if (error || admin !== true) throw new Error("无权限");
}

/** Channel A reports its upstream balance as data.balance_credits. */
export function isChannelABalance(body: any) {
  return body?.data?.balance_credits != null && Number.isFinite(Number(body.data.balance_credits));
}

export async function probeChannel(
  channel: ChannelHealth["channel"], name: string,
  request: (signal: AbortSignal) => Promise<Response>,
  valid: (body: any) => boolean,
  redact: (message: string) => string,
): Promise<ChannelHealth> {
  let httpStatus: number | null = null;
  try {
    const response = await request(AbortSignal.timeout(15000));
    httpStatus = response.status;
    const text = await response.text();
    let body: any;
    try { body = JSON.parse(text); } catch { body = null; }
    const failed = !response.ok || body?.success === false || body?.ok === false || body?.error != null;
    if (failed) {
      const detail = body?.error?.message ?? body?.error_message ?? body?.message ?? body?.detail ?? (typeof body?.error === "string" ? body.error : null);
      return { channel, name, connected: false, httpStatus, checkedAt: new Date().toISOString(), reason: redact(typeof detail === "string" ? detail : `上游返回错误（HTTP ${response.status}）`) };
    }
    if (!valid(body)) throw new Error("上游返回的数据格式不符合预期，暂不能确认连接");
    return { channel, name, connected: true, reason: "", httpStatus, checkedAt: new Date().toISOString() };
  } catch (error) {
    const reason = error != null && typeof error === "object" && "name" in error && (error.name === "TimeoutError" || error.name === "AbortError")
      ? "连接超时，请稍后重新检测"
      : error instanceof TypeError ? "无法连接上游，请稍后重新检测" : error instanceof Error ? error.message : "连接检测失败";
    return { channel, name, connected: false, httpStatus, checkedAt: new Date().toISOString(), reason: redact(reason) };
  }
}