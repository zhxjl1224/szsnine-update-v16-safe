export type CanvasView = { x: number; y: number; scale: number };
export type TouchPoint = { x: number; y: number };
export function pinchView(view: CanvasView, start: [TouchPoint, TouchPoint], current: [TouchPoint, TouchPoint]): CanvasView {
  const distance = (p: [TouchPoint, TouchPoint]) => Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y);
  const center = (p: [TouchPoint, TouchPoint]) => ({ x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2 });
  const a = center(start), b = center(current);
  const scale = Math.min(2.5, Math.max(0.2, view.scale * distance(current) / Math.max(1, distance(start))));
  return { scale, x: b.x - (a.x - view.x) * scale / view.scale, y: b.y - (a.y - view.y) * scale / view.scale };
}