import { describe, expect, it } from "vitest";
import { loginSchema, normalizeUsername, registrationSchema, usernameEmail } from "@/lib/username-auth";

describe("Username credentials", () => {
  it("registers with username, password and confirmation only", () => {
    expect(registrationSchema.safeParse({ username: "小明", password: "abc123", confirmPassword: "abc123" }).success).toBe(true);
  });
  it("requires a username of at least 2 characters", () => {
    expect(loginSchema.safeParse({ username: "明", password: "abc123" }).success).toBe(false);
    expect(normalizeUsername("小明")).toBe("小明");
  });
  it("requires at least 6 password characters", () => {
    expect(loginSchema.safeParse({ username: "小明", password: "abc12" }).success).toBe(false);
    expect(loginSchema.safeParse({ username: "小明", password: "abc123" }).success).toBe(true);
  });
  it("rejects mismatching password confirmation", () => {
    expect(registrationSchema.safeParse({ username: "小明", password: "abc123", confirmPassword: "abc124" }).success).toBe(false);
  });
  it("uses identical credentials across registration and case-insensitive login", () => {
    expect(usernameEmail(" Test用户 ")).toBe(usernameEmail("test用户"));
    expect(usernameEmail("小明")).not.toBe(usernameEmail("小红"));
  });
  it("rejects unsafe usernames and supports 32 Chinese characters", () => {
    expect(usernameSchemaResult("a@b")).toBe(false);
    const domain = usernameEmail("明".repeat(32)).split("@")[1];
    expect(domain?.split(".").every((label) => label.length <= 63)).toBe(true);
  });
});

function usernameSchemaResult(username: string) {
  return loginSchema.safeParse({ username, password: "abc123" }).success;
}