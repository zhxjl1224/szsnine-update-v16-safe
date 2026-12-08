/** Adjust by a valid custom amount without negative prices. */
export function stepPrice(value: string, direction: 1 | -1, amount = 1) {
  if (!Number.isFinite(amount) || amount <= 0) return value;
  const parsed = Number(value);
  const current = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  return String(Math.max(0, Math.round((current + direction * amount) * 1e8) / 1e8));
}