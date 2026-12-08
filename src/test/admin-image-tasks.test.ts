import { beforeEach, expect, it, vi } from "vitest";
import { imageRouteLabel } from "@/lib/image-models";

const mocks = vi.hoisted(() => ({ role: vi.fn(), from: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => { const b = { middleware: () => b, inputValidator: () => b, handler: (fn: (a: unknown) => unknown) => fn }; return b; } }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: mocks.from } }));
vi.mock("@/lib/admin-guard.server", () => ({ assertAdminGuarded: async () => { const { data } = await mocks.role(); if (data !== true) throw new Error("无权限"); } }));
vi.mock("@/lib/image-urls.server", () => ({ imageResultUrls: async (paths: string[]) => new Map(paths.map((p) => [p, `https://img.example/${p}`])) }));
import { adminImageTasks } from "@/lib/image.functions";
const call = adminImageTasks as unknown as (a: { context: unknown }) => Promise<{ user_id: string; images: string[] }[]>;

beforeEach(() => {
  vi.clearAllMocks();
  const rows = [{ id: "a", user_id: "customer", model_id: "nano-banana-2", model_name: "Nano Banana 2", prompt: "猫", ratio: "1:1", resolution: "1K", n: 1, cost: "3", status: "completed", error: null, created_at: "2026-11-23T00:00:00Z", via_api: false, images: ["customer/a.png"] }];
  mocks.from.mockReturnValue({ select: () => ({ gte: () => ({ order: () => ({ limit: async () => ({ data: rows, error: null }) }) }) }) });
});
it("lets the owner see other users' image tasks with previews", async () => {
  mocks.role.mockResolvedValue({ data: true });
  expect(await call({ context: {} })).toMatchObject([{ user_id: "customer", images: ["https://img.example/customer/a.png"] }]);
});
it("denies ordinary users before reading any image task", async () => {
  mocks.role.mockResolvedValue({ data: false });
  await expect(call({ context: {} })).rejects.toThrow("无权限");
  expect(mocks.from).not.toHaveBeenCalled();
});
it("labels image tasks with the same line names as image creation", () => {
  expect(imageRouteLabel("nano-banana-2")).toBe("Nano Banana · 线路2");
  expect(imageRouteLabel("gpt-image-2-all")).toBe("GPT 图片 · 线路2");
});