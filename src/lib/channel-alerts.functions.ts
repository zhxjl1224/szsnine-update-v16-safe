import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function assertAdmin(context: { supabase: any; userId: string; claims?: any }) {
  const { assertAdminGuarded } = await import("./admin-guard.server");
  await assertAdminGuarded(context);
}

export const adminCheckChannelsNow = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { runChannelWatch } = await import("./channel-watch.server");
    const r = await runChannelWatch(supabaseAdmin);
    return { opened: r.opened, resolved: r.resolved };
  });

export const adminSaveChannelSetting = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ channel: z.enum(["A", "B", "C", "D"]), low_balance: z.number().min(0).max(100000000) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { error } = await context.supabase.from("channel_settings").upsert({ channel: data.channel, low_balance: data.low_balance, updated_at: new Date().toISOString() });
    if (error) throw new Error("保存失败，请重试");
    return { ok: true };
  });

export const adminChannelAlerts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const [alerts, settings] = await Promise.all([
      context.supabase.from("admin_alerts").select("id,channel,kind,message,created_at,resolved_at,handled_at").order("created_at", { ascending: false }).limit(50),
      context.supabase.from("channel_settings").select("channel,low_balance"),
    ]);
    return { alerts: alerts.data ?? [], settings: settings.data ?? [] };
  });

export const adminHandleAlert = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ ids: z.array(z.string().uuid()).min(1).max(100) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("admin_alerts").update({ handled_at: new Date().toISOString() }).in("id", data.ids);
    if (error) throw new Error("操作失败，请重试");
    return { ok: true };
  });
