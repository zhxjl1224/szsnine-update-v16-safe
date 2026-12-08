import { z } from "zod";
export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "请输入原密码").max(128),
  password: z.string().min(6, "新密码至少 6 位").max(128, "新密码最多 128 位"),
  confirmPassword: z.string(),
}).refine((v) => v.password === v.confirmPassword, { message: "两次输入的密码不一致", path: ["confirmPassword"] });

type PasswordAuth = {
  signInWithPassword: (values: { email: string; password: string }) => Promise<{ data: { user: { id: string } | null }; error: { message: string } | null }>;
  updateUser: (values: { password: string; current_password: string }) => Promise<{ error: { message: string } | null }>;
  signOut: (options: { scope: "local" }) => Promise<unknown>;
};
export async function changeVerifiedPassword(auth: PasswordAuth, userId: string, email: string, input: z.infer<typeof changePasswordSchema>) {
  const values = changePasswordSchema.parse(input);
  const verified = await auth.signInWithPassword({ email, password: values.currentPassword });
  if (verified.error || verified.data.user?.id !== userId) {
    if (verified.data.user) await auth.signOut({ scope: "local" });
    throw new Error("原密码错误，请重新输入");
  }
  try {
    const { error } = await auth.updateUser({ password: values.password, current_password: values.currentPassword });
    if (error) throw new Error(/weak|leaked/i.test(error.message) ? "新密码太简单或已泄露，请换一个" : "密码修改失败，请稍后重试");
  } finally { await auth.signOut({ scope: "local" }); }
}