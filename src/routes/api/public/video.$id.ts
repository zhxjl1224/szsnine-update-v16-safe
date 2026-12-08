import { createFileRoute } from "@tanstack/react-router";
import { isPastRetention, TASK_RETENTION_HOURS } from "@/lib/task-retention";

// One storage copy per video at a time: concurrent first views share the same fill
// instead of each downloading the whole clip from the provider again.
const fills = new Map<string, Promise<boolean>>();

// Only owner-issued, short-lived capabilities can stream finished videos.
export const Route = createFileRoute("/api/public/video/$id")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const disposition = new URL(request.url).searchParams.get("download") === "1" ? { "content-disposition": `attachment; filename="Szsnine-${params.id}.mp4"` } : {};
        if (!/^[0-9a-f-]{36}$/i.test(params.id)) return new Response("Not found", { status: 404 });
        const url = new URL(request.url);
        const secret = process.env["VIDEO_ACCESS_SECRET"] || process.env["LOVABLE_API_KEY"];
        const { validVideoSignature } = await import("@/lib/video-access.server");
        if (!secret || !await validVideoSignature(params.id, Number(url.searchParams.get("expires")), url.searchParams.get("signature") ?? "", secret)) return new Response("Not found", { status: 404 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { data: g } = await supabaseAdmin.from("generations").select("qora_id,video_url,status,api_source,created_at").eq("id", params.id).maybeSingle();
        if (!g || g.status !== "completed" || !g.qora_id) return new Response("Not found", { status: 404 });
        if (isPastRetention(g.status, g.created_at)) return new Response("Not found", { status: 404 });

        // Browsers start and seek video with byte ranges. Forwarding the browser's
        // Range header to the provider lets playback begin immediately instead of
        // waiting for the whole clip to arrive through this proxy. Providers that
        // refuse a range are retried without one, so playback never breaks.
        const range = request.headers.get("range");
        // stream=1 returns the bytes from this site instead of redirecting to storage, so the
        // browser may read them to build a playable preview when it cannot decode the picture.
        const sameOrigin = url.searchParams.get("stream") === "1";
        const ranged = async (call: (init: RequestInit) => Promise<Response>) => {
          try {
            return await call(range ? { headers: { Range: range }, redirect: "follow" } : { redirect: "follow" });
          } catch {
            return await call({ redirect: "follow" });
          }
        };

        // A JSON/HTML error page with status 200 must never be stored or played as a video.
        const isMedia = (r: Response) => !/^(application\/json|text\/)/i.test(r.headers.get("content-type") ?? "");

        const stream = (r: Response) => {
          const headers = new Headers(disposition);
          headers.set("content-type", r.headers.get("content-type") ?? "video/mp4");
          // The URL itself is signed and short lived, so the bytes may be reused.
          // Vary keeps a partial response from being served to a different request.
          headers.set("cache-control", "private, max-age=1800");
          headers.set("vary", "Range");
          for (const name of ["accept-ranges", "content-range", "content-length"]) {
            const value = r.headers.get(name);
            if (value) headers.set(name, value);
          }
          return new Response(r.body, { status: r.status, headers });
        };

        const upstream = async (ranged: (call: (init: RequestInit) => Promise<Response>) => Promise<Response>): Promise<Response> => {
          if (g.api_source === "C") {
            const { channelCRequest } = await import("@/lib/channel-c.server");
            return await ranged((init) => channelCRequest(`/v1/videos/${encodeURIComponent(g.qora_id!)}/content`, init));
          }
          if (g.api_source === "D") {
            const { channelD } = await import("@/lib/channel-d.server");
            const task = await channelD(`/v1/videos/${encodeURIComponent(g.qora_id!)}`).catch(() => null);
            const src = typeof task?.url === "string" && task.url.startsWith("https://") ? task.url : null;
            if (!src) return new Response("视频暂不可用", { status: 410 });
            return await ranged((init) => fetch(src, init));
          }
          if (g.api_source === "B") {
            const { channelBRequest } = await import("@/lib/channel-b.server");
            return await ranged((init) => channelBRequest(`/v1/videos/${encodeURIComponent(g.qora_id!)}/content`, init));
          }
          const { qoraContentUrl, qoraKey } = await import("@/lib/qora.server");
          const content = await ranged((init) => fetch(qoraContentUrl(g.qora_id!), {
            ...init,
            headers: { Authorization: `Bearer ${qoraKey()}`, ...(init.headers as Record<string, string> | undefined) },
          })).catch(() => null);
          if (content && content.ok && isMedia(content)) return content;
          // Some models only expose the finished clip at the direct download address saved when polling.
          const direct = typeof g.video_url === "string" && g.video_url.startsWith("https://") ? g.video_url : null;
          if (direct) {
            const viaDirect = await ranged((init) => fetch(direct, init)).catch(() => null);
            if (viaDirect && viaDirect.ok && isMedia(viaDirect)) return viaDirect;
          }
          return content ?? new Response("视频暂不可用", { status: 502 });
        };

        // Videos within the 48-hour task window use the site's private storage copy:
        // copied once from the provider, then played from storage with native range
        // support. A failed cache fill still falls back to the authenticated proxy.
        if (Date.now() - Date.parse(g.created_at) < TASK_RETENTION_HOURS * 3600_000) {
          const path = `${params.id}.mp4`;
          const obs = await import("@/lib/obs-storage.server");
          if (obs.obsEnabled()) {
            const key = obs.obsKey("video-cache", path);
            const have = !fills.has(key) && await obs.obsExists(key).catch(() => false);
            if (have) {
              if (sameOrigin) return stream(await ranged((init) => fetch(obs.obsPublicUrl(key), init)));
              const location = disposition["content-disposition"] ? await obs.obsDownloadUrl(key, `Szsnine-${params.id}.mp4`) : obs.obsPublicUrl(key);
              return new Response(null, { status: 302, headers: { location, "cache-control": "private, max-age=1500" } });
            }
            // First view: copy to storage in the background and stream this request straight
            // from the provider, so the player never waits (or hits a proxy timeout) for a
            // large clip to finish copying.
            if (!fills.has(key)) {
              const job = (async () => {
                const full = await upstream((call) => call({ redirect: "follow" })).catch(() => null);
                if (!full?.ok || !full.body || !isMedia(full)) return false;
                // Stream large videos straight to OBS when the size is known (no full copy in memory).
                const size = Number(full.headers.get("content-length") || 0);
                return size > 0 && !full.headers.get("content-encoding")
                  ? await obs.obsUpload(key, full.body, "video/mp4", size)
                  : await obs.obsUpload(key, new Uint8Array(await full.arrayBuffer()), "video/mp4");
              })().catch(() => false).finally(() => fills.delete(key));
              fills.set(key, job);
            }
          } else {
          const cache = supabaseAdmin.storage.from("video-cache");
          const signed = async () => (await cache.createSignedUrl(path, 1800, disposition["content-disposition"] ? { download: `Szsnine-${params.id}.mp4` } : undefined)).data?.signedUrl;
          let target = await signed();
          if (!target) {
            const full = await upstream((call) => call({ redirect: "follow" })).catch(() => null);
            if (full?.ok) {
              const bytes = await full.arrayBuffer();
              const { error } = await cache.upload(path, bytes, { contentType: "video/mp4", upsert: true });
              if (!error) target = await signed();
            }
          }
          if (target && sameOrigin) { const cached = target; return stream(await ranged((init) => fetch(cached, init))); }
          if (target) return new Response(null, { status: 302, headers: { location: target, "cache-control": "private, max-age=1500" } });
          }
        }

        const r = await upstream(ranged);
        if (!r.ok || !r.body || !isMedia(r)) return new Response("视频暂不可用", { status: r.status === 410 ? 410 : 502 });
        return stream(r);
      },
    },
  },
});
