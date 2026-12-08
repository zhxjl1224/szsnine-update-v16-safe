import type { QoraModel } from "./pricing";

export const CHANNEL_C_MODEL_ID = "seedance-2.5-special2";
export const CHANNEL_C_SITE_PRICE = 70;
export const CHANNEL_C_FLASH_ID = "seedance-2.5-flash-cc";
export const CHANNEL_C_IMAGE_IDS = ["gpt-image-2.6-flare", "gpt-image-2.6-sunburst"] as const;
export type ChannelCModel = { id: string; name: string; capability: string; available: boolean; description?: string };

// This API exposes only identity and a prose description, not price tiers.
// Only the explicitly requested and verified route is supported.
export function channelCModelsFromList(models: ChannelCModel[]): QoraModel[] {
  return models.filter((m) => [CHANNEL_C_MODEL_ID, CHANNEL_C_FLASH_ID].includes(m.id) && m.capability === "video").map((m) => ({
    id: m.id, model: m.id, source: "C", name: m.name, available: m.available,
    billing: "generation", prices_credits: m.id === CHANNEL_C_FLASH_ID ? { "720p": 250 } : {}, resolutions: [m.id === CHANNEL_C_FLASH_ID ? "720p" : "1080p"],
    ratios: ["16:9", "9:16", "1:1"], durations: Array.from({ length: m.id === CHANNEL_C_FLASH_ID ? 27 : 26 }, (_, i) => i + (m.id === CHANNEL_C_FLASH_ID ? 4 : 5)),
    modes: ["text", "references"], references: { images: m.id === CHANNEL_C_FLASH_ID ? 10 : 9, videos: 0, audio: m.id === CHANNEL_C_FLASH_ID ? 5 : 3 },
    media_limits: { image_max_bytes: 10 * 1024 * 1024, audio_max_bytes: 20 * 1024 * 1024 },
    prompt_required: true, ...(m.description ? { note: m.description } : {}),
  }));
}

export function channelCImageModelsFromList(models: ChannelCModel[]): QoraModel[] {
  return models.filter((m) => CHANNEL_C_IMAGE_IDS.some((id) => id === m.id) && m.capability === "image").map((m) => ({
    id: m.id, model: m.id, source: "C", name: m.description?.replace(" 图片生成模型。", "") ?? m.name,
    available: m.available, billing: "generation", prices_credits: { "1K": 3 }, resolutions: ["1K", "2K", "4K"],
    ratios: Object.keys(CHANNEL_C_IMAGE_SIZES), durations: [1], modes: ["text", "references"], references: { images: 10 },
  }));
}

// Verified against the provider's public image-size picker, including 4K square = 2880px.
export const CHANNEL_C_IMAGE_SIZES: Record<string, string[]> = {
  "1:1": ["1024x1024", "2048x2048", "2880x2880"],
  "16:9": ["1824x1024", "2752x1536", "3840x2160"],
  "9:16": ["1024x1824", "1536x2752", "2160x3840"],
  "4:3": ["1360x1024", "2304x1728", "3264x2448"],
  "3:4": ["1024x1360", "1728x2304", "2448x3264"],
  "3:2": ["1536x1024", "2496x1664", "3504x2336"],
  "2:3": ["1024x1536", "1664x2496", "2336x3504"],
  "4:5": ["1024x1280", "1792x2240", "2560x3200"],
  "5:4": ["1280x1024", "2240x1792", "3200x2560"],
  "21:9": ["2048x878", "3136x1344", "3808x1632"],
};
export const CHANNEL_C_IMAGE_QUALITIES = ["auto", "low", "medium", "high"] as const;
export type ChannelCImageQuality = typeof CHANNEL_C_IMAGE_QUALITIES[number];

export function channelCImageParams(ratio: string, resolution = "1K", quality?: string) {
  const tier = ["1K", "2K", "4K"].indexOf(resolution);
  if (tier < 0) throw new Error("清晰度不支持");
  const value = ratio.trim().replace(/×/g, "x").replace(/：/g, ":").replace(/\s/g, "").toLowerCase();
  let size = CHANNEL_C_IMAGE_SIZES[value]?.[tier];
  if (value === "auto") size = "auto";
  if (!size) {
    const match = value.match(/^(\d+)(x|:)(\d+)$/);
    if (!match) throw new Error("请输入比例（如16:9）或尺寸（如1824x1024）");
    const width = Number(match[1]), height = Number(match[3]);
    if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width <= 0 || height <= 0) throw new Error("宽和高必须是正整数");
    if (match[2] === "x") size = `${width}x${height}`;
    else {
      const pixels = [1048576, 4194304, 8294400][tier] ?? 1048576;
      const w = Math.max(16, Math.round(Math.sqrt(pixels * width / height) / 16) * 16);
      const h = Math.max(16, Math.round(Math.sqrt(pixels * height / width) / 16) * 16);
      if (!Number.isSafeInteger(w) || !Number.isSafeInteger(h)) throw new Error("比例数值过大");
      size = `${w}x${h}`;
    }
  }
  if (quality !== undefined && !CHANNEL_C_IMAGE_QUALITIES.some((q) => q === quality)) throw new Error("图片质量不支持");
  return { size, ...(quality ? { quality } : {}) };
}

export function channelCStatus(status: unknown) {
  switch (status) {
    case "queued": return "queued";
    case "in_progress": return "processing";
    case "completed": return "completed";
    case "failed": case "cancelled": case "canceled": case "expired": return "failed";
    default: return "processing";
  }
}

export function channelCSize(resolution: string, ratio: string) {
  if (resolution !== "1080p" && resolution !== "720p") throw new Error("清晰度不支持");
  const sizes: Record<string, string> = resolution === "720p" ? { "16:9": "1280x720", "9:16": "720x1280", "1:1": "720x720" } : { "16:9": "1920x1080", "9:16": "1080x1920", "1:1": "1080x1080" };
  const size = sizes[ratio];
  if (!size) throw new Error("画面比例不支持");
  return size;
}