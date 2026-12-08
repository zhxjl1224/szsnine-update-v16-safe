import type { QoraModel } from "./pricing";

export type ChannelBModel = {
  id: string; model: string; name: string; price: number;
  billing_mode?: string; max_images: number; max_videos: number; max_audios: number;
  requires_media: number; allowed_durations: number[]; allowed_ratios: string[];
  resolutions: string[]; resolution_options?: { value: string; price: number }[];
  media_limits?: QoraModel["media_limits"];
};

export function adaptChannelB(m: ChannelBModel): QoraModel {
  const options = m.resolution_options ?? [];
  const resolutions = options.length ? options.map((o) => o.value) : m.resolutions;
  return {
    id: m.id, model: m.model, name: m.name, source: "B", available: true,
    billing: m.billing_mode === "per_second" ? "second" : "generation",
    prices_credits: options.length ? Object.fromEntries(options.map((o) => [o.value, o.price])) : Object.fromEntries((resolutions.length ? resolutions : [""]).map((r) => [r, m.price])),
    resolutions, ratios: m.allowed_ratios, durations: m.allowed_durations,
    modes: [...(m.requires_media ? [] : ["text"]), ...(m.max_images || m.max_videos || m.max_audios ? ["references"] : [])],
    references: { images: m.max_images, videos: m.max_videos, audio: m.max_audios, min_images: 0 },
    requires_media: Boolean(m.requires_media), prompt_limit: 6000, media_limits: m.media_limits,
  };
}

export function channelBStatus(status: string) {
  if (status === "succeeded") return "completed";
  if (["failed", "cancelled", "canceled"].includes(status)) return "failed";
  return "processing";
}

export function definiteRejection(status?: number) {
  return status != null && [400, 401, 402, 404, 410, 413, 415, 422, 429].includes(status);
}