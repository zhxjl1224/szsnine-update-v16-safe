import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ rows: [] as any[], eq: vi.fn(), limit: vi.fn(), update: vi.fn(), rpc: vi.fn(), qora: vi.fn(), channelB: vi.fn(), readError: null as unknown }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  let validate = (d: unknown) => d;
  const b = { middleware: () => b, inputValidator: (v: typeof validate) => { validate = v; return b; }, handler: (fn: (a: unknown) => unknown) => (a: { data: unknown; context: unknown }) => fn({ ...a, data: validate(a.data) }) };
  return b;
} }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc: m.rpc, from: () => {
  const filters: Record<string, unknown> = {};
  const query = { select: () => query, eq: (key: string, value: unknown) => { filters[key] = value; m.eq(key, value); return query; }, not: () => query, limit: async (n: number) => {
    m.limit(n);
    return { error: m.readError, data: m.rows.filter((r) => Object.entries(filters).every(([key, value]) => r[key] === value)).slice(0, n) };
  }, update: m.update };
  return query;
} } }));
vi.mock("@/lib/qora.server", () => ({ qora: m.qora, uploadAsset: vi.fn(), sanitizeUpstream: (s: string) => s }));
vi.mock("@/lib/channel-b.server", () => ({ channelB: m.channelB, channelBModels: vi.fn() }));
vi.mock("@/lib/channel-c.server", () => ({ channelC: vi.fn(), channelCModels: vi.fn(), channelCReferenceUrls: vi.fn(), storeChannelCReference: vi.fn() }));
vi.mock("@/lib/channel-d.server", () => ({ channelD: vi.fn(), channelDModels: vi.fn(), channelDReferenceUrls: vi.fn() }));
import { refreshGenerationsFor, refreshCanvasGeneration } from "@/lib/app.functions";
const id = "12345678-1234-4234-8234-123456789012";
beforeEach(() => {
  vi.clearAllMocks(); m.readError = null;
  m.rows = [{ id, user_id: "owner", api_source: "A", qora_id: "provider-task", status: "processing", refunded: true, updated_at: "2026-01-01T00:00:00Z" }];
  m.update.mockReturnValue({ eq: async () => ({ error: null }) }); m.rpc.mockResolvedValue({ error: null });
  m.qora.mockResolvedValue({ data: { status: "failed", error: "参考素材不符合要求" } });
  m.channelB.mockResolvedValue({ status: "failed", refunded: 0, error_message: "参考视频不符合要求" });
});
it("refreshes the requested A node even beyond the first twenty tasks", async () => {
  m.rows.unshift(...Array.from({ length: 25 }, (_, i) => ({ ...m.rows[0], id: `other-${i}`, qora_id: `other-provider-${i}` })));
  await refreshGenerationsFor("owner", id);
  expect(m.limit).toHaveBeenCalledWith(1);
  expect(m.qora).toHaveBeenCalledExactlyOnceWith("/video/generations/provider-task");
  expect(m.update).toHaveBeenCalledWith(expect.objectContaining({ status: "failed", error: "参考素材不符合要求" }));
  expect(m.rpc).not.toHaveBeenCalled();
});
it("keeps B's pending refund state and upstream reason without pretending the task is generating", async () => {
  const row = m.rows[0]; if (!row) throw new Error("missing fixture"); row.api_source = "B";
  await refreshGenerationsFor("owner", id);
  expect(m.update).toHaveBeenCalledWith(expect.objectContaining({ status: "delivery_blocked", error: "参考视频不符合要求" }));
  expect(m.rpc).not.toHaveBeenCalled();
});
it("does not poll a task owned by someone else", async () => {
  const call = refreshCanvasGeneration as unknown as (arg: { data: { id: string }; context: { userId: string } }) => Promise<unknown>;
  await call({ data: { id }, context: { userId: "different-user" } });
  expect(m.eq).toHaveBeenCalledWith("user_id", "different-user");
  expect(m.qora).not.toHaveBeenCalled(); expect(m.channelB).not.toHaveBeenCalled();
});
it("reports a node provider read failure rather than silently claiming successful sync", async () => {
  m.qora.mockRejectedValue(new Error("上游状态读取暂时失败"));
  await expect(refreshGenerationsFor("owner", id)).rejects.toThrow("上游状态读取暂时失败");
  expect(m.update).not.toHaveBeenCalled(); expect(m.rpc).not.toHaveBeenCalled();
});
it("reports a task read failure rather than treating it as an empty task list", async () => {
  m.readError = new Error("读取失败");
  await expect(refreshGenerationsFor("owner", id)).rejects.toThrow("读取失败");
  expect(m.qora).not.toHaveBeenCalled();
});it("treats a cancelled channel A task as failed so the canvas stops showing it as generating", async () => {
  m.qora.mockResolvedValue({ data: { status: "cancelled", error: "任务已取消" } });
  await refreshGenerationsFor("owner", id);
  expect(m.update).toHaveBeenCalledWith(expect.objectContaining({ status: "failed", error: "任务已取消" }));
});
