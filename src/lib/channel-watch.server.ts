import { planAlerts, type ChannelCheck } from "./channel-alerts";
import { probeChannel, isChannelABalance } from "./channel-health";

function redactor() {
  const secrets = [process.env["QORA_API_KEY"], process.env["ONIONCREATE_API_KEY"], process.env["YINGMAN_API_KEY"], process.env["JUNLI_STUDIO_API_KEY"]].filter((k): k is string => Boolean(k));
  return (m: string) => { let s = m; for (const k of secrets) s = s.split(k).join("[已隐藏]"); return s.replace(/https?:\/\/\S+/gi, "[链接已隐藏]").slice(0, 300); };
}

async function readNumber(fn: () => Promise<number | null>) {
  try { return await Promise.race([fn(), new Promise<null>((r) => setTimeout(() => r(null), 10000))]); } catch { return null; }
}

/** Probes every channel, reads balances, and opens/closes owner-only alerts. */
export async function runChannelWatch(admin: any) {
  const [{ channelARequest, qora }, { channelBRequest }, { channelCRequest, channelC }, { channelDRequest, channelD }, { junliBalance }] = await Promise.all([
    import("./qora.server"), import("./channel-b.server"), import("./channel-c.server"), import("./channel-d.server"), import("./junli-credits"),
  ]);
  const redact = redactor();
  const [a, b, c, d] = await Promise.all([
    probeChannel("A", "渠道A", (s) => channelARequest("/balance", { signal: s }), isChannelABalance, redact),
    probeChannel("B", "渠道B", (s) => channelBRequest("/v1/models", { signal: s }), (body) => Array.isArray(body?.data), redact),
    probeChannel("C", "渠道C", (s) => channelCRequest("/v1/balance", { signal: s }), (body) => body?.available != null, redact),
    probeChannel("D", "Muse", (s) => channelDRequest("/v1/user/balance", { signal: s }), (body) => typeof body?.balance === "number", redact),
  ]);
  const [balA, balC, balD] = await Promise.all([
    a.connected ? readNumber(async () => { const v = (await qora("/balance"))?.data?.balance_credits; return v == null ? null : Number(v); }) : null,
    c.connected ? readNumber(async () => Number((await channelC("/v1/balance")).available)) : null,
    d.connected ? readNumber(async () => junliBalance(await channelD("/v1/user/balance"))?.credits ?? null) : null,
  ]);
  const checks: ChannelCheck[] = [
    { channel: "A", connected: a.connected, reason: a.reason, balance: balA },
    { channel: "B", connected: b.connected, reason: b.reason, balance: null },
    { channel: "C", connected: c.connected, reason: c.reason, balance: balC },
    { channel: "D", connected: d.connected, reason: d.reason, balance: balD },
  ];
  const [{ data: open }, { data: settings }] = await Promise.all([
    admin.from("admin_alerts").select("id,channel,kind").is("resolved_at", null),
    admin.from("channel_settings").select("channel,low_balance"),
  ]);
  const lines: Record<string, number> = {};
  for (const s of settings ?? []) lines[s.channel] = Number(s.low_balance);
  const plan = planAlerts(checks, open ?? [], lines);
  if (plan.insert.length) await admin.from("admin_alerts").insert(plan.insert);
  if (plan.resolve.length) await admin.from("admin_alerts").update({ resolved_at: new Date().toISOString() }).in("id", plan.resolve);
  return { checks, opened: plan.insert.length, resolved: plan.resolve.length };
}
