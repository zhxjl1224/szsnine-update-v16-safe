import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { announcementSchema } from "@/lib/announcement";

export const saveAnnouncement = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((value) => announcementSchema.parse(value))
  .handler(async ({ data, context }) => {
    const { data: admin, error: roleError } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (roleError || !admin) throw new Error("无权修改公告");
    await (await import("./admin-guard.server")).assertAdminGuarded(context as any);
    const { data: saved, error } = await context.supabase.from("settings").update({ ...data, updated_at: new Date().toISOString() }).eq("id", 1).select("announcement_text,announcement_enabled").single();
    if (error || !saved) throw new Error("公告保存失败，请重试");
    await context.supabase.from("announcement_history").insert({ content: data.announcement_text, action: data.announcement_enabled ? "publish" : "disable" });
    return saved;
  });