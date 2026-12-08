import { describe, expect, it } from "vitest";
import { baseCost, SITE_CREDITS_PER_YUAN, siteUnitPrice, userPrice } from "@/lib/pricing";

describe("userPrice", () => {
  it("per-video models charge the flat price times markup", () => {
    expect(userPrice({ billing: "generation", prices_credits: { "720p": 70 } }, "720p", 15, 1.5)).toBe(105);
  });
  it("per-second models multiply by duration then markup", () => {
    expect(userPrice({ billing: "second", prices_credits: { "480p": 3.2 } }, "480p", 5, 1)).toBe(16);
  });
  it("rounds up to one decimal", () => {
    expect(userPrice({ billing: "second", prices_credits: { "720p": 0.9 } }, "720p", 7, 1.3)).toBe(8.2);
  });
  it("returns null for unsupported resolution", () => {
    expect(userPrice({ billing: "second", prices_credits: { "720p": 1 } }, "1080p", 5, 1)).toBeNull();
  });
  it("10 yuan buys exactly 100 site credits", () => {
    expect(10 * SITE_CREDITS_PER_YUAN).toBe(100);
  });
  it("A's original 100-credit quote remains 100 site credits", () => {
    expect(userPrice({ source: "A", billing: "generation", prices_credits: { "720p": 100 } }, "720p", 5, 1)).toBe(100);
  });
  it("B's 2 upstream credits equal 10 site credits", () => {
    expect(userPrice({ source: "B", billing: "generation", prices_credits: { "720p": 2 } }, "720p", 5, 1)).toBe(10);
  });
  it("A keeps its 70-credit quote while B's 14-credit quote converts to 70", () => {
    expect(userPrice({ source: "A", billing: "generation", prices_credits: { "720p": 70 } }, "720p", 5, 1)).toBe(70);
    expect(userPrice({ source: "B", billing: "generation", prices_credits: { "720p": 14 } }, "720p", 5, 1)).toBe(70);
  });
  it("preserves B upstream quote and multiplies duration before final rounding", () => {
    const m = { source: "B" as const, billing: "second" as const, prices_credits: { "720p": 0.014 } };
    expect(baseCost(m, "720p", 5)).toBeCloseTo(0.07);
    expect(siteUnitPrice(m, "720p", 1)).toBeCloseTo(0.07);
    expect(userPrice(m, "720p", 5, 1)).toBe(0.4);
    expect(m.prices_credits["720p"]).toBe(0.014);
  });
  it("applies markup after B conversion", () => {
    expect(userPrice({ source: "B", billing: "generation", prices_credits: { "720p": 14 } }, "720p", 5, 1.2)).toBe(84);
  });
  it("rejects invalid upstream rates and markup instead of charging", () => {
    expect(userPrice({ source: "B", billing: "generation", prices_credits: { "720p": NaN } }, "720p", 5, 1)).toBeNull();
    expect(userPrice({ source: "B", billing: "generation", prices_credits: { "720p": -2 } }, "720p", 5, 1)).toBeNull();
    expect(userPrice({ source: "B", billing: "generation", prices_credits: { "720p": 2 } }, "720p", 5, Infinity)).toBeNull();
  });
});

import { reconcileModels, priceFingerprint, type ReviewRow } from "@/lib/model-review";
describe("owner model pricing review", () => {
  const m = (id: string, price: number, name = id) => ({ id, name, source: "B" as const, available: true, billing: "generation" as const, prices_credits: { "720p": price }, resolutions: ["720p"], ratios: [], durations: [5], modes: [] });
  const row = (id: string, price: number, extra: Partial<ReviewRow> = {}): ReviewRow => ({ source: "B", model_id: id, name: id, billing: "generation", resolutions: ["720p"], upstream_prices: { "720p": price }, approved_fingerprint: priceFingerprint(m(id, price)), latest_fingerprint: priceFingerprint(m(id, price)), status: "published", site_prices: null, change_note: null, ...extra });
  it("owner price overrides markup and conversion", () => {
    expect(userPrice({ source: "B", billing: "generation", prices_credits: { "720p": 14 }, site_prices: { "720p": 55 } }, "720p", 5, 2)).toBe(55);
    expect(userPrice({ source: "A", billing: "second", prices_credits: { "720p": 9 }, site_prices: { "720p": 3 } }, "720p", 5, 2)).toBe(15);
  });
  it("hides a newly added upstream model until confirmed", () => {
    const r = reconcileModels("B", [m("old", 10), m("new", 10)], [row("old", 10)]);
    expect(r.visible.map((x) => x.id)).toEqual(["old"]);
    expect(r.changed[0]).toMatchObject({ model_id: "new", status: "new" });
  });
  it("pauses a model whose upstream price changed", () => {
    const r = reconcileModels("B", [m("old", 12)], [row("old", 10)]);
    expect(r.visible).toEqual([]);
    expect(r.changed[0]?.status).toBe("paused");
  });
  it("a rename alone is not a new model or price change", () => {
    const r = reconcileModels("B", [m("old", 10, "新名字")], [row("old", 10)]);
    expect(r.visible.map((x) => x.name)).toEqual(["新名字"]);
    expect(r.changed[0]?.status).toBe("published");
  });
  it("first sight of a channel keeps existing models published", () => {
    expect(reconcileModels("B", [m("a", 1)], []).visible).toHaveLength(1);
  });
});
