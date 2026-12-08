// Browser-only: some uploads (for example HEVC/H.265 phone videos) load metadata
// and audio but the browser cannot decode their picture, which leaves a blank player.
// Such files get a small H.264 preview converted locally; the original file is still
// what gets uploaded to the provider.
import { videoThumbnail } from "@/lib/video-thumbnail";
import { clipArguments, clipName } from "@/lib/video-clip";

const CORE = "https://unpkg.com/@ffmpeg/core@0.12.10/dist/esm";

export function canDecodePicture(src: string): Promise<boolean> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    let done = false;
    const finish = (ok: boolean) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      video.removeAttribute("src");
      video.load();
      resolve(ok);
    };
    const timer = setTimeout(() => finish(false), 8000);
    video.muted = true;
    video.preload = "auto";
    video.onloadeddata = () => finish(video.videoWidth > 0 && video.videoHeight > 0);
    video.onloadedmetadata = () => { if (!video.videoWidth) setTimeout(() => finish(video.videoWidth > 0), 800); };
    video.onerror = () => finish(false);
    video.src = src;
    video.load();
  });
}

let loader: Promise<import("@ffmpeg/ffmpeg").FFmpeg> | null = null;
function ffmpeg() {
  loader ??= (async () => {
    const [{ FFmpeg }, { toBlobURL }] = await Promise.all([import("@ffmpeg/ffmpeg"), import("@ffmpeg/util")]);
    const instance = new FFmpeg();
    await instance.load({
      coreURL: await toBlobURL(`${CORE}/ffmpeg-core.js`, "text/javascript"),
      wasmURL: await toBlobURL(`${CORE}/ffmpeg-core.wasm`, "application/wasm"),
    });
    return instance;
  })().catch((error) => { loader = null; throw error; });
  return loader;
}

let operations: Promise<unknown> = Promise.resolve();
function exclusive<T>(work: () => Promise<T>): Promise<T> {
  const result = operations.then(work, work);
  operations = result.catch(() => undefined);
  return result;
}

