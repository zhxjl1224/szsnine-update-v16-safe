/** Empty nodes are 16:9; decoded output determines the actual frame ratio. */
export function canvasPreviewAspect(width: number, height: number): number {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return 16 / 9;
  return width / height;
}

export const CANVAS_GEN_DEFAULT_HEIGHT = 360 * 9 / 16;

/** A failed delivery can still need refund polling, but is not generating. */
export function canvasVideoState(status: string | null | undefined) {
  const failed = status === "failed" || status === "expired" || status === "delivery_blocked";
  return {
    failed,
    generating: status !== "completed" && !failed,
    needsRefresh: status !== "completed" && status !== "failed" && status !== "expired",
    refundPending: status === "delivery_blocked",
  };
}

/** A canvas submission whose response may be lost (sleep, refresh, network drop). */
export type PendingCanvasTask = { id: string; at: number };
export const PENDING_ROW_GRACE_MS = 3 * 60_000;
export const PENDING_IMAGE_MAX_MS = 20 * 60_000;

/**
 * Shared by every channel: decide what a node does with its pre-assigned task ID.
 * A video row is adopted as soon as it exists (its own polling shows progress/failure);
 * an image row is generated in one request, so it waits until completed or failed.
 */
export function pendingCanvasTask(kind: "image" | "video", row: { status: string } | null, pending: PendingCanvasTask, now = Date.now()): "wait" | "adopt" | "failed" | "drop" {
  if (!row) return now - pending.at < PENDING_ROW_GRACE_MS ? "wait" : "drop";
  if (kind === "video" || row.status === "completed") return "adopt";
  if (row.status === "failed") return "failed";
  return now - pending.at < PENDING_IMAGE_MAX_MS ? "wait" : "drop";
}

/** UUID v4 that also works on plain-http deployments, where crypto.randomUUID is unavailable. */
export function newCanvasTaskId(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6]! & 0x0f) | 0x40;
  b[8] = (b[8]! & 0x3f) | 0x80;
  const h = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
