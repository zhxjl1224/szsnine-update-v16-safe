import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { changePasswordSchema, changeVerifiedPassword } from "@/lib/change-password";

export const changeMyPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => changePasswordSchema.parse(input))
  .handler(async ({ data, context }) => {
    const { data: identity, error } = await context.supabase.auth.getUser();
    if (error || !identity.user?.email || identity.user.id !== context.userId) throw new Error("登录已失效，请重新登录");
    const url = process.env["SUPABASE_URL"];
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
    if (!url || !key) throw new Error("账户服务暂不可用");
    // Isolated password verification never changes the browser's current session.
    const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: (input, init) => {
      const headers = new Headers(init?.headers);
      if (key.startsWith("sb_") && headers.get("Authorization") === `Bearer ${key}`) headers.delete("Authorization");
      headers.set("apikey", key);
      return fetch(input, { ...init, headers });
    } } });
    await changeVerifiedPassword(client.auth, context.userId, identity.user.email, data);
    return { ok: true };
  });