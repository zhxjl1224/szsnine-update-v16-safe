import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/download")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const { serveImageDownload } = await import("@/lib/image-download.server");
        return serveImageDownload(request);
      },
    },
  },
});