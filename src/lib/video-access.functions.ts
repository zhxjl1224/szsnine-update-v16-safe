import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { isPastRetention } from "@/lib/task-retention";

export const getVideoAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    let { data: task } = await context.supabase.from("generations").select("id,status,created_at").eq("id", data.id).eq("user_id", context.userId).maybeSingle();
    if (!task) {
      // Site owner may download any user's task.
      const { data: isAdmin } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
      if (isAdmin === true) {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        ({ data: task } = await supabaseAdmin.from("generations").select("id,status,created_at").eq("id", data.id).maybeSingle());
      }
    }
    if (!task || task.status !== "completed") throw new Error("视频暂不可用");
    if (isPastRetention(task.status, task.created_at)) throw new Error("视频已过期清除");
    const secret = process.env["VIDEO_ACCESS_SECRET"] || process.env["LOVABLE_API_KEY"];
    if (!secret) throw new Error("视频暂不可用");
    const { videoSignature } = await import("@/lib/video-access.server");
    const expires = Date.now() + 30 * 60 * 1000;
    const signature = await videoSignature(task.id, expires, secret);
    return { url: `/api/public/video/${task.id}?expires=${expires}&signature=${signature}` };
  });