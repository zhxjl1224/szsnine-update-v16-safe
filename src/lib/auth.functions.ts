import { createServerFn } from "@tanstack/react-start";
import { registrationSchema, usernameEmail } from "./username-auth";
import { getRequest } from "@tanstack/react-start/server";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { BANNED_MESSAGE, clientIp } from "./user-ban";
import { isLatestCodeOfUser, recoverySchema } from "./password-recovery";

// Public on purpose: registration happens before sign-in. Accounts are created
// already confirmed so username-only users can sign in immediately.
export const registerUser = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => registrationSchema.parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const username = data.username.trim();
    const ip = clientIp(getRequest().headers);
    if (ip) {
      const { data: banned } = await supabaseAdmin.from("banned_ips").select("ip").eq("ip", ip).maybeSingle();
      if (banned) return { ok: false as const, error: BANNED_MESSAGE };
    }
    const { data: created, error } = await supabaseAdmin.auth.admin.createUser({
      email: usernameEmail(username),
      password: data.password,
      email_confirm: true,
      user_metadata: { username },
    });
    if (error) {
      const msg = error.message.toLowerCase();
      if (msg.includes("already") || msg.includes("duplicate") || msg.includes("unique")) {
        return { ok: false as const, error: "用户名已被使用" };
      }
      if (error.code === "weak_password" || msg.includes("weak")) {
        return { ok: false as const, error: "密码太简单或已泄露，请换一个更复杂的密码" };
      }
      console.error("registerUser failed", error);
      return { ok: false as const, error: "注册失败，请稍后再试" };
    }
    if (ip && created?.user) await supabaseAdmin.from("user_ips").upsert({ user_id: created.user.id, ip, last_seen: new Date().toISOString() });
    return { ok: true as const, error: null };
  });

// Records the signed-in user's IP so an admin ban can also block that network.
export const recordLoginIp = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const ip = clientIp(getRequest().headers);
    if (!ip) return { banned: false };
    const { data: isAdmin } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
    if (isAdmin) { await supabaseAdmin.from("user_ips").upsert({ user_id: context.userId, ip, last_seen: new Date().toISOString() }); return { banned: false }; }
    const { data: banned } = await supabaseAdmin.from("banned_ips").select("ip").eq("ip", ip).maybeSingle();
    if (banned) return { banned: true };
    await supabaseAdmin.from("user_ips").upsert({ user_id: context.userId, ip, last_seen: new Date().toISOString() });
    return { banned: false };
  });

// Public: lets a signed-out user reset their password by proving ownership
// with the card code they redeemed most recently. Errors stay generic.
export const recoverPassword = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => recoverySchema.parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const fail = { ok: false as const, error: "卡密不正确或不是该账号最后一次使用的卡密", username: null };
    const code = data.code.trim();
    const { data: row } = await supabaseAdmin.from("redeem_codes").select("code, used_by, used_at").eq("code", code).maybeSingle();
    if (!row?.used_by) return fail;
    const { data: latest } = await supabaseAdmin.from("redeem_codes").select("code, used_by, used_at")
      .eq("used_by", row.used_by).not("used_at", "is", null).order("used_at", { ascending: false }).limit(1).maybeSingle();
    if (!isLatestCodeOfUser(code, row, latest)) return fail;
    const { error } = await supabaseAdmin.auth.admin.updateUserById(row.used_by, { password: data.password });
    if (error) {
      if (error.code === "weak_password" || error.message.toLowerCase().includes("weak")) return { ...fail, error: "密码太简单，请换一个更复杂的密码" };
      console.error("recoverPassword failed", error);
      return { ...fail, error: "重置失败，请稍后再试" };
    }
    const { data: profile } = await supabaseAdmin.from("profiles").select("username").eq("id", row.used_by).maybeSingle();
    return { ok: true as const, error: null, username: (profile?.username as string | null) ?? null };
  });
