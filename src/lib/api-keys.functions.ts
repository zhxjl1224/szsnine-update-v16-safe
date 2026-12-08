import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const listMyApiKeys = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.from("api_keys").select("id,name,prefix,key_plain,created_at,last_used_at").eq("user_id", context.userId).is("revoked_at", null).order("created_at", { ascending: false });
    if (error) throw new Error("读取失败");
    return data ?? [];
  });

/** Creates a key; the full value is returned only once and only its hash is stored. */
export const createMyApiKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ name: z.string().trim().max(40).default("") }).parse(d ?? {}))
  .handler(async ({ data, context }) => {
    const { count } = await context.supabase.from("api_keys").select("id", { count: "exact", head: true }).eq("user_id", context.userId).is("revoked_at", null);
    if ((count ?? 0) >= 10) throw new Error("最多保留 10 个密钥，请先删除不用的");
    const random = crypto.getRandomValues(new Uint8Array(24));
    const key = "szs_" + Array.from(random, (b) => b.toString(16).padStart(2, "0")).join("");
    const { hashApiKey } = await import("./public-api.server");
    const { error } = await context.supabase.from("api_keys").insert({ user_id: context.userId, name: data.name, prefix: key.slice(0, 10), key_plain: key, key_hash: await hashApiKey(key) });
    if (error) throw new Error("创建失败");
    return { key };
  });

export const revokeMyApiKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("api_keys").update({ revoked_at: new Date().toISOString() }).eq("id", data.id).eq("user_id", context.userId);
    if (error) throw new Error("删除失败");
    return { ok: true };
  });

async function assertAdmin(context: { supabase: any; userId: string; claims?: any }) {
  const { data } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (!data) throw new Error("无权访问");
  await (await import("./admin-guard.server")).assertAdminGuarded(context as any);
}

/** Owner view of every active API key with its owner's username and usage. */
export const adminListApiKeys = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.from("api_keys").select("id,user_id,name,prefix,created_at,last_used_at").is("revoked_at", null).order("created_at", { ascending: false });
    if (error) throw new Error("读取失败");
    const ids = [...new Set((data ?? []).map((k) => k.user_id))];
    const { data: profiles } = ids.length ? await supabaseAdmin.from("profiles").select("id,username").in("id", ids) : { data: [] };
    const names = new Map((profiles ?? []).map((p: any) => [p.id, p.username]));
    const since = new Date(Date.now() - 48 * 3600_000).toISOString();
    const { data: gens } = ids.length ? await supabaseAdmin.from("generations").select("user_id").eq("via_api", true).gte("created_at", since) : { data: [] };
    const counts = new Map<string, number>();
    for (const g of gens ?? []) counts.set((g as any).user_id, (counts.get((g as any).user_id) ?? 0) + 1);
    return (data ?? []).map((k) => ({ ...k, username: names.get(k.user_id) ?? "—", recentTasks: counts.get(k.user_id) ?? 0 }));
  });

export const adminRevokeApiKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("api_keys").update({ revoked_at: new Date().toISOString() }).eq("id", data.id);
    if (error) throw new Error("停用失败");
    return { ok: true };
  });
