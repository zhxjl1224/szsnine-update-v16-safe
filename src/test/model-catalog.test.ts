import { describe, expect, it } from "vitest";
import { modelCatalog, modelsForChannel, plansFor, planAvailable, preferredPlan } from "@/lib/model-catalog";
import type { QoraModel } from "@/lib/pricing";

function model(id: string, billing: QoraModel["billing"] = "second", available = true): QoraModel {
  return { id, model: id, name: "竖屏特惠", available, billing, prices_credits: { "720p": 2 }, resolutions: ["720p"], ratios: ["9:16"], durations: [5], modes: ["text"] };
}

describe("model hierarchy", () => {
  it("channel A contains the existing API models", () => {
    const models = [model("qr-v044"), model("qr-v007")];
    expect(modelsForChannel(models, "A").map((m) => m.id)).toEqual(["qr-v044", "qr-v007"]);
  });
  it("channel B never displays channel A models while its API is pending", () => {
    expect(modelsForChannel([model("qr-v044"), model("qr-v007")], "B")).toEqual([]);
  });
  it("groups Seedance 2.5 channels together", () => {
    const catalog = modelCatalog([model("qr-v044", "generation"), model("qr-v007"), model("qr-v042", "generation", false), model("qr-v018")]);
    expect(plansFor(catalog, "Seedance", "2.5").map((m) => m.id)).toEqual(["qr-v007", "qr-v042", "qr-v044"]);
  });
  it("keeps Seedance 2.0 and 2.0 Fast separate despite identical channel names", () => {
    const catalog = modelCatalog([model("qr-v018"), model("qr-v019"), model("qr-v020"), model("qr-v036", "generation")]);
    expect(plansFor(catalog, "Seedance", "2.0").map((m) => m.id)).toEqual(["qr-v018"]);
    expect(plansFor(catalog, "Seedance", "2.0 Fast").map((m) => m.id)).toEqual(["qr-v020", "qr-v036"]);
    expect(plansFor(catalog, "Seedance", "2.0 Mini").map((m) => m.id)).toEqual(["qr-v019"]);
  });
  it("groups MiniMax and Wan separately", () => {
    const catalog = modelCatalog([model("qr-v038"), model("qr-v024"), model("qr-v043", "generation", false)]);
    expect(plansFor(catalog, "MiniMax", "H3").map((m) => m.id)).toEqual(["qr-v024", "qr-v038"]);
    expect(plansFor(catalog, "Wan", "3.0").map((m) => m.id)).toEqual(["qr-v043"]);
  });
  it("filters channels by the API billing field", () => {
    const catalog = modelCatalog([model("qr-v044", "generation"), model("qr-v007")]);
    expect(plansFor(catalog, "Seedance", "2.5", "second").map((m) => m.id)).toEqual(["qr-v007"]);
    expect(plansFor(catalog, "Seedance", "2.5", "generation").map((m) => m.id)).toEqual(["qr-v044"]);
  });
  it("retains unavailable channels for display but prefers available channels", () => {
    const catalog = modelCatalog([model("qr-v042", "generation", false), model("qr-v007")]);
    expect(catalog).toHaveLength(2);
    expect(planAvailable(model("qr-v042", "generation", false))).toBe(false);
    expect(preferredPlan(catalog)?.id).toBe("qr-v007");
    expect(planAvailable({ ...model("qr-v007"), specifications_pending: true })).toBe(false);
  });
  it("does not mislabel new unknown routes", () => {
    expect(modelCatalog([model("qr-v999")])[0]).toMatchObject({ series: "其他", version: "未分类", id: "qr-v999" });
  });
  it("shows the channel's original name as the plan display name", () => {
    const catalog = modelCatalog([model("qr-v044", "generation"), model("qr-v007")]);
    for (const p of catalog) expect(p.displayName).toBe("竖屏特惠");
  });
  it("places every current channel A route in a named series", () => {
    const ids = ["qr-v045","qr-v047","qr-v048","qr-v049","qr-v050","qr-v051"];
    for (const p of modelCatalog(ids.map((id) => model(id)))) expect(p.series).not.toBe("其他");
    expect(modelCatalog([model("qr-v050")])[0]).toMatchObject({ series: "Seedance", version: "2.0 Fast" });
  });
  it("auto-groups new upstream models from their displayed name", () => {
    const named = (id: string, name: string) => ({ ...model(id), name });
    const [a, b, c, d] = modelCatalog([named("new-1", "R1 wan3.0  1080  10图"), named("new-2", "M1 seedance 2.0 fast"), named("new-3", "某渠道Seedance 3.1"), named("new-4", "MiniMax-H3")]);
    expect(a).toMatchObject({ series: "Wan", version: "3.0" });
    expect(b).toMatchObject({ series: "Seedance", version: "2.0 Fast" });
    expect(c).toMatchObject({ series: "Seedance", version: "3.1" });
    expect(d).toMatchObject({ series: "MiniMax", version: "H3" });
  });
});
