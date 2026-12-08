import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { probeChannel, requireChannelHealthAdmin, isChannelABalance } from "./channel-health";

export const adminChannelHealth = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: admin, error } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    requireChannelHealthAdmin(admin, error);
    await (await import("./admin-guard.server")).assertAdminGuarded(context as any);
    const [{ channelARequest }, { channelBRequest }, { channelCRequest }, { channelDRequest }, { providerFailure }] = await Promise.all([
      import("./qora.server"), import("./channel-b.server"), import("./channel-c.server"), import("./channel-d.server"), import("./task-reuse"),
    ]);
    const secrets = [process.env["QORA_API_KEY"], process.env["ONIONCREATE_API_KEY"], process.env["YINGMAN_API_KEY"], process.env["JUNLI_STUDIO_API_KEY"]].filter((key): key is string => Boolean(key));
    const redact = (message: string) => {
      let safe = message;
      for (const key of secrets) safe = safe.split(key).join("[已隐藏]");
      return providerFailure(safe).replace(/https?:\/\/\S+/gi, "[链接已隐藏]").slice(0, 500);
    };
    return Promise.all([
      probeChannel("A", "渠道A", (signal) => channelARequest("/balance", { signal }), isChannelABalance, redact),
      probeChannel("D", "Muse", (signal) => channelDRequest("/v1/user/balance", { signal }), (body) => typeof body?.balance === "number", redact),
      probeChannel("B", "渠道B", (signal) => channelBRequest("/v1/models", { signal }), (body) => Array.isArray(body?.data), redact),
      probeChannel("C", "渠道C", (signal) => channelCRequest("/v1/balance", { signal }), (body) => body?.available != null && Number.isFinite(Number(body.available)), redact),
    ]);
  });