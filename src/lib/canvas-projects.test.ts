import { describe, expect, it } from "vitest";
import { projectPreviewSource, type CanvasProject } from "./canvas-projects";

describe("projectPreviewSource", () => {
  it("uses the first uploaded image, not generated output or later images", () => {
    const first = new Blob(["first image"], { type: "image/png" });
    const p: CanvasProject = { id: "p", name: "project", updatedAt: 0, edges: [], view: { x: 0, y: 0, scale: 1 }, outputs: { g: { kind: "image", url: "generated.png" } }, nodes: [
      { id: "v", type: "media", kind: "video", x: 0, y: 0, name: "video", url: "video.mp4" },
      { id: "a", type: "media", kind: "image", x: 900, y: 0, name: "first", blob: first },
      { id: "b", type: "media", kind: "image", x: 0, y: 0, name: "second", url: "second.png" },
    ] };
    expect(projectPreviewSource(p)).toBe(first);
  });
});