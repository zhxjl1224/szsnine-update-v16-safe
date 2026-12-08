import { describe, expect, it } from "vitest";
import { junliBalance, junliYuan } from "@/lib/junli-credits";
import { autoUnitPrice, userPrice } from "@/lib/pricing";
import { imageModelsFromLive, imagePrice, IMAGE_SPECS } from "@/lib/image-models";
import { channelDModelsFromList } from "@/lib/channel-d";

describe("Junli account units", () => {
  it("100 upstream credits equal 1 yuan", () => expect(junliYuan(100)).toBe(1));
  it("1000 upstream credits equal 10 yuan", () => expect(junliYuan(1000)).toBe(10));
  it("uses one available balance, not usage or total", () => expect(junliBalance({ balance: 97, used: 908, total: 1005 })).toEqual({ credits: 97, yuan: 0.97 }));
  it("rejects missing balance instead of showing zero", () => expect(() => junliBalance({ total: 1005 })).toThrow());
  it("Muse's 42 upstream credits become 4.2 site credits for any duration", () => {
    const model = channelDModelsFromList([{ id: "muse-video", kind: "video" }])[0];
    if (!model) throw new Error("Missing Muse model");
    expect(userPrice({ ...model, site_prices: { "720p": 4.2 } }, "720p", 5, 1)).toBe(4.2);
    expect(userPrice({ ...model, site_prices: { "720p": 4.2 } }, "720p", 15, 1)).toBe(4.2);
    expect(model.prices_credits["720p"]).toBe(42);
  });
  const rates = { "nano-banana-2": 0.9, "nano-banana-pro": 1.2, "gemini-nano-banana-2.1": 1.2, "gpt-image-2-all": 1.3, "gpt-image-2.5-flare-all": 1.3, "gpt-image-2.5-sunburst-all": 1.5, "gpt-image-2.6-flare-all": 1.3, "gpt-image-2.6-sunburst-all": 1.5 };
  for (const [id, expected] of Object.entries(rates)) {
    it(`${id} charges ${expected} site credits per image`, () => {
      const model = imageModelsFromLive(new Set([id]))[0];
      if (!model) throw new Error("Missing image model");
      const converted = autoUnitPrice(model, "1K", 1);
      expect(converted).toBeCloseTo(expected);
      const priced = { site_prices: { "1K": expected } };
      expect(imagePrice(priced, "1K", 1)).toBe(expected);
      expect(imagePrice(priced, "1K", 4)).toBe(expected * 4);
      expect(model.prices_credits["1K"]).toBe(IMAGE_SPECS.find(s => s.id === id)?.upstream);
    });
  }
  for (const source of ["D", "I"] as const) {
    it(`${source} converts 1000 upstream credits to 100 site credits`, () => expect(autoUnitPrice({ source, billing: "generation", prices_credits: { p: 1000 } }, "p", 1)).toBe(100));
    it(`${source} preserves owner-set site prices`, () => expect(userPrice({ source, billing: "generation", prices_credits: { p: 1000 }, site_prices: { p: 70 } }, "p", 5, 2)).toBe(70));
  }
});