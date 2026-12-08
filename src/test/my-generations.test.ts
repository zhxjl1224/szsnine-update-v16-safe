import { beforeEach, expect, it, vi } from "vitest";
import { readMyGenerations } from "@/lib/my-generations";
const db = vi.hoisted(() => {
  const eq = vi.fn();
  const select = vi.fn();
  const from = vi.fn();
  return { eq, select, from };
});
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: db.from } }));
beforeEach(() => {
  vi.clearAllMocks();
  db.from.mockReturnValue({ select: db.select });
  db.select.mockReturnValue({ eq: db.eq });
  db.eq.mockImplementation((_column: string, userId: string) => ({ order: () => ({ limit: async () => ({ data: [{ id: "personal-task", user_id: userId }], error: null }) }) }));
});
it("scopes even an owner's creation queue to their own user id", async () => {
  expect(await readMyGenerations("owner")).toEqual([{ id: "personal-task", user_id: "owner" }]);
  expect(db.eq).toHaveBeenCalledWith("user_id", "owner");
});
it("never reads a global queue before the session is ready", async () => {
  expect(await readMyGenerations(undefined)).toEqual([]);
  expect(db.from).not.toHaveBeenCalled();
});