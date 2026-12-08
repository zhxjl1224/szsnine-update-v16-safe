import { describe, expect, it, vi } from "vitest";
import { changePasswordSchema, changeVerifiedPassword } from "@/lib/change-password";
const input = { currentPassword: "old-password", password: "new-password", confirmPassword: "new-password" };
describe("Verified password changes", () => {
  it("requires the original password", () => {
    expect(changePasswordSchema.safeParse({ ...input, currentPassword: "" }).success).toBe(false);
  });
  it("rejects an incorrect original password without updating", async () => {
    const auth = { signInWithPassword: vi.fn().mockResolvedValue({ data: { user: null }, error: { message: "invalid" } }), updateUser: vi.fn(), signOut: vi.fn() };
    await expect(changeVerifiedPassword(auth, "u1", "account", input)).rejects.toThrow("原密码错误");
    expect(auth.updateUser).not.toHaveBeenCalled();
  });
  it("only updates the verified account, passing the original password", async () => {
    const auth = { signInWithPassword: vi.fn().mockResolvedValue({ data: { user: { id: "u1" } }, error: null }), updateUser: vi.fn().mockResolvedValue({ error: null }), signOut: vi.fn().mockResolvedValue({}) };
    await changeVerifiedPassword(auth, "u1", "account", input);
    expect(auth.updateUser).toHaveBeenCalledWith({ password: "new-password", current_password: "old-password" });
    expect(auth.signOut).toHaveBeenCalledWith({ scope: "local" });
  });
  it("never updates a different account", async () => {
    const auth = { signInWithPassword: vi.fn().mockResolvedValue({ data: { user: { id: "u2" } }, error: null }), updateUser: vi.fn(), signOut: vi.fn().mockResolvedValue({}) };
    await expect(changeVerifiedPassword(auth, "u1", "account", input)).rejects.toThrow();
    expect(auth.updateUser).not.toHaveBeenCalled();
  });
  it("requires matching new passwords", () => {
    expect(changePasswordSchema.safeParse({ ...input, confirmPassword: "different" }).success).toBe(false);
  });
});