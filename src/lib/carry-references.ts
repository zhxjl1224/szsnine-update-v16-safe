import type { QoraModel } from "./pricing";
import { validateMedia, mediaRule, type MediaKind } from "./media-rules";

type Item = { id: string; original?: File | undefined };

/** Decide which uploaded references survive a model/channel switch, and which generation mode to use. */
export function planCarry<I extends Item, M extends Item>(model: QoraModel, previousMode: string, images: I[], videos: M[], audios: M[]) {
  const modes = model.modes.length ? model.modes : ["text"];
  const imgs = images.filter((i) => i.original);
  let mode = modes[0] ?? "text";
  if (videos.length || audios.length || imgs.length > 2) {
    if (modes.includes("references")) mode = "references";
    else if (imgs.length && modes.includes("first_last_frame")) mode = "first_last_frame";
    else if (imgs.length && modes.includes("first_frame")) mode = "first_frame";
  } else if (imgs.length) {
    const fit = (m: string) => m === "references" ? (model.references?.images ?? 0) >= 1 : m === "first_frame" || m === "first_last_frame";
    if (previousMode !== "text" && modes.includes(previousMode) && fit(previousMode)) mode = previousMode;
    else if (modes.includes("references") && fit("references")) mode = "references";
    else if (imgs.length === 2 && modes.includes("first_last_frame")) mode = "first_last_frame";
    else if (modes.includes("first_frame")) mode = "first_frame";
    else if (modes.includes("first_last_frame")) mode = "first_last_frame";
  }
  const maxImages = mode === "text" ? 0 : mode === "first_frame" ? 1 : mode === "first_last_frame" ? 2 : model.references?.images ?? 0;
  const keepMedia = (list: M[], kind: MediaKind) => {
    if (mode !== "references") return [];
    return list.filter((f) => {
      if (!f.original) return false;
      const type = f.original.type === "audio/x-wav" ? "audio/wav" : f.original.type;
      try { validateMedia(model, kind, type, f.original.size); return true; } catch { return false; }
    }).slice(0, mediaRule(model, kind).max);
  };
  const keep = { images: imgs.slice(0, maxImages), videos: keepMedia(videos, "video"), audios: keepMedia(audios, "audio") };
  const kept = new Set([...keep.images, ...keep.videos, ...keep.audios].map((i) => i.id));
  const dropped = [...images, ...videos, ...audios].filter((i) => !kept.has(i.id));
  return { mode, keep, dropped };
}
