import { describe, expect, it } from "vitest";
import { providerFailure, snapshotSchema, validateSnapshotOwnership } from "@/lib/task-reuse";
import { remapDoc } from "@/lib/task-snapshots";

describe("task reuse rules", () => {
  it("preserves the upstream failure reason exactly", () => {
    const reason = "Onioncreate：参考视频超过时长限制，请使用 10 秒以内的视频。https://example.com/help";
    expect(providerFailure(reason)).toBe(reason);
  });
  it("does not reveal credentials in upstream reasons", () => {
    expect(providerFailure("失败 api_key=sk-private123 Bearer secret123")).toBe("失败 api_key=[已隐藏] Bearer [已隐藏]");
  });
  it("retains the full filename and repoints @ chips to newly uploaded media", () => {
    const doc = { type: "reference", attrs: { id: "old", name: "原始视频.mp4", preview: "blob:old" } };
    expect(remapDoc(doc, new Map([["old", { id: "new", preview: "blob:new", thumbnail: "frame" }]])).attrs).toEqual({ id: "new", name: "原始视频.mp4", preview: "blob:new", thumbnail: "frame" });
  });
  it("only accepts original and playable preview files owned by the account", () => {
    const snapshot = snapshotSchema.parse({ channel: "A", routeId: "test", mode: "references", resolution: "720p", duration: 5, ratio: "16:9", prompt: "@图片.png", doc: null, media: [{ id: "old", name: "图片.png", kind: "image", role: "reference_image", storagePath: "owner/original", previewPath: "owner/preview", mime: "image/png" }] });
    expect(() => validateSnapshotOwnership(snapshot, "owner")).not.toThrow();
    expect(() => validateSnapshotOwnership(snapshot, "other")).toThrow("参考素材不属于当前账号");
  });
});