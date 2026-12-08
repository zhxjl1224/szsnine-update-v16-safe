import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const body = z.object({
  channel: z.enum(["A", "B", "C", "D"]),
  model: z.string().min(1).max(40),
  prompt: z.string().max(15000).default(""),
  duration: z.number().int().min(1).max(60),
  resolution: z.string().max(20).default(""),
  ratio: z.string().max(10),
  images: z.array(z.string().url().max(2000)).max(10).default([]),
});

export const Route = createFileRoute("/api/public/v1/videos")({
  server: {
    handlers: {
      OPTIONS: async () => (await import("@/lib/public-api.server")).preflight(),
      POST: async ({ request }) => {
        const api = await import("@/lib/public-api.server");
        const userId = await api.authenticateApiKey(request);
        if (!userId) return api.apiError("API 密钥无效", 401);
        const parsed = body.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return api.apiError("参数错误：" + parsed.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; "));
        const input = parsed.data;
        try {
          const { fetchModels, submitVideo, storeImageReference } = await import("@/lib/app.functions");
          const model = (await fetchModels(input.channel)).find((m) => m.id === input.model);
          if (!model || !model.available) throw new Error("该模型暂不可用");
          const references: { id: string; role: "reference_image" }[] = [];
          for (const url of input.images) {
            const file = await api.fetchReferenceImage(url, model.media_limits?.image_max_bytes);
            const id = await storeImageReference(input.channel, new Uint8Array(await file.arrayBuffer()), file.type, file.name, userId, model);
            references.push({ id, role: "reference_image" });
          }
          const { id } = await submitVideo({
            route_id: input.model, source: input.channel, prompt: input.prompt, duration: input.duration,
            resolution: input.resolution, ratio: input.ratio, task_mode: references.length ? "references" : "text",
            references, videos: [], audios: [],
          }, userId, true);
          return api.json({ id, status: "submitting" }, 201);
        } catch (e) {
          return api.apiError((e as Error).message || "提交失败", /积分不足/.test((e as Error).message) ? 402 : 400);
        }
      },
    },
  },
});
