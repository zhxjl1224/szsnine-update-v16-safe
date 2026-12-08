import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/v1/images/$id")({
  server: {
    handlers: {
      OPTIONS: async () => (await import("@/lib/public-api.server")).preflight(),
      GET: async ({ request, params }) => {
        const api = await import("@/lib/public-api.server");
        const userId = await api.authenticateApiKey(request);
        if (!userId) return api.apiError("API 密钥无效", 401);
        if (!/^[0-9a-f-]{36}$/i.test(params.id)) return api.apiError("任务不存在", 404);
        const { imageTaskResponse } = await import("@/lib/public-api-images.server");
        const task = await imageTaskResponse(params.id, userId);
        return task ? api.json(task) : api.apiError("任务不存在", 404);
      },
    },
  },
});
