import type { QoraModel } from "./pricing";

export type MediaKind = "video" | "audio";
export type ReferenceKind = MediaKind | "image";
export const IMAGE_FORMATS = ["image/png", "image/jpeg", "image/webp"];
export const MEDIA_FORMATS: Record<"A" | "B" | "C" | "D" | "I", Record<MediaKind, string[]>> = {
  A: { video: ["video/mp4", "video/webm"], audio: ["audio/mpeg", "audio/wav"] },
  B: { video: ["video/mp4", "video/webm"], audio: ["audio/mpeg", "audio/mp4", "audio/wav", "audio/webm"] },
  C: { video: [], audio: ["audio/mpeg", "audio/wav"] },
  D: { video: ["video/mp4"], audio: ["audio/mpeg", "audio/wav"] },
  I: { video: [], audio: [] },
};

const CANVAS_FORMATS: Record<ReferenceKind, string[]> = {
  image: IMAGE_FORMATS,
  video: ["video/mp4", "video/quicktime", "video/webm"],
  audio: ["audio/mpeg", "audio/wav", "audio/x-wav", "audio/mp4", "audio/aac", "audio/webm"],
};

export function normalizedMediaType(type: string) {
  return type === "audio/x-wav" ? "audio/wav" : type;
}

function mb(bytes: number) {
  const value = bytes / 1024 / 1024;
  return `${Number.isInteger(value) ? value : value.toFixed(1)}MB`;
}

function secondsText(seconds: number) {
  return `${Number.isInteger(seconds) ? seconds : seconds.toFixed(1)} 秒`;
}

/** Only limits supplied for this exact model are enforced; channel-wide guesses are forbidden. */
export function mediaRule(model: QoraModel, kind: MediaKind) {
  const source = model.source ?? "A";
  const max = kind === "video" ? model.references?.videos ?? 0 : model.references?.audio ?? 0;
  const bytes = kind === "video" ? model.media_limits?.video_max_bytes : model.media_limits?.audio_max_bytes;
  const minSeconds = kind === "video" ? model.media_limits?.video_min_seconds : model.media_limits?.audio_min_seconds;
  const maxSeconds = kind === "video" ? model.media_limits?.video_max_seconds : model.media_limits?.audio_max_seconds;
  const formats = MEDIA_FORMATS[source][kind];
  return { max, bytes, formats, minSeconds, maxSeconds };
}

export function validateMedia(model: QoraModel, kind: MediaKind, type: string, size: number, duration?: number) {
  const rule = mediaRule(model, kind);
  const label = kind === "video" ? "参考视频" : "参考音频";
  if (!rule.max) throw new Error(`当前模型不支持${label}`);
  if (!rule.formats.includes(normalizedMediaType(type))) throw new Error(`当前模型的${label}仅支持 ${rule.formats.map((f) => f.split("/")[1]?.toUpperCase()).join(" / ")} 格式`);
  if (size <= 0) throw new Error(`${label}文件为空，请重新选择`);
  if (rule.bytes !== undefined && size > rule.bytes) throw new Error(`当前模型的${label}大小请勿超过 ${mb(rule.bytes)}`);
  if (duration !== undefined && !Number.isFinite(duration)) throw new Error(`无法读取${label}时长，请转换格式后重试`);
  if (duration !== undefined && rule.minSeconds !== undefined && duration < rule.minSeconds) throw new Error(`当前模型的${label}不能少于 ${secondsText(rule.minSeconds)}`);
  if (duration !== undefined && rule.maxSeconds !== undefined && duration > rule.maxSeconds) throw new Error(`当前模型最多支持 ${secondsText(rule.maxSeconds)}${label}`);
}

export function validateImage(model: QoraModel | undefined, type: string, size: number) {
  if (!IMAGE_FORMATS.includes(type)) throw new Error("参考图仅支持 PNG、JPG、WEBP 格式");
  if (size <= 0) throw new Error("参考图文件为空，请重新选择");
  const bytes = model?.media_limits?.image_max_bytes;
  if (bytes !== undefined && size > bytes) throw new Error(`当前模型的参考图大小请勿超过 ${mb(bytes)}`);
}

