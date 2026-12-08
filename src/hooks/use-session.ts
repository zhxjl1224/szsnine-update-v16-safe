import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";

export function useSession() {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setUser(data.session?.user ?? null); setReady(true); });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setUser(s?.user ?? null));
    return () => data.subscription.unsubscribe();
  }, []);
  return { user, ready };
}

export function useProfile(userId: string | undefined) {
  const [credits, setCredits] = useState<number | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [vip, setVip] = useState(false);
  const load = async () => {
    if (!userId) return;
    const [{ data: p }, { data: r }] = await Promise.all([
      supabase.from("profiles").select("credits,vip").eq("id", userId).maybeSingle(),
      supabase.from("user_roles").select("role").eq("user_id", userId).eq("role", "admin").maybeSingle(),
    ]);
    setCredits(p ? Number(p.credits) : 0);
    setVip(!!p?.vip);
    setIsAdmin(!!r);
  };
  useEffect(() => { load(); }, [userId]);
  useEffect(() => {
    const refresh = () => { void load(); };
    window.addEventListener("account-credits-updated", refresh);
    return () => window.removeEventListener("account-credits-updated", refresh);
  }, [userId]);
  return { credits, isAdmin, vip, reload: load };
}
