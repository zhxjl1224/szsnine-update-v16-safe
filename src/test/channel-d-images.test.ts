import { describe, expect, it } from "vitest";
import { channelDModelsFromList, channelDStatus } from "@/lib/channel-d";
import { imageModelsFromLive, imagePrice, imageRefund, imageKeyGroup } from "@/lib/image-models";
import { reconcileModels } from "@/lib/model-review";
import { modelsForChannel, modelCatalog } from "@/lib/model-catalog";

describe("Muse channel", () => {
  const models = channelDModelsFromList([{ id: "muse-video", kind: "video", supported_resolutions: ["480p", "720p", "1080p"] }, { id: "muse-image", kind: "image" }]);
  it("exposes only muse-video with the upstream durations 5/6/8/10/12/15", () => {
    expect(models.map((m) => m.id)).toEqual(["muse-video"]);
    expect(models[0]!.durations).toEqual([5, 6, 8, 10, 12, 15]);
    expect(modelsForChannel(models, "D")).toHaveLength(1);
    expect(modelsForChannel(models, "A")).toEqual([]);
    expect(modelCatalog(models)[0]).toMatchObject({ series: "Muse" });
  });
  it("maps lifecycle without treating pending as failure", () => {
    expect(channelDStatus("queued")).toBe("queued");
    expect(channelDStatus("in_progress")).toBe("processing");
    expect(channelDStatus("failed")).toBe("failed");
  });
  it("stays hidden on first sight until the owner sets a price", () => {
    const { visible, changed } = reconcileModels("D", models, [], false);
    expect(visible).toEqual([]);
    expect(changed[0]!.status).toBe("new");
  });
});

describe("image models", () => {
  const models = imageModelsFromLive(new Set(["nano-banana-2", "gpt-image-2-all", "unknown"]));
  it("routes each model to its own key", () => {
    expect(models.map((m) => m.id)).toEqual(["nano-banana-2", "gpt-image-2-all"]);
    expect(imageKeyGroup("nano-banana-pro")).toBe(1);
    expect(imageKeyGroup("gpt-image-2.6-flare-all")).toBe(2);
  });
  it("charges the owner price per image times count, and nothing before pricing", () => {
    expect(imagePrice({ site_prices: { "1K": 20, "2K": 30 } }, "2K", 3)).toBe(90);
    expect(imagePrice({ site_prices: null }, "1K", 1)).toBeNull();
    expect(imagePrice({ site_prices: { "1K": 20 } }, "1K", 5)).toBeNull();
  });
  it("refunds the share of undelivered images", () => {
    expect(imageRefund(90, 3, 1)).toBe(60);
    expect(imageRefund(90, 3, 3)).toBe(0);
    expect(imageRefund(90, 3, 0)).toBe(90);
  });
});
