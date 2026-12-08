import { z } from "zod";

export const usernameSchema = z.string().trim().min(2, "用户名至少 2 位").max(32, "用户名最多 32 位")
  .regex(/^[A-Za-z0-9_\u3400-\u9fff]+$/, "用户名仅支持中文、字母、数字和下划线");

export function normalizeUsername(value: string) {
  return usernameSchema.parse(value).toLowerCase();
}

export function usernameEmail(value: string) {
  const username = normalizeUsername(value);
  const encoded = Array.from(username).map((char) => char.charCodeAt(0).toString(16).padStart(4, "0")).join("");
  // At most 128 hex characters; split into valid, <= 63-character domain labels.
  return `user@u${encoded.slice(0, 60)}${encoded.length > 60 ? `.${encoded.slice(60, 120)}` : ""}${encoded.length > 120 ? `.${encoded.slice(120)}` : ""}.accounts.szsnine.invalid`;
}

export const loginSchema = z.object({
  username: usernameSchema,
  password: z.string().min(6, "密码至少 6 位").max(128, "密码最多 128 位"),
});

export const registrationSchema = loginSchema.extend({
  confirmPassword: z.string(),
}).refine((values) => values.password === values.confirmPassword, {
  message: "两次输入的密码不一致", path: ["confirmPassword"],
});