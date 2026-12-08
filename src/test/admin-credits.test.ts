import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ rpc: vi.fn(), role: vi.fn(), profile: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    let validate = (data: unknown) => data;
    const builder = {
      middleware: () => builder,
      inputValidator: (fn: typeof validate) => { validate = fn; return builder; },
      handler: (fn: (args: unknown) => unknown) => async (args: { data?: unknown; context: unknown }) => fn({ ...args, data: validate(args.data) }),
    };
    return builder;
  },
}));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc: mocks.rpc, from: () => ({ select: () => ({ eq: () => ({ maybeSingle: mocks.profile }) }) }) } }));
vi.mock("@/lib/admin-guard.server", () => ({ assertAdminGuarded: async (c: { supabase: { rpc: (n: string, a: unknown) => Promise<{ data: unknown; error?: unknown }> }; userId: string }) => { const { data, error } = await c.supabase.rpc("has_role", { _user_id: c.userId, _role: "admin" }); if (error || data !== true) throw new Error("无权限"); } }));
vi.mock("@/lib/qora.server", () => ({ qora: vi.fn(), sanitizeUpstream: vi.fn(), uploadAsset: vi.fn() }));
vi.mock("@/lib/channel-b.server", () => ({ channelB: vi.fn(), channelBModels: vi.fn() }));
vi.mock("@/lib/channel-c.server", () => ({ channelC: vi.fn(), channelCModels: vi.fn(), storeChannelCReference: vi.fn(), channelCReferenceUrls: vi.fn() }));

import { adminAdjustCredits, adminOverview, adminGenerateCodes, adminUpdateSettings } from "@/lib/app.functions";
const invoke = adminAdjustCredits as unknown as (args: { data: unknown; context: unknown }) => Promise<unknown>;
const owner = "00000000-0000-4000-8000-000000000001";
const customer = "00000000-0000-4000-8000-000000000002";
const context = { userId: owner, supabase: { rpc: mocks.role } };

describe("administrator credit adjustments", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.role.mockResolvedValue({ data: true });
    mocks.profile.mockResolvedValue({ data: { id: owner }, error: null });
    mocks.rpc.mockResolvedValue({ error: null });
  });
  it("allows administrators to add to their own account without the old 100000 cap", async () => {
    await invoke({ data: { userId: owner, amount: 200000 }, context });
    expect(mocks.rpc).toHaveBeenCalledWith("add_credits", { _user: owner, _amount: 200000 });
  });
  it("allows refund deductions on other registered accounts without the old cap", async () => {
    await invoke({ data: { userId: customer, amount: -200000 }, context });
    expect(mocks.rpc).toHaveBeenCalledWith("add_credits", { _user: customer, _amount: -200000 });
  });
  it("denies ordinary users any balance change", async () => {
    mocks.role.mockResolvedValue({ data: false });
    await expect(invoke({ data: { userId: customer, amount: 100 }, context })).rejects.toThrow("无权限");
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it.each([
    ["overview", adminOverview, undefined],
    ["codes", adminGenerateCodes, { count: 1, credits: 100, price: 10 }],
    ["settings", adminUpdateSettings, { markup: 1, recharge_url: "" }],
  ])("denies ordinary users administrator %s", async (_name, fn, data) => {
    mocks.role.mockResolvedValue({ data: false });
    const call = fn as unknown as typeof invoke;
    await expect(call({ data, context })).rejects.toThrow("无权限");
    expect(mocks.profile).not.toHaveBeenCalled();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("fails closed if the role lookup errors", async () => {
    mocks.role.mockResolvedValue({ data: true, error: { message: "failed" } });
    await expect(invoke({ data: { userId: owner, amount: 100 }, context })).rejects.toThrow("无权限");
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("does not report success if the credit change fails", async () => {
    mocks.rpc.mockResolvedValue({ error: { message: "failed" } });
    await expect(invoke({ data: { userId: owner, amount: 100 }, context })).rejects.toThrow("积分调整失败");
  });
  it("rejects missing accounts", async () => {
    mocks.profile.mockResolvedValue({ data: null });
    await expect(invoke({ data: { userId: customer, amount: 100 }, context })).rejects.toThrow("用户不存在");
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it.each([0, NaN, Infinity, -Infinity])("rejects invalid adjustment %s", async (amount) => {
    await expect(invoke({ data: { userId: owner, amount }, context })).rejects.toThrow();
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});