import type { QoraModel } from "./pricing";

export const CHANNEL_D_MODEL_ID = "muse-video";
/** Upstream quotes a flat per-video rate; /v1/models omits prices and durations. */
export const CHANNEL_D_UPSTREAM_PRICE = 42;
export const CHANNEL_D_DURATIONS = [5, 6, 8, 10, 12, 15];
export const CHANNEL_D_REFERENCE_TOTAL = 10;
export type ChannelDModel = { id: string; kind?: string; supported_ratios?: string[]; supported_resolutions?: string[] };

export function channelDModelsFromList(models: ChannelDModel[]): QoraModel[] {
  return models.filter((m) => m.id === CHANNEL_D_MODEL_ID && m.kind === "video").map((m) => {
    const resolutions = m.supported_resolutions?.length ? m.supported_resolutions : ["480p", "720p", "1080p"];
    return {
      id: m.id, model: m.id, source: "D" as const, name: "Muse Video", available: true, billing: "generation" as const,
      prices_credits: Object.fromEntries(resolutions.map((r) => [r, CHANNEL_D_UPSTREAM_PRICE])), resolutions,
      ratios: m.supported_ratios?.length ? m.supported_ratios : ["16:9", "9:16", "1:1"], durations: CHANNEL_D_DURATIONS,
      modes: ["text", "references"], references: { images: CHANNEL_D_REFERENCE_TOTAL, videos: CHANNEL_D_REFERENCE_TOTAL, audio: CHANNEL_D_REFERENCE_TOTAL },
      media_limits: { image_max_bytes: 10 * 1024 * 1024, video_max_bytes: 50 * 1024 * 1024, audio_max_bytes: 20 * 1024 * 1024 },
      prompt_required: true, note: "参考素材（图片、视频、音频）合计不超过 10 个",
    };
  });
}

export function channelDStatus(status: unknown) {
  switch (status) {
    case "queued": case "pending": return "queued";
    case "completed": case "succeeded": return "completed";
    case "failed": case "cancelled": case "canceled": return "failed";
    default: return "processing";
  }
}

export function channelDReferenceCount(refs: { role: string }[]) {
  return refs.length;
}
