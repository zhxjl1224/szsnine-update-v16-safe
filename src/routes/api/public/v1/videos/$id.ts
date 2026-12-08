import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/v1/videos/$id")({
  server: {
    handlers: {
      OPTIONS: async () => (await import("@/lib/public-api.server")).preflight(),
      GET: async ({ request, params }) => {
        const api = await import("@/lib/public-api.server");
        const userId = await api.authenticateApiKey(request);
        if (!userId) return api.apiError("API 密钥无效", 401);
        if (!/^[0-9a-f-]{36}$/i.test(params.id)) return api.apiError("任务不存在", 404);
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const read = () => supabaseAdmin.from("generations").select("id,status,progress,error,cost,refunded,created_at,api_source,route_id").eq("id", params.id).eq("user_id", userId).maybeSingle();
        let { data: g } = await read();
        if (!g) return api.apiError("任务不存在", 404);
        if (!["completed", "failed", "expired"].includes(g.status)) {
          const { refreshGenerationsFor } = await import("@/lib/app.functions");
          await refreshGenerationsFor(userId).catch(() => null);
          ({ data: g } = await read());
          if (!g) return api.apiError("任务不存在", 404);
        }
        const { isPastRetention } = await import("@/lib/task-retention");
        let video_url: string | null = null;
        const secret = process.env["VIDEO_ACCESS_SECRET"] || process.env["LOVABLE_API_KEY"];
        if (g.status === "completed" && secret && !isPastRetention(g.status, g.created_at)) {
          const { videoSignature } = await import("@/lib/video-access.server");
          const expires = Date.now() + 30 * 60 * 1000;
          video_url = `${new URL(request.url).origin}/api/public/video/${g.id}?expires=${expires}&signature=${await videoSignature(g.id, expires, secret)}`;
        }
        const status = g.status === "delivery_blocked" ? "failed" : g.status;
        return api.json({ id: g.id, channel: g.api_source, model: g.route_id, status, progress: g.progress, error: g.error, cost: Number(g.cost), refunded: !!g.refunded, created_at: g.created_at, video_url });
      },
    },
  },
});
