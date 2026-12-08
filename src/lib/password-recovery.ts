import { z } from "zod";

export const recoverySchema = z.object({
  code: z.string().trim().min(4, "请输入卡密").max(128),
  password: z.string().min(6, "密码至少 6 位").max(128, "密码最多 128 位"),
  confirmPassword: z.string(),
}).refine((v) => v.password === v.confirmPassword, { message: "两次输入的密码不一致", path: ["confirmPassword"] });

type Redeemed = { code: string; used_by: string | null; used_at: string | null };

/** Only the user's most recently redeemed card code proves account ownership. */
export function isLatestCodeOfUser(input: string, row: Redeemed | null, latestForUser: Redeemed | null) {
  if (!row?.used_by || !row.used_at || !latestForUser) return false;
  return latestForUser.code === row.code && row.code.trim() === input.trim();
}
