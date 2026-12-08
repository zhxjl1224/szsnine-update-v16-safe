import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/v1/balance")({
  server: {
    handlers: {
      OPTIONS: async () => (await import("@/lib/public-api.server")).preflight(),
      GET: async ({ request }) => {
        const api = await import("@/lib/public-api.server");
        const userId = await api.authenticateApiKey(request);
        if (!userId) return api.apiError("API 密钥无效", 401);
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data } = await supabaseAdmin.from("profiles").select("credits").eq("id", userId).maybeSingle();
        return api.json({ credits: Number(data?.credits ?? 0) });
      },
    },
  },
});
