import { expect, it, vi } from "vitest";
import { imageDimensionsFromBytes, mediaRule, validateCanvasInfo, validateImage, validateImageFile, validateMedia, validateMediaFile } from "@/lib/media-rules";
import { adaptChannelB } from "@/lib/channel-b";

const model = adaptChannelB({ id: "sd-2.5-d3", model: "sd-2.5-d3", name: "D1", price: 1, max_images: 30, max_videos: 10, max_audios: 10, requires_media: 0, allowed_durations: [5], allowed_ratios: ["16:9"], resolutions: ["720p"], media_limits: { video_max_bytes: 94371840, audio_max_bytes: 31457280 } });

it("preserves B's 10 video count and exact live 90MiB model limit", () => {
  expect(mediaRule(model, "video")).toMatchObject({ max: 10, bytes: 90 * 1024 * 1024 });
  expect(() => validateMedia(model, "video", "video/mp4", 90 * 1024 * 1024 + 1)).toThrow("当前模型的参考视频大小请勿超过 90MB");
});

it("does not invent a channel-wide 20MiB audio limit", () => {
  const a = { ...model, source: "A" as const, media_limits: undefined };
  expect(mediaRule(a, "audio").bytes).toBeUndefined();
  expect(() => validateMedia(a, "audio", "audio/wav", 21 * 1024 * 1024)).not.toThrow();
  expect(() => validateMedia(a, "audio", "audio/webm", 100)).toThrow("格式");
});

it("rejects media unsupported by a model", () => {
  expect(() => validateMedia({ ...model, references: { videos: 0 } }, "video", "video/mp4", 100)).toThrow("当前模型不支持参考视频");
});

it("accepts documented B M4A audio and applies its live size limit", () => {
  expect(() => validateMedia(model, "audio", "audio/mp4", 100)).not.toThrow();
  expect(() => validateMedia(model, "audio", "audio/mp4", 30 * 1024 * 1024 + 1)).toThrow("30MB");
});

it("allows an 11MB image when the selected model allows 20MB", () => {
  const twenty = { ...model, media_limits: { image_max_bytes: 20 * 1024 * 1024 } };
  expect(() => validateImage(twenty, "image/png", 11 * 1024 * 1024)).not.toThrow();
  expect(() => validateImage(twenty, "image/png", 20 * 1024 * 1024 + 1)).toThrow("当前模型的参考图大小请勿超过 20MB");
});

it("applies different image limits to two models without a global 10MB rule", () => {
  const eight = { ...model, id: "eight", media_limits: { image_max_bytes: 8 * 1024 * 1024 } };
  const unlimited = { ...model, id: "unlimited", media_limits: undefined };
  expect(() => validateImage(eight, "image/png", 9 * 1024 * 1024)).toThrow("8MB");
  expect(() => validateImage(unlimited, "image/png", 50 * 1024 * 1024)).not.toThrow();
  expect(() => validateImage(undefined, "image/png", 11 * 1024 * 1024)).not.toThrow();
});

it("does not reject a standalone canvas image at 10MB before a model is chosen", () => {
  expect(() => validateCanvasInfo("image", "image/png", 11 * 1024 * 1024)).not.toThrow();
});

it("checks actual image dimensions only when the selected model declares them", async () => {
  const limited = { ...model, media_limits: { image_max_width: 2048 } };
  const file = new File(["image"], "宽图.png", { type: "image/png" });
  await expect(validateImageFile(file, limited, async () => ({ width: 3000, height: 2000 }))).rejects.toThrow("「宽图.png」当前模型的参考图宽度不能超过 2048 像素（当前 3000×2000）");
  const read = vi.fn(async () => ({ width: 3000, height: 2000 }));
  await expect(validateImageFile(file, { ...model, media_limits: undefined }, read)).resolves.toBeUndefined();
  expect(read).not.toHaveBeenCalled();
});

it("reads PNG dimensions for the server-side model check", () => {
  const bytes = new Uint8Array(24);
  bytes.set([0x89, 0x50, 0x4e, 0x47]);
  new DataView(bytes.buffer).setUint32(16, 1920);
  new DataView(bytes.buffer).setUint32(20, 1080);
  expect(imageDimensionsFromBytes(bytes)).toEqual({ width: 1920, height: 1080 });
});

it("enforces an upstream five-second reference-video limit before upload", () => {
  const limited = { ...model, media_limits: { ...model.media_limits, video_max_seconds: 5 } };
  expect(() => validateMedia(limited, "video", "video/mp4", 100, 5)).not.toThrow();
  expect(() => validateMedia(limited, "video", "video/mp4", 100, 5.1)).toThrow("当前模型最多支持 5 秒参考视频");
});

it("does not invent a duration limit when upstream provides none", () => {
  expect(() => validateMedia(model, "video", "video/mp4", 100, 30)).not.toThrow();
});

it("combines filename, measured duration and the five-second rule before upload", async () => {
  const limited = { ...model, media_limits: { ...model.media_limits, video_max_seconds: 5 } };
  const file = new File(["video"], "长视频.mp4", { type: "video/mp4" });
  await expect(validateMediaFile(limited, "video", file, async () => 6)).rejects.toThrow("「长视频.mp4」当前模型最多支持 5 秒参考视频");
});
