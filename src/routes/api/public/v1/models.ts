import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/v1/models")({
  server: {
    handlers: {
      OPTIONS: async () => (await import("@/lib/public-api.server")).preflight(),
      GET: async ({ request }) => {
        const api = await import("@/lib/public-api.server");
        if (!(await api.authenticateApiKey(request))) return api.apiError("API 密钥无效", 401);
        const { fetchModels, getMarkup } = await import("@/lib/app.functions");
        const { liveImageModels } = await import("@/lib/image.functions");
        const { userPrice } = await import("@/lib/pricing");
        const { imagePrice } = await import("@/lib/image-models");
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { markup } = await getMarkup(supabaseAdmin);
        const video: unknown[] = [];
        for (const source of ["A", "B", "C", "D"] as const) {
          const models = await fetchModels(source).catch(() => []);
          for (const m of models) {
            if (!m.available) continue;
            if (source === "C" && m.resolutions?.includes("1K")) continue;
            const resolutions = m.resolutions?.length ? m.resolutions : [""];
            const prices: Record<string, Record<string, number>> = {};
            for (const r of resolutions) {
              prices[r] = {};
              for (const d of m.durations ?? []) { const p = userPrice({ ...m, source }, r, d, markup); if (p != null) prices[r][String(d)] = p; }
            }
            video.push({ channel: source, channel_name: api.CHANNEL_NAME[source], model: m.id, name: m.name, resolutions: m.resolutions, ratios: m.ratios, durations: m.durations, max_reference_images: m.references?.images ?? 0, prompt_required: m.prompt_required !== false, prices });
          }
        }
        const image = (await liveImageModels().catch(() => [])).filter((m) => m.available).map((m) => ({
          model: m.id, name: m.name, resolutions: m.resolutions, ratios: m.ratios,
          prices_per_image: Object.fromEntries(m.resolutions.map((r) => [r, imagePrice(m, r, 1)]).filter(([, p]) => p != null)),
        }));
        return api.json({ video, image });
      },
    },
  },
});
