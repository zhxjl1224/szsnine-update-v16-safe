import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ from: vi.fn(), eq: vi.fn(), gte: vi.fn(), read: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ createServerFn: () => { const b = { middleware: () => b, inputValidator: () => b, handler: (fn: (a: unknown) => unknown) => fn }; return b; } }));
vi.mock("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
vi.mock("@/lib/image-urls.server", () => ({ imageResultUrls: async (paths: string[]) => new Map(paths.map((path) => [path, `https://media.example/fresh/${path}`])) }));
import { getImageAccess } from "@/lib/image.functions";
const call = getImageAccess as unknown as (args: { data: { id: string }; context: { userId: string; supabase: { from: typeof mocks.from } } }) => Promise<{ images: string[] }>;
beforeEach(() => {
  vi.clearAllMocks();
  const chain = { select: () => chain, eq: mocks.eq, gte: mocks.gte, maybeSingle: mocks.read };
  mocks.from.mockReturnValue(chain); mocks.eq.mockReturnValue(chain); mocks.gte.mockReturnValue(chain);
  mocks.read.mockResolvedValue({ data: { id: "task", images: ["owner/task.png"], status: "completed" }, error: null });
});
it("renews an owned image by task identity, independent of the latest history page", async () => {
  expect(await call({ data: { id: "task" }, context: { userId: "owner", supabase: { from: mocks.from } } })).toEqual({ images: ["https://media.example/fresh/owner/task.png"] });
  expect(mocks.eq).toHaveBeenCalledWith("id", "task");
  expect(mocks.eq).toHaveBeenCalledWith("user_id", "owner");
});
it("keeps the 48-hour retention cutoff when renewing image previews", async () => {
  vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-11-30T06:00:00Z"));
  await call({ data: { id: "task" }, context: { userId: "owner", supabase: { from: mocks.from } } });
  expect(mocks.gte).toHaveBeenCalledWith("created_at", "2026-11-28T06:00:00.000Z");
  vi.restoreAllMocks();
});
it("rejects missing, expired or unowned results instead of returning a saved URL", async () => {
  mocks.read.mockResolvedValue({ data: null, error: null });
  await expect(call({ data: { id: "task" }, context: { userId: "other", supabase: { from: mocks.from } } })).rejects.toThrow("图片不可用或已过期清除");
});