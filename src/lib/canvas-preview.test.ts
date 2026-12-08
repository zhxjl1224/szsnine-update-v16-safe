import { describe, expect, it } from "vitest";
import { canvasPreviewAspect, CANVAS_GEN_DEFAULT_HEIGHT, canvasVideoState, pendingCanvasTask, PENDING_ROW_GRACE_MS, PENDING_IMAGE_MAX_MS } from "./canvas-preview";
import { channelCStatus } from "./channel-c";

describe("canvas output frame policy", () => {
  it("defaults to a 16:9 landscape frame before output loads", () => {
    expect(canvasPreviewAspect(0, 0)).toBe(16 / 9);
    expect(360 / CANVAS_GEN_DEFAULT_HEIGHT).toBe(16 / 9);
  });
  it("matches landscape output dimensions", () => {
    expect(canvasPreviewAspect(1920, 1080)).toBe(16 / 9);
    expect(canvasPreviewAspect(300, 200)).toBe(3 / 2);
  });
  it("uses a 9:16 frame for 9:16 output", () => {
    expect(canvasPreviewAspect(900, 1600)).toBe(9 / 16);
  });
  it("matches 3:4 and very tall output without a landscape cap", () => {
    expect(canvasPreviewAspect(300, 400)).toBe(3 / 4);
    expect(canvasPreviewAspect(100, 400)).toBe(1 / 4);
  });
});

describe("canvas video failure display and refund polling", () => {
  it("does not show an upstream-failed delivery as generating while refund confirmation continues", () => {
    expect(canvasVideoState("delivery_blocked")).toEqual({ failed: true, generating: false, needsRefresh: true, refundPending: true });
  });
  it.each(["failed", "expired"])("stops generating and polling after %s", (status) => {
    expect(canvasVideoState(status)).toEqual({ failed: true, generating: false, needsRefresh: false, refundPending: false });
  });
  it("continues generation polling for a processing task", () => {
    expect(canvasVideoState("processing")).toEqual({ failed: false, generating: true, needsRefresh: true, refundPending: false });
  });
  it("stops polling when refund confirmation changes the task to failed", () => {
    expect(canvasVideoState("delivery_blocked").needsRefresh).toBe(true);
    expect(canvasVideoState("failed").needsRefresh).toBe(false);
  });
});

describe("interrupted canvas submissions (every channel, image and video)", () => {
  const pending = { id: "11111111-1111-4111-8111-111111111111", at: 1_000 };
  it("keeps waiting briefly for a task row that has not appeared yet", () => {
    expect(pendingCanvasTask("video", null, pending, 1_000 + 10_000)).toBe("wait");
  });
  it("drops a submission whose task was never created", () => {
    expect(pendingCanvasTask("image", null, pending, 1_000 + PENDING_ROW_GRACE_MS)).toBe("drop");
  });
  it("adopts a video task as soon as it exists so its own status shows", () => {
    expect(pendingCanvasTask("video", { status: "submitting" }, pending, 2_000)).toBe("adopt");
  });
  it("waits for an image still generating, then shows its result or failure", () => {
    expect(pendingCanvasTask("image", { status: "processing" }, pending, 2_000)).toBe("wait");
    expect(pendingCanvasTask("image", { status: "completed" }, pending, 2_000)).toBe("adopt");
    expect(pendingCanvasTask("image", { status: "failed" }, pending, 2_000)).toBe("failed");
    expect(pendingCanvasTask("image", { status: "processing" }, pending, 1_000 + PENDING_IMAGE_MAX_MS)).toBe("drop");
  });
  it.each(["cancelled", "canceled", "expired", "failed"])("treats a channel C %s task as failed", (status) => {
    expect(channelCStatus(status)).toBe("failed");
  });
});
