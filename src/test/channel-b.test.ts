import { describe, expect, it } from "vitest";
import { adaptChannelB, channelBStatus, definiteRejection, type ChannelBModel } from "@/lib/channel-b";
import { modelCatalog, modelsForChannel } from "@/lib/model-catalog";
import { userPrice } from "@/lib/pricing";

const raw: ChannelBModel = { id: "seedance-2.0-r1", model: "seedance-2.0-r1", name: "特价SD2.5 全参（渠道一）", price: 12, billing_mode: "per_task", max_images: 30, max_videos: 10, max_audios: 10, requires_media: 0, allowed_durations: [4,5,30], allowed_ratios: ["16:9"], resolutions: ["720p"], resolution_options: [{ value: "720p", price: 12 }] };

describe("channel B integration", () => {
  it("isolates B models from A", () => {
    const m = adaptChannelB(raw);
    expect(modelsForChannel([m], "A")).toEqual([]);
    expect(modelsForChannel([m], "B").map((m) => m.id)).toEqual(["seedance-2.0-r1"]);
  });
  it("classifies the live SD2.5 channel by its actual name despite its legacy 2.0 ID", () => {
    expect(modelCatalog([adaptChannelB(raw)])[0]).toMatchObject({ series: "Seedance", version: "2.5" });
  });
  it("preserves 30 images, 10 videos and 10 audios", () => {
    expect(adaptChannelB(raw).references).toMatchObject({ images: 30, videos: 10, audio: 10 });
  });
  it("charges per task once with markup", () => {
    expect(userPrice(adaptChannelB(raw), "720p", 30, 1.5)).toBe(90);
  });
  it("uses live per-second billing before markup", () => {
    expect(userPrice(adaptChannelB({ ...raw, billing_mode: "per_second", resolution_options: [{ value: "720p", price: 1 }] }), "720p", 30, 1.5)).toBe(225);
  });
  it("supports omission of resolution for models without resolution options", () => {
    expect(userPrice(adaptChannelB({ ...raw, resolutions: [], resolution_options: [] }), "", 5, 1)).toBe(60);
  });
  it("maps successful and cancelled task states", () => {
    expect(channelBStatus("succeeded")).toBe("completed");
    expect(channelBStatus("canceled")).toBe("failed");
  });
  it("does not treat a timeout or 502 as confirmed rejection", () => {
    expect(definiteRejection()).toBe(false);
    expect(definiteRejection(502)).toBe(false);
    expect(definiteRejection(400)).toBe(true);
  });
  it("groups unmapped per-second Seedance 2.5 routes under Seedance 2.5", () => {
    const m = adaptChannelB({ ...raw, id: "seedance-2.5-pa-720p", name: "Seedance2.5  720p 30图10音", billing_mode: "per_second" });
    expect(modelCatalog([m])[0]).toMatchObject({ series: "Seedance", version: "2.5", billing: "second" });
  });
});
