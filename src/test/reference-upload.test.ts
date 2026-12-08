import { describe, expect, it } from "vitest";
import { canvasReferenceForm, imageReferenceForm, mediaReferenceForm } from "@/lib/media-upload";

describe("reference upload transport", () => {
  it("sends reference images as FormData files without a base64 field", () => {
    const file = new File(["png-bytes"], "参考图.png", { type: "image/png" });
    const form = imageReferenceForm("A", "model-a", file);
    expect(form.get("file")).toBe(file);
    expect(form.get("source")).toBe("A");
    expect(form.get("route_id")).toBe("model-a");
    expect(form.get("base64")).toBeNull();
    expect(form.get("name")).toBeNull();
  });

  it("uses the same binary FormData transport for canvas media", () => {
    const file = new File(["video-bytes"], "参考视频.mp4", { type: "video/mp4" });
    const form = canvasReferenceForm("video", file);
    expect(form.get("file")).toBe(file);
    expect(form.get("kind")).toBe("video");
    expect(form.get("base64")).toBeNull();
  });

  it("normalizes WAV without converting media to text", () => {
    const file = new File(["wav-bytes"], "参考音频.wav", { type: "audio/x-wav" });
    const form = mediaReferenceForm("B", "model-1", "audio", file);
    expect(form.get("base64")).toBeNull();
    expect((form.get("file") as File).type).toBe("audio/wav");
  });
});
