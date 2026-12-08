import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

// Deletes uploaded references and generated images older than the 48-hour task retention.
export const Route = createFileRoute("/api/public/jobs/purge-media")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data, error } = await supabaseAdmin.rpc("expired_media_objects", { _hours: 48, _limit: 500 });
        if (error) return Response.json({ success: false }, { status: 500 });
        const byBucket = new Map<string, string[]>();
        for (const row of data ?? []) byBucket.set(row.bucket_id, [...(byBucket.get(row.bucket_id) ?? []), row.name]);
        let removed = 0;
        for (const [bucket, names] of byBucket) {
          const { data: done } = await supabaseAdmin.storage.from(bucket).remove(names);
          removed += done?.length ?? 0;
        }
        const obs = await import("@/lib/obs-storage.server");
        if (obs.obsEnabled()) {
          for (const folder of ["video-cache/", "image-results/"]) removed += await obs.obsPurgeOlderThan(folder, 48).catch(() => 0);
        }
        return Response.json({ success: true, removed });
      },
    },
  },
});
