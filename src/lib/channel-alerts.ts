export const CHANNEL_NAMES: Record<string, string> = { A: "渠道A", B: "渠道B", C: "渠道C", D: "图片 / Muse" };
export type ChannelCheck = { channel: string; connected: boolean; reason: string; balance: number | null };
export type OpenAlert = { id: string; channel: string; kind: string };
export type NewAlert = { channel: string; kind: "down" | "low_balance"; message: string };

/** Decides which owner alerts to open (once per ongoing problem) and which to close once the channel recovers. */
export function planAlerts(checks: ChannelCheck[], open: OpenAlert[], lowLines: Record<string, number>) {
  const insert: NewAlert[] = [];
  const resolve: string[] = [];
  for (const c of checks) {
    const name = CHANNEL_NAMES[c.channel] ?? c.channel;
    const line = lowLines[c.channel] ?? 100;
    const problems: NewAlert[] = [];
    if (!c.connected) problems.push({ channel: c.channel, kind: "down", message: `${name} 连接失败：${c.reason || "原因未知"}` });
    else if (c.balance != null && line > 0 && c.balance < line) problems.push({ channel: c.channel, kind: "low_balance", message: `${name} 上游余额不足：剩 ${c.balance}，低于提醒线 ${line}，请尽快充值` });
    for (const kind of ["down", "low_balance"] as const) {
      const existing = open.filter((a) => a.channel === c.channel && a.kind === kind);
      const problem = problems.find((p) => p.kind === kind);
      if (problem && existing.length === 0) insert.push(problem);
      // Balance is unknown while a channel is down, so keep its low-balance alert open until it can be read again.
      if (!problem && !(kind === "low_balance" && !c.connected)) resolve.push(...existing.map((a) => a.id));
    }
  }
  return { insert, resolve };
}
