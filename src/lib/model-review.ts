import type { QoraModel } from "./pricing";

export type ReviewStatus = "published" | "new" | "paused";
export type ReviewRow = {
  source: string; model_id: string; name: string; billing: string; resolutions: string[];
  upstream_prices: Record<string, number>; approved_fingerprint: string | null; latest_fingerprint: string;
  status: ReviewStatus; site_prices: Record<string, number> | null; change_note: string | null;
};

/** Project only review-owned columns: database timestamps on existing rows must not leak into mixed upserts. */
export function reviewWriteRow(row: ReviewRow, updatedAt: string) {
  return {
    source: row.source, model_id: row.model_id, name: row.name, billing: row.billing,
    resolutions: row.resolutions, upstream_prices: row.upstream_prices,
    approved_fingerprint: row.approved_fingerprint, latest_fingerprint: row.latest_fingerprint,
    status: row.status, site_prices: row.site_prices, change_note: row.change_note,
    updated_at: updatedAt,
  };
}

/** Identity is the model ID; only billing mode and upstream rates count as a price change (renames do not). */
export function priceFingerprint(m: Pick<QoraModel, "billing" | "prices_credits">) {
  const prices = Object.keys(m.prices_credits ?? {}).sort().map((k) => [k, m.prices_credits[k]]);
  return JSON.stringify([m.billing, prices]);
}

/**
 * Compare live upstream models with stored reviews.
 * First sight of a source adopts everything as published (keeps current site behaviour);
 * afterwards new IDs wait for owner confirmation and price changes pause the model.
 */
export function reconcileModels(source: string, models: QoraModel[], rows: ReviewRow[], adoptFirstRun = true) {
  const byId = new Map(rows.map((r) => [r.model_id, r]));
  const firstRun = adoptFirstRun && rows.length === 0;
  const changed: ReviewRow[] = [];
  const visible: QoraModel[] = [];
  for (const m of models) {
    const fp = priceFingerprint(m);
    const prev = byId.get(m.id);
    let row: ReviewRow;
    if (!prev) {
      row = { source, model_id: m.id, name: m.name, billing: m.billing, resolutions: m.resolutions, upstream_prices: m.prices_credits ?? {},
        approved_fingerprint: firstRun ? fp : null, latest_fingerprint: fp, status: firstRun ? "published" : "new", site_prices: null,
        change_note: firstRun ? null : "上游新增模型" };
      changed.push(row);
    } else {
      row = { ...prev };
      let dirty = prev.name !== m.name || prev.latest_fingerprint !== fp || JSON.stringify(prev.resolutions) !== JSON.stringify(m.resolutions);
      row.name = m.name; row.billing = m.billing; row.resolutions = m.resolutions; row.upstream_prices = m.prices_credits ?? {}; row.latest_fingerprint = fp;
      if (prev.status === "published" && prev.approved_fingerprint !== fp) { row.status = "paused"; row.change_note = "上游价格已调整"; dirty = true; }
      if (dirty) changed.push(row);
    }
    if (row.status === "published") visible.push(row.site_prices ? { ...m, site_prices: row.site_prices } : m);
  }
  return { changed, visible };
}
