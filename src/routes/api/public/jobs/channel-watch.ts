import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

// Every few minutes: checks each upstream channel and raises owner-only alerts when one is down or low on balance.
export const Route = createFileRoute("/api/public/jobs/channel-watch")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { runChannelWatch } = await import("@/lib/channel-watch.server");
        const result = await runChannelWatch(supabaseAdmin);
        return Response.json({ success: true, opened: result.opened, resolved: result.resolved });
      },
    },
  },
});
