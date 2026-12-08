import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), qora: vi.fn(), channelBModels: vi.fn(), channelCModels: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    let validate = (data: unknown) => data;
    const builder = {
      middleware: () => builder,
      inputValidator: (fn: typeof validate) => { validate = fn; return builder; },
      handler: (fn: (args: unknown) => unknown) => (args: { data?: unknown; context: unknown }) => fn({ ...args, data: validate(args.data) }),
    };
    return builder;
  },
}));
vi.mock("@/lib/model-review.server", () => ({ applyModelReview: async (_s: string, models: unknown) => models }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc: mocks.rpc, from: (t: string) => { if (t === "settings") return { select: () => ({ eq: () => ({ single: async () => ({ data: { markup: 1.2 } }) }) }) }; return {}; } } }));
vi.mock("@/lib/qora.server", () => ({ qora: mocks.qora, sanitizeUpstream: (s: string) => s, uploadAsset: vi.fn() }));
vi.mock("@/lib/channel-b.server", () => ({ channelB: vi.fn(), channelBModels: mocks.channelBModels }));
vi.mock("@/lib/channel-c.server", () => ({ channelC: vi.fn(), channelCModels: mocks.channelCModels, channelCImageModels: vi.fn(async () => []), storeChannelCReference: vi.fn(), channelCReferenceUrls: vi.fn() }));

import { createGeneration } from "@/lib/app.functions";
import { userPrice, type QoraModel } from "@/lib/pricing";

const invoke = createGeneration as unknown as (args: { data: unknown; context: unknown }) => Promise<unknown>;
const model: QoraModel = { id: "test-model", name: "test", available: true, billing: "generation", prices_credits: { "720p": 70 }, resolutions: ["720p"], ratios: ["16:9"], durations: [5], modes: ["text"], references: {} };
const context = { userId: "test-user", supabase: { from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: { markup: 1.2 } }) }) }) }) } };
const input = { route_id: model.id, prompt: "test", duration: 5, resolution: "720p", ratio: "16:9", task_mode: "text", references: [] };

describe("authoritative site-credit charge", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.qora.mockResolvedValue({ data: [model] });
    mocks.channelBModels.mockResolvedValue([{ ...model, source: "B", prices_credits: { "720p": 14 } }]);
    mocks.channelCModels.mockResolvedValue([{ ...model, id: "seedance-2.5-special2", source: "C", resolutions: ["1080p"], prices_credits: {} }]);
    // Insufficient balance stops before insertion or any paid provider submission.
    mocks.rpc.mockResolvedValue({ data: false });
  });
  it.each(["A", "B"] as const)("%s charges exactly the displayed converted quote with markup", async (source) => {
    const shown = userPrice({ ...model, source, prices_credits: { "720p": source === "A" ? 70 : 14 } }, "720p", 5, 1.2);
    expect(shown).toBe(84);
    await expect(invoke({ data: { ...input, source, expected_cost: shown }, context })).rejects.toThrow("积分不足");
    expect(mocks.rpc).toHaveBeenCalledWith("charge_credits", { _user: "test-user", _amount: 84 });
  });
  it("rejects an outdated B quote before charging any credits", async () => {
    await expect(invoke({ data: { ...input, source: "B", expected_cost: 14 }, context })).rejects.toThrow("价格已更新");
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("C charges exactly 70 site credits even at markup 1.2", async () => {
    await expect(invoke({ data: { ...input, route_id: "seedance-2.5-special2", resolution: "1080p", source: "C", expected_cost: 70 }, context })).rejects.toThrow("积分不足");
    expect(mocks.rpc).toHaveBeenCalledWith("charge_credits", { _user: "test-user", _amount: 70 });
  });
  it("rejects a 7-credit C quote before charging", async () => {
    await expect(invoke({ data: { ...input, route_id: "seedance-2.5-special2", resolution: "1080p", source: "C", expected_cost: 7 }, context })).rejects.toThrow("价格已更新");
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});