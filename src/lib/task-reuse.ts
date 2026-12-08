import { z } from "zod";

export const snapshotSchema = z.object({
  channel: z.enum(["A", "B", "C", "D"]), routeId: z.string().max(200), mode: z.string().max(40),
  resolution: z.string().max(20), duration: z.number(), ratio: z.string().max(10),
  prompt: z.string().max(15000), doc: z.any().nullable(),
  media: z.array(z.object({
    id: z.string().max(200), name: z.string().max(200), kind: z.enum(["image", "video", "audio"]),
    role: z.string().max(40), thumbnail: z.string().max(1_000_000).optional(),
    storagePath: z.string().max(300), previewPath: z.string().max(300), mime: z.string().max(100),
  })).max(60),
});

export function validateSnapshotOwnership(snapshot: z.infer<typeof snapshotSchema>, userId: string) {
  for (const media of snapshot.media) {
    for (const path of [media.storagePath, media.previewPath]) {
      if (!path.startsWith(`${userId}/`) || path.includes("..")) throw new Error("参考素材不属于当前账号");
    }
  }
  if (JSON.stringify(snapshot).length > 2_000_000) throw new Error("任务素材记录过大");
}

/** Preserve the provider's wording; redact credentials, not brands or ordinary URLs. */
export function providerFailure(value: unknown): string {
  const message = typeof value === "string" ? value : value && typeof value === "object" && "message" in value ? String(value.message) : "生成失败";
  return message
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [已隐藏]")
    .replace(/\b(?:sk-|sb_secret_)[A-Za-z0-9_-]+/g, "[已隐藏]")
    .replace(/((?:api[_-]?key|access[_-]?token|refresh[_-]?token|secret|password|signature|x-amz-signature|x-oss-signature)["']?\s*[:=]\s*["']?)[^\s&"',}]+/gi, "$1[已隐藏]")
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, "[已隐藏]");
}