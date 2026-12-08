import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ rpc: vi.fn(), models: vi.fn(), upstream: vi.fn(), insert: vi.fn(), update: vi.fn(), guard: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  let validate = (d: unknown) => d;
  const b = { middleware: () => b, inputValidator: (v: typeof validate) => { validate = v; return b; }, handler: (fn: (a: unknown) => unknown) => (a: { data?: unknown; context: unknown }) => fn({ ...a, data: validate(a.data) }) }; return b;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/model-review.server", () => ({ applyModelReview: async (_s: string, models: unknown) => models }));
vi.mock("@/lib/admin-guard.server", () => ({ assertAdminGuarded: m.guard }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc: m.rpc, from: (t: string) => t === "settings" ? { select: () => ({ eq: () => ({ single: async () => ({ data: { markup: 2 } }) }) }) } : { insert: m.insert, update: m.update } } }));
vi.mock("@/lib/channel-b.server", () => ({ channelB: m.upstream, channelBModels: m.models }));
vi.mock("@/lib/qora.server", () => ({ qora: vi.fn(), uploadAsset: vi.fn(), sanitizeUpstream: (s: string) => s }));
import { adminSetChannelBBalance, submitVideo, type VideoInput } from "@/lib/app.functions";
const input: VideoInput = { route_id: "b", source: "B", prompt: "测试", duration: 5, resolution: "720p", ratio: "16:9", task_mode: "text", references: [], videos: [], audios: [] };
beforeEach(() => {
  vi.clearAllMocks();
  m.models.mockResolvedValue([{ id: "b", source: "B", name: "B", available: true, billing: "generation", prices_credits: { "720p": 12 }, site_prices: { "720p": 99 }, resolutions: ["720p"], ratios: ["16:9"], durations: [5], modes: ["text"] }]);
  m.rpc.mockResolvedValue({ data: true, error: null }); m.guard.mockResolvedValue(undefined);
  m.insert.mockReturnValue({ select: () => ({ single: async () => ({ data: { id: "task" }, error: null }) }) });
  m.update.mockReturnValue({ eq: async () => ({ error: null }) });
  m.upstream.mockResolvedValue({ id: "upstream-task", status: "processing" });
});
it("stores raw 12 upstream credits even when owner selling price is 99", async () => {
  await submitVideo(input, "user", true);
  expect(m.insert).toHaveBeenCalledWith(expect.objectContaining({ channel_b_upstream_cost: 12, cost: 99, api_source: "B", via_api: true }));
  expect(m.upstream).toHaveBeenCalledWith("/v1/videos", expect.objectContaining({ headers: { "Content-Type": "application/json", "Idempotency-Key": "task" } }));
});
it("persists 6 upstream credits for a per-second model at 1.2 × 5 seconds", async () => {
  const current = await m.models(); m.models.mockResolvedValue([{ ...current[0], billing: "second", prices_credits: { "720p": 1.2 } }]);
  await submitVideo(input, "user"); expect(m.insert).toHaveBeenCalledWith(expect.objectContaining({ channel_b_upstream_cost: 6 }));
});
it("retains the debit on ambiguous submission rather than issuing a refund", async () => {
  m.upstream.mockRejectedValue(new Error("timeout"));
  expect(await submitVideo(input, "user")).toEqual({ id: "task" });
  expect(m.rpc).not.toHaveBeenCalledWith("refund_generation", expect.anything());
});
it("uses the atomic refund on confirmed rejection", async () => {
  m.upstream.mockRejectedValue(Object.assign(new Error("不支持"), { status: 400 }));
  await expect(submitVideo(input, "user")).rejects.toThrow("积分已退回");
  expect(m.rpc).toHaveBeenCalledWith("refund_generation", { _id: "task", _error: "不支持" });
});
it("keeps immediately failed unrefunded tasks pollable", async () => {
  m.upstream.mockResolvedValue({ id: "upstream-task", status: "failed", refunded: 0 });
  await submitVideo(input, "user"); expect(m.update).toHaveBeenCalledWith(expect.objectContaining({ status: "delivery_blocked" }));
  expect(m.rpc).not.toHaveBeenCalledWith("refund_generation", expect.anything());
});
it("settles immediately confirmed upstream refunds", async () => {
  m.upstream.mockResolvedValue({ id: "upstream-task", status: "failed", refunded: 1, error_message: "失败" });
  await submitVideo(input, "user"); expect(m.rpc).toHaveBeenCalledWith("refund_generation", { _id: "task", _error: "失败" });
});
it("never calls the paid upstream when task and ledger creation fail", async () => {
  m.insert.mockReturnValue({ select: () => ({ single: async () => ({ data: null, error: { message: "write failed" } }) }) });
  await expect(submitVideo(input, "user")).rejects.toThrow("创建任务失败");
  expect(m.upstream).not.toHaveBeenCalled(); expect(m.rpc).toHaveBeenCalledWith("add_credits", { _user: "user", _amount: 99 });
});
const set = adminSetChannelBBalance as unknown as (a: { data: unknown; context: unknown }) => Promise<unknown>;
it("verifies owner guard before allowing manual replacement", async () => {
  m.guard.mockRejectedValue(new Error("无权访问"));
  await expect(set({ data: { balance: 200, revision: 0 }, context: {} })).rejects.toThrow("无权访问"); expect(m.rpc).not.toHaveBeenCalled();
});
it("reports a stale revision rather than falsely saving", async () => {
  m.rpc.mockResolvedValue({ error: { message: "余额已变化，请刷新" } });
  await expect(set({ data: { balance: 200, revision: 0 }, context: {} })).rejects.toThrow("余额已变化");
});
it("passes the exact balance and revision only to the B replacement RPC", async () => {
  expect(await set({ data: { balance: 200, revision: 3 }, context: {} })).toEqual({ ok: true });
  expect(m.rpc).toHaveBeenCalledWith("set_channel_b_balance", { _balance: 200, _revision: 3 });
});