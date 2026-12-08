import { beforeEach, expect, it, vi } from "vitest";
const m = vi.hoisted(() => ({ qora: vi.fn(), rpc: vi.fn(), insert: vi.fn(), update: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => {
  let validate = (d: unknown) => d;
  const b = { middleware: () => b, inputValidator: (v: typeof validate) => { validate = v; return b; }, handler: (fn: (a: unknown) => unknown) => (a: { data: unknown; context: unknown }) => fn({ ...a, data: validate(a.data) }) };
  return b;
} }));
vi.mock("@/lib/model-review.server", () => ({ applyModelReview: async (_s: string, models: unknown) => models }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc: m.rpc, from: (t: string) => { if (t === "settings") return { select: () => ({ eq: () => ({ single: async () => ({ data: { markup: 1 } }) }) }) }; return { insert: m.insert, update: m.update }; } } }));
vi.mock("@/lib/qora.server", () => ({ qora: m.qora, uploadAsset: vi.fn(), sanitizeUpstream: (s: string) => s }));
vi.mock("@/lib/channel-b.server", () => ({ channelB: vi.fn(), channelBModels: vi.fn() }));
vi.mock("@/lib/channel-c.server", () => ({ channelC: vi.fn(), channelCModels: vi.fn(), channelCReferenceUrls: vi.fn(), storeChannelCReference: vi.fn() }));
import { createGeneration } from "@/lib/app.functions";
const invoke = createGeneration as unknown as (args: { data: unknown; context: unknown }) => Promise<unknown>;
const asset = "12345678-1234-4234-8234-123456789012";
const doc = { type: "doc", content: [{ type: "paragraph", content: [{ type: "reference", attrs: { id: asset, name: "参考照片.png" } }] }] };
const input = { route_id: "test", source: "A", prompt: "@参考照片.png", duration: 5, resolution: "720p", ratio: "16:9", task_mode: "references", expected_cost: 70, references: [{ id: asset, role: "reference_image" }], reuse_snapshot: { channel: "A", routeId: "test", mode: "references", duration: 5, resolution: "720p", ratio: "16:9", prompt: "@参考照片.png", doc, media: [] } };
const context = { userId: "owner", supabase: { from: () => ({ select: () => ({ eq: () => ({ single: async () => ({ data: { markup: 1 } }) }) }) }) } };
beforeEach(() => {
  vi.clearAllMocks();
  m.rpc.mockResolvedValue({ data: true });
  m.insert.mockReturnValue({ select: () => ({ single: async () => ({ data: { id: "task" } }) }) });
  m.update.mockReturnValue({ eq: async () => ({ error: null }) });
  m.qora.mockImplementation(async (path) => path === "/video/models" ? { data: [{ id: "test", name: "test", available: true, billing: "generation", prices_credits: { "720p": 70 }, resolutions: ["720p"], ratios: ["16:9"], durations: [5], modes: ["references"], references: { images: 3 } }] } : { data: { id: "upstream-task", status: "queued" } });
});
it("persists the task and original filenames, sends resolved tokens and returns the queued task id", async () => {
  expect(await invoke({ data: input, context })).toEqual({ id: "task" });
  expect(m.insert).toHaveBeenCalledWith(expect.objectContaining({ prompt: "@参考照片.png", status: "submitting", cost: 70 }));
  expect(JSON.parse(m.qora.mock.calls[1]?.[1].body).prompt).toBe("@图1");
  expect(m.update).toHaveBeenCalledWith(expect.objectContaining({ qora_id: "upstream-task", status: "queued" }));
});
it("retains a rejected task with the upstream reason and refund result", async () => {
  m.qora.mockImplementation(async (path) => {
    if (path === "/video/models") return { data: [{ id: "test", name: "test", available: true, billing: "generation", prices_credits: { "720p": 70 }, resolutions: ["720p"], ratios: ["16:9"], durations: [5], modes: ["references"], references: { images: 3 } }] };
    throw Object.assign(new Error("参考图片不符合要求"), { status: 400 });
  });
  await expect(invoke({ data: input, context })).rejects.toThrow("参考图片不符合要求");
  expect(m.update).toHaveBeenCalledWith({ status: "failed", refunded: true, error: "参考图片不符合要求" });
  expect(m.rpc).toHaveBeenCalledWith("add_credits", { _user: "owner", _amount: 70 });
});
it("does not charge when a chip points to a removed image", async () => {
  await expect(invoke({ data: { ...input, references: [] }, context })).rejects.toThrow("已移除");
  expect(m.rpc).not.toHaveBeenCalled();
});