import type { QoraModel } from "./pricing";
import { CHANNEL_C_IMAGE_IDS } from "./channel-c";

export type ImageKeyGroup = 1 | 2 | "C";
type Spec = { id: string; name: string; key: ImageKeyGroup; upstream: number; ratios: string[] };
const R14 = ["1:1", "16:9", "9:16", "4:3", "3:4", "3:2", "2:3", "4:5", "5:4", "21:9", "4:1", "1:4", "8:1", "1:8"];

/** Upstream catalog rates (credits per image) from the provider's model directory. Live /v1/models decides availability. */
export const IMAGE_SPECS: Spec[] = [
  { id: "nano-banana-2", name: "Nano Banana 2", key: 1, upstream: 9, ratios: R14 },
  { id: "nano-banana-pro", name: "Nano Banana Pro", key: 1, upstream: 12, ratios: R14 },
  { id: "gemini-nano-banana-2.1", name: "Nano Banana 2.1", key: 1, upstream: 12, ratios: ["1:1", "16:9", "9:16", "3:2", "3:4", "21:9", "3:1", "1:4", "8:1", "1:8"] },
  { id: "gpt-image-2-all", name: "GPT Image 2", key: 2, upstream: 13, ratios: ["1:1", "16:9", "9:16", "3:2", "4:3", "3:4", "2:3"] },
  { id: "gpt-image-2.5-flare-all", name: "GPT Image 2.5 Flare", key: 2, upstream: 13, ratios: ["1:1", "16:9", "9:16", "4:3", "3:2", "21:9", "3:4", "2:3"] },
  { id: "gpt-image-2.5-sunburst-all", name: "GPT Image 2.5 Sunburst", key: 2, upstream: 15, ratios: ["1:1", "16:9", "9:16", "3:2", "4:3", "3:4", "2:3"] },
  { id: "gpt-image-2.6-flare-all", name: "GPT Image 2.6 Flare", key: 2, upstream: 13, ratios: ["1:1", "16:9", "9:16", "4:3", "3:2", "21:9", "3:1", "4:1", "8:1", "4:5", "3:4", "2:3", "1:3", "5:4"] },
  { id: "gpt-image-2.6-sunburst-all", name: "GPT Image 2.6 Sunburst", key: 2, upstream: 15, ratios: ["1:1", "16:9", "9:16", "3:2", "4:3", "5:4", "21:9", "3:1", "4:1", "4:5", "3:4", "2:3", "1:3"] },
];
export const IMAGE_RESOLUTIONS = ["1K", "2K", "4K"];
export const IMAGE_MAX_REFERENCES = 10;
export const IMAGE_MAX_COUNT = 4;

export function imageKeyGroup(modelId: string) {
  if (CHANNEL_C_IMAGE_IDS.some((id) => id === modelId)) return "C" as const;
  return IMAGE_SPECS.find((s) => s.id === modelId)?.key;
}

export function imageModelsFromLive(liveIds: Set<string>): QoraModel[] {
  return IMAGE_SPECS.filter((s) => liveIds.has(s.id)).map((s) => ({
    id: s.id, model: s.id, source: "I" as const, name: s.name, available: true, billing: "generation" as const,
    prices_credits: Object.fromEntries(IMAGE_RESOLUTIONS.map((r) => [r, s.upstream])), resolutions: IMAGE_RESOLUTIONS,
    ratios: s.ratios, durations: [1], modes: ["text", "references"], references: { images: IMAGE_MAX_REFERENCES },
  }));
}

/** Owner price per image × count; null until the owner publishes a price. */
export function imagePrice(model: Pick<QoraModel, "site_prices">, resolution: string, count: number) {
  const unit = model.site_prices?.[resolution];
  if (typeof unit !== "number" || !Number.isFinite(unit) || unit < 0) return null;
  if (!Number.isInteger(count) || count < 1 || count > IMAGE_MAX_COUNT) return null;
  return Math.ceil(unit * count * 10 - 1e-9) / 10;
}

/** Refund share for images the provider did not deliver. */
export function imageRefund(cost: number, requested: number, delivered: number) {
  if (requested <= 0 || delivered >= requested) return 0;
  return Math.round((cost * (requested - Math.max(0, delivered))) / requested * 10) / 10;
}

export const IMAGE_GROUPS: { key: ImageKeyGroup; label: string }[] = [
  { key: 1, label: "Nano Banana" },
  { key: 2, label: "GPT 图片" },
  { key: "C", label: "渠道C" },
];

/** Admin-facing route label matching the image page's series and line choices. */
export function imageRouteLabel(modelId: string) {
  const group = imageKeyGroup(modelId);
  if (!group) return "未知线路";
  return `${group === 1 ? "Nano Banana" : "GPT 图片"} · ${group === "C" ? "线路1" : "线路2"}`;
}
