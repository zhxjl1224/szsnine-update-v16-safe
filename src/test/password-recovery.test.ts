import { describe, expect, it } from "vitest";
import { isLatestCodeOfUser } from "@/lib/password-recovery";
const a = { code: "AAA", used_by: "u1", used_at: "2026-11-01" };
const b = { code: "BBB", used_by: "u1", used_at: "2026-11-10" };
describe("password recovery by last card code", () => {
  it("accepts the most recent code", () => expect(isLatestCodeOfUser("BBB", b, b)).toBe(true));
  it("rejects an older code of the same user", () => expect(isLatestCodeOfUser("AAA", a, b)).toBe(false));
  it("rejects unused codes", () => expect(isLatestCodeOfUser("CCC", { code: "CCC", used_by: null, used_at: null }, null)).toBe(false));
});
