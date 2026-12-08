/* Owner login guard: a trusted IP passes freely; any other IP must answer the owner's own security question
   (per login session + IP). Not configured => no check, so the owner can never be locked out by default. */
import { getRequest } from "@tanstack/react-start/server";
import { clientIp } from "./user-ban";

export const GUARD_REQUIRED = "ADMIN_GUARD_REQUIRED";

const enc = new TextEncoder();
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
export const normalizeAnswer = (a: string) => a.trim().replace(/\s+/g, "").toLowerCase();

async function derive(answer: string, salt: string) {
  const key = await crypto.subtle.importKey("raw", enc.encode(normalizeAnswer(answer)), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: 100000 }, key, 256));
}
export async function hashAnswer(answer: string) {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)).buffer);
  return `${salt}:${await derive(answer, salt)}`;
}
export async function checkAnswer(answer: string, stored: string) {
  const [salt, h] = stored.split(":");
  if (!salt || !h) return false;
  return (await derive(answer, salt)) === h;
}

export function requestIp() { return clientIp(getRequest().headers); }

/** True when this request may use admin powers without answering the question. */
export async function guardPassed(admin: any, userId: string, sessionId: string | undefined) {
  const { data: g } = await admin.from("admin_guard").select("trusted_ip").eq("user_id", userId).maybeSingle();
  if (!g) return true;
  const ip = requestIp();
  // Set up without a known IP: the owner's first visit afterwards becomes the trusted machine.
  if (!g.trusted_ip && ip) { await admin.from("admin_guard").update({ trusted_ip: ip }).eq("user_id", userId).is("trusted_ip", null); return true; }
  if (ip && g.trusted_ip && ip === g.trusted_ip) return true;
  if (!sessionId) return false;
  const { data: p } = await admin.from("admin_guard_passes").select("ip").eq("session_id", sessionId).eq("user_id", userId).maybeSingle();
  return !!p && p.ip === ip;
}

/** Shared admin check: role + login guard. */
export async function assertAdminGuarded(context: { supabase: any; userId: string; claims?: any }) {
  const { data, error } = await context.supabase.rpc("has_role", { _user_id: context.userId, _role: "admin" });
  if (error || data !== true) throw new Error("无权限");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  if (!(await guardPassed(supabaseAdmin, context.userId, context.claims?.session_id))) throw new Error(GUARD_REQUIRED);
}
