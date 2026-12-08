export type SwipePoint = { x: number; y: number };

// Lock vertical intent early so a normal page scroll never opens navigation.
export function navSwipeIntent(start: SwipePoint, current: SwipePoint): "pending" | "cancel" | "open" {
  const dx = current.x - start.x;
  const dy = Math.abs(current.y - start.y);
  if (dy > 24 || (dy > 12 && dy >= Math.abs(dx))) return "cancel";
  if (dx > 12) return "cancel";
  if (dx <= -96 && Math.abs(dx) >= dy * 3) return "open";
  return "pending";
}