export function hasImageDimensionRules(model: QoraModel | undefined) {
  const limits = model?.media_limits;
  return [limits?.image_min_width, limits?.image_max_width, limits?.image_min_height, limits?.image_max_height, limits?.image_min_pixels, limits?.image_max_pixels].some((value) => value !== undefined);
}

export function validateImageDimensions(model: QoraModel | undefined, width: number, height: number) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) throw new Error("无法读取图片分辨率，请转换为 PNG、JPG 或 WEBP 后重试");
  if (!hasImageDimensionRules(model)) return;
  const limits = model?.media_limits;
  const current = `${width}×${height}`;
  if (limits?.image_min_width !== undefined && width < limits.image_min_width) throw new Error(`当前模型的参考图宽度不能少于 ${limits.image_min_width} 像素（当前 ${current}）`);
  if (limits?.image_max_width !== undefined && width > limits.image_max_width) throw new Error(`当前模型的参考图宽度不能超过 ${limits.image_max_width} 像素（当前 ${current}）`);
  if (limits?.image_min_height !== undefined && height < limits.image_min_height) throw new Error(`当前模型的参考图高度不能少于 ${limits.image_min_height} 像素（当前 ${current}）`);
  if (limits?.image_max_height !== undefined && height > limits.image_max_height) throw new Error(`当前模型的参考图高度不能超过 ${limits.image_max_height} 像素（当前 ${current}）`);
  const pixels = width * height;
  if (limits?.image_min_pixels !== undefined && pixels < limits.image_min_pixels) throw new Error(`当前模型的参考图总像素不能少于 ${limits.image_min_pixels}（当前 ${current}）`);
  if (limits?.image_max_pixels !== undefined && pixels > limits.image_max_pixels) throw new Error(`当前模型的参考图总像素不能超过 ${limits.image_max_pixels}（当前 ${current}）`);
}

/** Small dependency-free PNG/JPEG/WebP header reader, usable in the server runtime. */
export function imageDimensionsFromBytes(bytes: Uint8Array): { width: number; height: number } | null {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length >= 24 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    return { width: view.getUint32(16), height: view.getUint32(20) };
  }
  const text = (offset: number, length: number) => String.fromCharCode(...bytes.slice(offset, offset + length));
  if (bytes.length >= 12 && text(0, 4) === "RIFF" && text(8, 4) === "WEBP") {
    const chunk = text(12, 4);
    const u24 = (offset: number) => (bytes[offset] ?? 0) | ((bytes[offset + 1] ?? 0) << 8) | ((bytes[offset + 2] ?? 0) << 16);
    if (chunk === "VP8X" && bytes.length >= 30) return { width: u24(24) + 1, height: u24(27) + 1 };
    if (chunk === "VP8 " && bytes.length >= 30 && bytes[23] === 0x9d && bytes[24] === 0x01 && bytes[25] === 0x2a) return { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff };
    if (chunk === "VP8L" && bytes.length >= 25 && bytes[20] === 0x2f) {
      const bits = view.getUint32(21, true);
      return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
    }
    return null;
  }
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    const frames = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);
    let offset = 2;
    while (offset + 1 < bytes.length) {
      if (bytes[offset] !== 0xff) { offset++; continue; }
      while (bytes[offset] === 0xff) offset++;
      const marker = bytes[offset++];
      if (marker === undefined) break;
      if (marker === 0x01 || marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      if (offset + 2 > bytes.length) break;
      const length = view.getUint16(offset);
      if (length < 2 || offset + length > bytes.length) break;
      if (frames.has(marker) && length >= 7) return { height: view.getUint16(offset + 3), width: view.getUint16(offset + 5) };
      offset += length;
    }
  }
  return null;
}

export function validateImageBytes(model: QoraModel | undefined, type: string, bytes: Uint8Array) {
  validateImage(model, type, bytes.byteLength);
  if (!hasImageDimensionRules(model)) return;
  const dimensions = imageDimensionsFromBytes(bytes);
  if (!dimensions) throw new Error("无法读取图片分辨率，请转换为 PNG、JPG 或 WEBP 后重试");
  validateImageDimensions(model, dimensions.width, dimensions.height);
}

