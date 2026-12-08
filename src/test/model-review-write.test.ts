import { expect, it } from "vitest";
import { priceFingerprint, reconcileModels, reviewWriteRow, type ReviewRow } from "@/lib/model-review";
import type { QoraModel } from "@/lib/pricing";

const model: QoraModel = { id: "existing", name: "Existing", billing: "generation", prices_credits: { "720p": 70 }, resolutions: ["720p"], ratios: ["16:9"], durations: [5], modes: ["text"], available: true };
const row: ReviewRow = { source: "A", model_id: model.id, name: model.name, billing: model.billing, resolutions: model.resolutions, upstream_prices: model.prices_credits, approved_fingerprint: priceFingerprint(model), latest_fingerprint: priceFingerprint(model), status: "published", site_prices: { "720p": 65 }, change_note: null };

it("writes matching columns for a renamed existing model and a new model, preserving database timestamps", () => {
  const stored = { ...row, created_at: "2026-11-01", priced_at: "2026-11-02" };
  const { changed, visible } = reconcileModels("A", [{ ...model, name: "Renamed" }, { ...model, id: "new" }], [stored]);
  const writes = changed.map((r) => reviewWriteRow(r, "2026-11-16"));
  expect(writes).toHaveLength(2);
  const [existing, added] = writes;
  if (!existing || !added) throw new Error("Expected both review writes");
  expect(Object.keys(existing)).toEqual(Object.keys(added));
  expect(existing).not.toHaveProperty("created_at");
  expect(existing).not.toHaveProperty("priced_at");
  expect(existing.site_prices).toEqual({ "720p": 65 });
  expect(visible.map((m) => m.id)).toEqual(["existing"]);
  expect(added.status).toBe("new");
});

it("still pauses an upstream repriced model instead of returning it as available", () => {
  const { changed, visible } = reconcileModels("A", [{ ...model, prices_credits: { "720p": 80 } }], [row]);
  const repriced = changed[0];
  if (!repriced) throw new Error("Expected a repriced review");
  expect(reviewWriteRow(repriced, "2026-11-16").status).toBe("paused");
  expect(visible).toHaveLength(0);
});