async function convertPreview(file: File): Promise<string> {
  const ff = await ffmpeg();
  const input = `in-${Date.now()}`;
  const output = `${input}.mp4`;
  await ff.writeFile(input, new Uint8Array(await file.arrayBuffer()));
  try {
    const code = await ff.exec(["-i", input, "-vf", "scale='min(480,iw)':-2", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "30", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", output]);
    if (code !== 0) throw new Error("视频预览转换失败");
    const data = await ff.readFile(output);
    if (typeof data === "string" || !data.length) throw new Error("empty preview");
    return URL.createObjectURL(new Blob([new Uint8Array(data)], { type: "video/mp4" }));
  } finally {
    await ff.deleteFile(input).catch(() => undefined);
    await ff.deleteFile(output).catch(() => undefined);
  }
}

export async function prepareVideoPreview(file: File): Promise<{ preview: string; thumbnail?: string | undefined }> {
  const original = URL.createObjectURL(file);
  if (await canDecodePicture(original)) return { preview: original, thumbnail: await videoThumbnail(original) };
  try {
    const preview = await exclusive(() => convertPreview(file));
    URL.revokeObjectURL(original);
    return { preview, thumbnail: await videoThumbnail(preview) };
  } catch {
    return { preview: original, thumbnail: undefined };
  }
}

export async function createVideoClip(file: File, start: number, end: number): Promise<File> {
  // Re-encode the original, never the downscaled compatibility preview.
  return exclusive(async () => {
    const ff = await ffmpeg();
    const input = `clip-${crypto.randomUUID()}`;
    const output = `${input}.mp4`;
    const args = clipArguments(input, output, start, end);
    try {
      await ff.writeFile(input, new Uint8Array(await file.arrayBuffer()));
      const code = await ff.exec(args);
      if (code !== 0) throw new Error("截取失败，请缩短片段后重试");
      const data = await ff.readFile(output);
      if (typeof data === "string" || !data.length) throw new Error("未生成视频片段");
      return new File([new Uint8Array(data)], clipName(file.name, start, end), { type: "video/mp4" });
    } finally {
      await ff.deleteFile(input).catch(() => undefined);
      await ff.deleteFile(output).catch(() => undefined);
    }
  });
}

/** Burn a PNG overlay (bottom-right) into a video; audio is copied unchanged. */
export async function overlayVideo(video: Blob, overlay: Blob): Promise<Blob> {
  return exclusive(async () => {
    const ff = await ffmpeg();
    const id = `wm-${crypto.randomUUID()}`;
    const input = `${id}.mp4`, mark = `${id}.png`, output = `${id}-out.mp4`;
    try {
      await ff.writeFile(input, new Uint8Array(await video.arrayBuffer()));
      await ff.writeFile(mark, new Uint8Array(await overlay.arrayBuffer()));
      const code = await ff.exec(["-i", input, "-i", mark, "-filter_complex", "[1:v][0:v]scale2ref=w=main_w*0.18:h=ow/mdar[wm][base];[base][wm]overlay=W-w-W*0.03:H-h-H*0.03", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "copy", "-movflags", "+faststart", output]);
      if (code !== 0) throw new Error("添加 AI 标识失败");
      const data = await ff.readFile(output);
      if (typeof data === "string" || !data.length) throw new Error("添加 AI 标识失败");
      return new Blob([new Uint8Array(data)], { type: "video/mp4" });
    } finally {
      for (const f of [input, mark, output]) await ff.deleteFile(f).catch(() => undefined);
    }
  });
}

/** Trim (and optionally center-crop to an aspect ratio) a local video or audio file into a new File. */
export type CropRect = { x: number; y: number; w: number; h: number };
export async function editLocalMedia(file: File, kind: "video" | "audio", start: number, end: number, ratio?: number, rect?: CropRect, suffix = "裁切"): Promise<File> {
  if (!(end > start)) throw new Error("请选择有效的起止时间");
  if (kind === "audio") {
    // Copy the audio track only, preserving quality and avoiding video conversion.
    const { copyAudioClip } = await import("@/lib/audio-edit");
    try {
      const copied = await copyAudioClip(file, start, end, suffix);
      if (copied) return copied;
    } catch (error) {
      if (error instanceof Error && error.message.includes("没有音轨")) throw error;
      // Unsupported containers/codecs retain the existing AAC fallback.
    }
  }
  return exclusive(async () => {
    const ff = await ffmpeg();
    const id = `edit-${crypto.randomUUID()}`;
    const output = `${id}.${kind === "video" ? "mp4" : "m4a"}`;
    const base = file.name.replace(/\.[^.]+$/, "");
    const f = (n: number) => n.toFixed(4);
    const filters = rect ? `crop=trunc(iw*${f(rect.w)}/2)*2:trunc(ih*${f(rect.h)}/2)*2:iw*${f(rect.x)}:ih*${f(rect.y)},setsar=1` : ratio ? `crop='min(iw,ih*${ratio})':'min(ih,iw/${ratio})',scale=trunc(iw/2)*2:trunc(ih/2)*2,setsar=1` : "scale=trunc(iw/2)*2:trunc(ih/2)*2,setsar=1";
    const args = kind === "video"
      ? ["-ss", String(start), "-i", id, "-t", String(end - start), "-map", "0:v:0", "-map", "0:a:0?", "-map_metadata", "-1", "-vf", filters, "-c:v", "libx264", "-preset", "ultrafast", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", output]
      : ["-ss", String(start), "-i", id, "-t", String(end - start), "-vn", "-map_metadata", "-1", "-c:a", "aac", "-b:a", "192k", output];
    try {
      await ff.writeFile(id, new Uint8Array(await file.arrayBuffer()));
      if (await ff.exec(args) !== 0) throw new Error("裁切失败，请重试");
      const data = await ff.readFile(output);
      if (typeof data === "string" || !data.length) throw new Error("裁切失败，请重试");
      return new File([new Uint8Array(data)], `${base}-${suffix}.${kind === "video" ? "mp4" : "m4a"}`, { type: kind === "video" ? "video/mp4" : "audio/mp4" });
    } finally {
      await ff.deleteFile(id).catch(() => undefined);
      await ff.deleteFile(output).catch(() => undefined);
    }
  });
}

/** Convert a downloaded video whose picture the browser cannot decode into a playable H.264 copy. */
export async function convertBlobPreview(blob: Blob, onProgress?: (ratio: number) => void): Promise<Blob> {
  return exclusive(async () => {
    const ff = await ffmpeg();
    const id = `task-${crypto.randomUUID()}`;
    const output = `${id}.mp4`;
    const listener = ({ progress }: { progress: number }) => onProgress?.(Math.max(0, Math.min(1, progress)));
    ff.on("progress", listener);
    try {
      await ff.writeFile(id, new Uint8Array(await blob.arrayBuffer()));
      const code = await ff.exec(["-i", id, "-vf", "scale='min(1280,iw)':-2", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "24", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", output]);
      if (code !== 0) throw new Error("视频预览转换失败");
      const data = await ff.readFile(output);
      if (typeof data === "string" || !data.length) throw new Error("视频预览转换失败");
      return new Blob([new Uint8Array(data)], { type: "video/mp4" });
    } finally {
      ff.off("progress", listener);
      await ff.deleteFile(id).catch(() => undefined);
      await ff.deleteFile(output).catch(() => undefined);
    }
  });
}
