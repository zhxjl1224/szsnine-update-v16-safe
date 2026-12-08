import { expect, it } from "vitest";
import { channelCModelsFromList, channelCImageModelsFromList, channelCImageParams, channelCSize } from "@/lib/channel-c";
import { autoUnitPrice, userPrice } from "@/lib/pricing";
import { imageKeyGroup } from "@/lib/image-models";

it("maps the requested Flash route to 720p, 4–30 seconds, ten images and five audio references", () => {
  const m = channelCModelsFromList([{ id: "seedance-2.5-flash-cc", name: "Seedance 2.5 Flash", capability: "video", available: true }])[0];
  if (!m) throw new Error("Missing Flash");
  expect(m.resolutions).toEqual(["720p"]);
  expect(m.durations).toEqual(Array.from({ length: 27 }, (_, i) => i + 4));
  expect(m.references).toEqual({ images: 10, videos: 0, audio: 5 });
  expect(m.prices_credits).toEqual({ "720p": 250 });
  expect(userPrice(m, "720p", 4, 1)).toBe(25);
  expect(userPrice(m, "720p", 30, 1)).toBe(25);
  expect(channelCSize("720p", "16:9")).toBe("1280x720");
});

it("keeps the two requested C images separate from Junli and converts three upstream credits to 0.3", () => {
  const models = channelCImageModelsFromList(["gpt-image-2.6-flare", "gpt-image-2.6-sunburst"].map((id) => ({ id, name: id, capability: "image", available: true })));
  expect(models).toHaveLength(2);
  for (const m of models) {
    expect(imageKeyGroup(m.id)).toBe("C");
    expect(m.source).toBe("C");
    expect(m.prices_credits).toEqual({ "1K": 3 });
    expect(autoUnitPrice(m, "1K", 1)).toBeCloseTo(0.3);
  }
  expect(imageKeyGroup("gpt-image-2.6-flare-all")).toBe(2);
  expect(channelCImageParams("16:9")).toEqual({ size: "1824x1024" });
});

it("offers the screenshot's 1K, 2K and 4K without inventing upstream prices", () => {
  const [model] = channelCImageModelsFromList([{ id: "gpt-image-2.6-flare", name: "Flare", capability: "image", available: true }]);
  expect(model?.resolutions).toEqual(["1K", "2K", "4K"]);
  expect(model?.prices_credits).toEqual({ "1K": 3 });
  expect(channelCImageParams("1:1", "4K").size).toBe("2880x2880");
  expect(channelCImageParams("16:9", "2K").size).toBe("2752x1536");
});

it("sends auto, low, medium and high image quality separately from size", () => {
  for (const quality of ["auto", "low", "medium", "high"]) expect(channelCImageParams("1:1", "1K", quality)).toEqual({ size: "1024x1024", quality });
  expect(() => channelCImageParams("1:1", "1K", "invalid")).toThrow();
});

it("passes custom positive pixel dimensions unchanged without guessing provider limits", () => {
  expect(channelCImageParams(" 5000 × 3000 ", "4K", "high")).toEqual({ size: "5000x3000", quality: "high" });
  expect(() => channelCImageParams("0x1024")).toThrow();
  expect(() => channelCImageParams("-1x1024")).toThrow();
});

it("accepts custom ratios and automatic sizes", () => {
  expect(channelCImageParams("16：9", "4K").size).toBe("3840x2160");
  expect(channelCImageParams("2:1", "1K").size).toBe("1456x720");
  expect(channelCImageParams("auto", "2K", "medium")).toEqual({ size: "auto", quality: "medium" });
});