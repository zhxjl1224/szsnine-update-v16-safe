import { CHANNEL_C_MODEL_ID, CHANNEL_C_SITE_PRICE } from "./channel-c";
import { JUNLI_CREDITS_PER_YUAN } from "./junli-credits";

export type QoraModel = {
  id: string;
  source?: "A" | "B" | "C" | "D" | "I";
  requires_media?: boolean;
  media_limits?: {
    video_max_bytes?: number; audio_max_bytes?: number; image_max_bytes?: number;
    video_min_seconds?: number; video_max_seconds?: number;
    audio_min_seconds?: number; audio_max_seconds?: number;
    image_min_width?: number; image_max_width?: number;
    image_min_height?: number; image_max_height?: number;
    image_min_pixels?: number; image_max_pixels?: number;
  } | undefined;
  name: string;
  model?: string;
  available: boolean;
  billing: "second" | "generation";
  prices_credits: Record<string, number>;
  resolutions: string[];
  ratios: string[];
  durations: number[];
  duration_ranges?: Record<string, number[] | { min?: number; max?: number }> | null;
  modes: string[];
  references?: { images?: number; videos?: number; audio?: number; min_images?: number };
  prompt_required?: boolean;
  prompt_limit?: number;
  note?: string;
  specifications_pending?: boolean;
  /** Owner-set site credits per resolution (per second for per-second models, else per video); bypasses markup/conversion. */
  site_prices?: Record<string, number> | null;
};

export const SITE_CREDITS_PER_YUAN = 10;
export const CHANNEL_B_CREDITS_PER_YUAN = 2;
/** Owner-confirmed: channel A (Qora) 1 yuan = 10 upstream credits. Margin preview only. */
export const CHANNEL_A_CREDITS_PER_YUAN = 10;
type PricedModel = Pick<QoraModel, "billing" | "prices_credits" | "source"> & { id?: string; site_prices?: Record<string, number> | null };

/** Raw upstream credits; never rewrite the provider's quoted rates. */
export function baseCost(m: Pick<QoraModel, "billing" | "prices_credits">, resolution: string, duration: number) {
  const unit = m.prices_credits?.[resolution];
  if (typeof unit !== "number" || !Number.isFinite(unit) || unit < 0 || !Number.isFinite(duration) || duration <= 0) return null;
  return m.billing === "generation" ? unit : unit * duration;
}

/** Exact site unit rate for display; round only the final task total. */
export function siteUnitPrice(m: PricedModel, resolution: string, markup: number) {
  if (m.site_prices) { const p = m.site_prices[resolution]; return typeof p === "number" && Number.isFinite(p) && p >= 0 ? p : null; }
  if (m.source === "C" && m.id === CHANNEL_C_MODEL_ID) return resolution === "1080p" ? CHANNEL_C_SITE_PRICE : null;
  const unit = baseCost(m, resolution, 1);
  if (unit == null || !Number.isFinite(markup) || markup <= 0) return null;
  const conversion = m.source === "B" ? SITE_CREDITS_PER_YUAN / CHANNEL_B_CREDITS_PER_YUAN : m.source === "C" || m.source === "D" || m.source === "I" ? SITE_CREDITS_PER_YUAN / JUNLI_CREDITS_PER_YUAN : 1;
  return unit * conversion * markup;
}

/** A keeps original pricing; B and Junli convert their own units. Final total rounds up to 0.1. */
/** Default per-unit site price suggested to the owner (the automatic channel conversion). */
export function autoUnitPrice(m: PricedModel, resolution: string, markup: number) {
  return siteUnitPrice({ ...m, site_prices: null }, resolution, markup);
}

export function userPrice(
  m: PricedModel,
  resolution: string,
  duration: number,
  markup: number,
) {
  const unit = siteUnitPrice(m, resolution, markup);
  if (unit == null || !Number.isFinite(duration) || duration <= 0) return null;
  const total = unit * (m.source === "C" || m.billing === "generation" ? 1 : duration);
  return Math.ceil(total * 10 - 1e-9) / 10;
}

export const TASK_MODE_LABEL: Record<string, string> = {
  text: "文字生成",
  references: "参考图生成",
  first_frame: "首帧图生成",
  first_last_frame: "首尾帧生成",
};

export const STATUS_LABEL: Record<string, string> = {
  submitting: "提交中",
  queued: "排队中",
  submitted: "已提交",
  processing: "生成中",
  completed: "已完成",
  failed: "失败",
  reviewing: "审核中",
  delivery_blocked: "待处理",
  expired: "已过期",
};
