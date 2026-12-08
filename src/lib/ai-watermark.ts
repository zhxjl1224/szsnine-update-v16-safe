// Browser-only: draws the visible "AI生成" label onto downloaded results.
export const AI_LABEL_TEXT = "AI生成";

function drawLabel(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const size = Math.max(14, Math.round(Math.min(w, h) * 0.045));
  ctx.font = `600 ${size}px sans-serif`;
  const pad = size * 0.5;
  const tw = ctx.measureText(AI_LABEL_TEXT).width;
  const bw = tw + pad * 2, bh = size + pad * 1.2;
  const x = w - bw - w * 0.03, y = h - bh - h * 0.03;
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.beginPath(); ctx.roundRect(x, y, bw, bh, bh / 4); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.textBaseline = "middle";
  ctx.fillText(AI_LABEL_TEXT, x + pad, y + bh / 2);
}

function toBlob(canvas: HTMLCanvasElement, type = "image/png") {
  return new Promise<Blob>((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error("添加 AI 标识失败"))), type, 0.95));
}

export async function watermarkImage(source: Blob): Promise<Blob> {
  const bmp = await createImageBitmap(source);
  const c = document.createElement("canvas");
  c.width = bmp.width; c.height = bmp.height;
  const ctx = c.getContext("2d")!;
  ctx.drawImage(bmp, 0, 0);
  drawLabel(ctx, c.width, c.height);
  return toBlob(c, source.type === "image/jpeg" ? "image/jpeg" : "image/png");
}

/** Transparent PNG containing only the label badge, for video overlay. */
export async function labelBadge(): Promise<Blob> {
  const c = document.createElement("canvas");
  c.width = 400; c.height = 160;
  const ctx = c.getContext("2d")!;
  ctx.font = "600 88px sans-serif";
  const tw = ctx.measureText(AI_LABEL_TEXT).width;
  c.width = Math.ceil(tw + 64); c.height = 140;
  const ctx2 = c.getContext("2d")!;
  ctx2.fillStyle = "rgba(0,0,0,0.45)"; ctx2.beginPath(); ctx2.roundRect(0, 0, c.width, c.height, 28); ctx2.fill();
  ctx2.font = "600 88px sans-serif"; ctx2.fillStyle = "rgba(255,255,255,0.92)"; ctx2.textBaseline = "middle";
  ctx2.fillText(AI_LABEL_TEXT, 32, c.height / 2);
  return toBlob(c);
}

export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
