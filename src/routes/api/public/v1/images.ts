import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const body = z.object({
  model: z.string().min(1).max(100),
  prompt: z.string().trim().min(1).max(8000),
  ratio: z.string().max(40),
  quality: z.enum(["auto", "low", "medium", "high"]).optional(),
  resolution: z.string().max(10),
  n: z.number().int().min(1).max(4).default(1),
  images: z.array(z.string().url().max(2000)).max(10).default([]),
});

export const Route = createFileRoute("/api/public/v1/images")({
  server: {
    handlers: {
      OPTIONS: async () => (await import("@/lib/public-api.server")).preflight(),
      POST: async ({ request }) => {
        const api = await import("@/lib/public-api.server");
        const userId = await api.authenticateApiKey(request);
        if (!userId) return api.apiError("API 密钥无效", 401);
        const parsed = body.safeParse(await request.json().catch(() => null));
        if (!parsed.success) return api.apiError("参数错误：" + parsed.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; "));
        const { images, ...input } = parsed.data;
        try {
          const { generateImages, liveImageModels } = await import("@/lib/image.functions");
          const { IMAGE_MAX_COUNT } = await import("@/lib/image-models");
          if (input.n > IMAGE_MAX_COUNT) return api.apiError(`每次最多 ${IMAGE_MAX_COUNT} 张`);
          const model = (await liveImageModels()).find((m) => m.id === input.model);
          if (!model) throw new Error("该模型暂不可用");
          const files = [];
          for (const url of images) files.push(await api.fetchReferenceImage(url, model.media_limits?.image_max_bytes));
          const result = await generateImages(input, files, userId, true);
          const { imageTaskResponse } = await import("@/lib/public-api-images.server");
          return api.json(await imageTaskResponse(result.id, userId), 201);
        } catch (e) {
          return api.apiError((e as Error).message || "生成失败", /积分不足/.test((e as Error).message) ? 402 : 400);
        }
      },
    },
  },
});
