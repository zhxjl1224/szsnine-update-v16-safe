import { describe, expect, it } from "vitest";
import { channelCModelsFromList, channelCSize, channelCStatus, CHANNEL_C_MODEL_ID } from "@/lib/channel-c";
import { userPrice } from "@/lib/pricing";
import { modelCatalog, modelsForChannel } from "@/lib/model-catalog";

const models = channelCModelsFromList([
  { id: CHANNEL_C_MODEL_ID, name: "Seedance 2.5", capability: "video", available: true },
  { id: "h3-video", name: "H3", capability: "video", available: true },
  { id: "gpt-image-2.5", name: "Image 2.5", capability: "image", available: true },
]);
describe("channel C", () => {
  it("connects only the requested 2.5 video model", () => {
    expect(models.map((m) => m.id)).toEqual(["seedance-2.5-special2"]);
    expect(modelCatalog(models)[0]).toMatchObject({ series: "Seedance", version: "2.5" });
    expect(modelsForChannel(models, "A")).toEqual([]);
    expect(modelsForChannel(models, "C")).toHaveLength(1);
  });
  it("charges exactly 70 site credits per video, independent of duration and markup", () => {
    const model = models[0];
    if (!model) throw new Error("Missing fixture");
    expect(userPrice(model, "1080p", 5, 1)).toBe(70);
    expect(userPrice(model, "1080p", 30, 1.2)).toBe(70);
    expect(model.prices_credits).toEqual({});
  });
  it("maps documented video lifecycle without mistaking pending for failure", () => {
    expect(channelCStatus("in_progress")).toBe("processing");
    expect(channelCStatus("failed")).toBe("failed");
    expect(channelCStatus("completed")).toBe("completed");
    expect(channelCSize("1080p", "9:16")).toBe("1080x1920");
  });
});