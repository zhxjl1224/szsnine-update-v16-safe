import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { ModelHistoryEvent } from "./model-history";

export const adminModelHistory = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ page: z.number().int().min(0), search: z.string().max(100), kind: z.enum(["all", "new", "repriced", "baseline"]) }).parse(d))
  .handler(async ({ context, data }) => {
    const { data: admin, error: roleError } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (roleError || admin !== true) throw new Error("无权限");
    await (await import("./admin-guard.server")).assertAdminGuarded(context as any);
    let query = context.supabase.from("model_change_history").select("*", { count: "exact" });
    if (data.kind !== "all") query = query.eq("kind", data.kind);
    const term = data.search.trim().replace(/[,().%_*\\]/g, " ").trim();
    if (term) query = query.or(`name.ilike.%${term}%,model_id.ilike.%${term}%,source.ilike.%${term}%`);
    const { data: rows, error, count } = await query.order("occurred_at", { ascending: false }).order("id").range(data.page * 30, data.page * 30 + 29);
    if (error) throw new Error("历史记录读取失败，请重试");
    return { rows: (rows ?? []) as unknown as ModelHistoryEvent[], count: count ?? 0 };
  });