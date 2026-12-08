import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

async function isAdmin(context: { supabase: any; userId: string }) {
  const { data } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  return data === true;
}

export const adminGuardStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    if (!(await isAdmin(context))) return { admin: false as const };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { guardPassed, requestIp } = await import("./admin-guard.server");
    const { data: g } = await supabaseAdmin.from("admin_guard").select("question,trusted_ip,locked_until").eq("user_id", context.userId).maybeSingle();
    const passed = await guardPassed(supabaseAdmin, context.userId, (context.claims as any)?.session_id);
    return { admin: true as const, configured: !!g, passed, question: passed ? g?.question ?? null : g?.question ?? null, trustedIp: passed ? g?.trusted_ip ?? null : null, currentIp: passed ? requestIp() : null, lockedUntil: g?.locked_until ?? null };
  });

export const adminGuardVerify = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { answer: string }) => z.object({ answer: z.string().min(1).max(200) }).parse(d))
  .handler(async ({ context, data }) => {
    if (!(await isAdmin(context))) throw new Error("无权限");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { checkAnswer, requestIp } = await import("./admin-guard.server");
    const { data: g } = await supabaseAdmin.from("admin_guard").select("answer_hash,failed_count,locked_until").eq("user_id", context.userId).maybeSingle();
    if (!g) return { ok: true };
    if (g.locked_until && new Date(g.locked_until) > new Date()) throw new Error("答错次数太多，请 15 分钟后再试");
    if (!(await checkAnswer(data.answer, g.answer_hash))) {
      const n = g.failed_count + 1;
      await supabaseAdmin.from("admin_guard").update({ failed_count: n >= 5 ? 0 : n, locked_until: n >= 5 ? new Date(Date.now() + 15 * 60e3).toISOString() : null }).eq("user_id", context.userId);
      throw new Error(n >= 5 ? "答错次数太多，请 15 分钟后再试" : `答案不对，还可以再试 ${5 - n} 次`);
    }
    const sid = (context.claims as any)?.session_id as string | undefined;
    if (!sid) throw new Error("登录状态异常，请重新登录");
    await supabaseAdmin.from("admin_guard").update({ failed_count: 0, locked_until: null }).eq("user_id", context.userId);
    await supabaseAdmin.from("admin_guard_passes").upsert({ session_id: sid, user_id: context.userId, ip: requestIp() });
    // A correct answer means this is the owner's current machine: trust its IP so it is not asked again.
    const ipNow = requestIp(); if (ipNow) await supabaseAdmin.from("admin_guard").update({ trusted_ip: ipNow }).eq("user_id", context.userId);
    return { ok: true };
  });

/** Set/replace question + answer and trust the IP this request comes from. Requires the guard to be passed already. */
export const adminGuardSetup = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { question: string; answer: string }) => z.object({ question: z.string().trim().min(2).max(100), answer: z.string().trim().min(1).max(200) }).parse(d))
  .handler(async ({ context, data }) => {
    const { assertAdminGuarded, hashAnswer, requestIp } = await import("./admin-guard.server");
    await assertAdminGuarded(context as any);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const ip = requestIp();
    if (!ip) throw new Error("读取不到当前网络地址，暂时无法设置");
    const { error } = await supabaseAdmin.from("admin_guard").upsert({ user_id: context.userId, question: data.question, answer_hash: await hashAnswer(data.answer), trusted_ip: ip, failed_count: 0, locked_until: null, updated_at: new Date().toISOString() });
    if (error) throw new Error("保存失败，请重试");
    return { trustedIp: ip };
  });

export const adminGuardTrustHere = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { assertAdminGuarded, requestIp } = await import("./admin-guard.server");
    await assertAdminGuarded(context as any);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const ip = requestIp();
    await supabaseAdmin.from("admin_guard").update({ trusted_ip: ip }).eq("user_id", context.userId);
    return { trustedIp: ip };
  });