/** Read only image metadata before upload; the object URL is always released. */
export function readImageDimensions(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    const timer = window.setTimeout(() => finish(new Error("读取图片分辨率超时，请转换格式后重试")), 15000);
    const finish = (error?: Error) => {
      window.clearTimeout(timer);
      image.onload = null;
      image.onerror = null;
      URL.revokeObjectURL(url);
      if (error) reject(error);
      else if (image.naturalWidth > 0 && image.naturalHeight > 0) resolve({ width: image.naturalWidth, height: image.naturalHeight });
      else reject(new Error("无法读取图片分辨率，请转换格式后重试"));
    };
    image.onload = () => finish();
    image.onerror = () => finish(new Error("无法读取图片分辨率，请确认文件未损坏并转换为 PNG、JPG 或 WEBP"));
    image.src = url;
  });
}

/** Read only media metadata before upload; the object URL is always released. */
export function readMediaDuration(file: File, kind: MediaKind) {
  return new Promise<number>((resolve, reject) => {
    const label = kind === "video" ? "参考视频" : "参考音频";
    const url = URL.createObjectURL(file);
    const media = document.createElement(kind);
    let timer = 0;
    const done = (error?: Error, duration?: number) => {
      window.clearTimeout(timer);
      media.onloadedmetadata = null;
      media.onerror = null;
      media.removeAttribute("src");
      media.load();
      URL.revokeObjectURL(url);
      if (error) reject(error); else resolve(duration!);
    };
    media.preload = "metadata";
    media.onloadedmetadata = () => {
      const duration = media.duration;
      if (!Number.isFinite(duration) || duration <= 0) done(new Error(`无法读取${label}时长，请转换格式后重试`));
      else done(undefined, duration);
    };
    media.onerror = () => done(new Error(`无法读取${label}时长，请确认文件未损坏并转换为常用格式`));
    media.src = url;
    timer = window.setTimeout(() => done(new Error(`读取${label}时长超时，请转换格式后重试`)), 15000);
  });
}

function namedError(file: File, error: unknown) {
  const reason = error instanceof Error ? error.message : "素材不符合要求";
  return new Error(`「${file.name}」${reason}`);
}

export async function validateMediaFile(model: QoraModel, kind: MediaKind, file: File, readDuration: (file: File, kind: MediaKind) => Promise<number> = readMediaDuration) {
  try {
    const type = normalizedMediaType(file.type);
    validateMedia(model, kind, type, file.size);
    const duration = await readDuration(file, kind);
    validateMedia(model, kind, type, file.size, duration);
  } catch (error) { throw namedError(file, error); }
}

export async function validateImageFile(file: File, model?: QoraModel, readDimensions: (file: File) => Promise<{ width: number; height: number }> = readImageDimensions) {
  try {
    validateImage(model, file.type, file.size);
    if (hasImageDimensionRules(model)) {
      const { width, height } = await readDimensions(file);
      validateImageDimensions(model, width, height);
    }
  } catch (error) { throw namedError(file, error); }
}

/** Standalone canvas staging has no selected model; model rules run when a node uses the file. */
export function validateCanvasInfo(kind: ReferenceKind, type: string, size: number) {
  const normalized = normalizedMediaType(type);
  if (!CANVAS_FORMATS[kind].includes(normalized)) throw new Error(`${kind === "image" ? "参考图" : kind === "video" ? "参考视频" : "参考音频"}格式不支持`);
  if (size <= 0) throw new Error("素材文件为空，请重新选择");
}

export async function validateCanvasFile(file: File, kind: ReferenceKind) {
  try {
    validateCanvasInfo(kind, file.type, file.size);
    if (kind !== "image") await readMediaDuration(file, kind);
  } catch (error) { throw namedError(file, error); }
}

export function canvasFileKind(file: File): ReferenceKind | null {
  const kind = file.type.split("/")[0];
  return kind === "image" || kind === "video" || kind === "audio" ? kind : null;
}
