import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { SITE_CREDITS_PER_YUAN } from "@/lib/pricing";
import { VipBadge } from "@/components/VipBadge";

export const Route = createFileRoute("/_authenticated/wallet")({
  head: () => ({ meta: [{ title: "充值 · Szsnine" }, { name: "description", content: "购买卡密并兑换积分。" }, { property: "og:title", content: "充值 · Szsnine" }, { property: "og:description", content: "查看 Szsnine 积分余额，购买卡密并兑换积分。" }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: WalletPage,
});

function WalletPage() {
  const qc = useQueryClient();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const { data } = useQuery({
    queryKey: ["wallet"],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      if (!u.user) throw new Error("请先登录");
      const [{ data: p }, { data: s }] = await Promise.all([
        supabase.from("profiles").select("credits,vip").eq("id", u.user.id).maybeSingle(),
        supabase.from("settings").select("recharge_url").eq("id", 1).maybeSingle(),
      ]);
      return { credits: Number(p?.credits ?? 0), vip: !!p?.vip, url: s?.recharge_url ?? "" };
    },
  });
  const { data: records } = useQuery({
    queryKey: ["redeem-records"],
    queryFn: async () => {
      const { data: rows } = await supabase
        .from("redeem_codes")
        .select("code,credits,used_at,balance_after")
        .not("used_at", "is", null)
        .order("used_at", { ascending: false })
        .limit(20);
      return rows ?? [];
    },
  });

  const redeem = async () => {
    if (!code.trim()) return;
    setBusy(true);
    const { data: receipt, error } = await supabase.rpc("redeem_code", { _code: code });
    setBusy(false);
    if (error) { toast.error(error.message); return; }
    const r = receipt as { credits?: number | string; balance_after?: number | string } | null;
    const added = Number(r?.credits ?? 0);
    const after = Number(r?.balance_after ?? 0);
    toast.success(
      added > 0 ? `兑换成功，+${added.toFixed(1)} 积分，当前余额 ${after.toFixed(1)} 积分` : "兑换成功",
      { duration: 6000 },
    );
    setCode("");
    qc.invalidateQueries({ queryKey: ["wallet"] });
    qc.invalidateQueries({ queryKey: ["redeem-records"] });
    window.dispatchEvent(new Event("account-credits-updated"));
  };

  return (
    <main className="mx-auto max-w-xl space-y-6 px-4 py-10 sm:pl-5 sm:pr-4">
      <div className="rounded-2xl border bg-card p-6 shadow-card">
        <div className="flex items-center gap-2">
          <div className="text-sm text-muted-foreground">当前余额</div>
          {data?.vip && <VipBadge className="ml-auto" />}
        </div>
        <div className="mt-1 font-display text-4xl font-semibold">{data ? data.credits.toFixed(1) : "…"} <span className="text-base font-normal text-muted-foreground">积分</span></div>
      </div>
      <div className="space-y-4 rounded-2xl border bg-card p-6 shadow-card">
        <h2 className="font-semibold">第一步：购买卡密</h2>
        <p className="text-sm text-muted-foreground">10 元 = {10 * SITE_CREDITS_PER_YUAN} 积分</p>
        <Button className="w-full" disabled={!data?.url} onClick={() => window.open(data?.url, "_blank", "noopener")}>
          前往购买卡密 <ExternalLink className="h-4 w-4" />
        </Button>
        {data && !data.url && <p className="text-xs text-muted-foreground">购买链接尚未设置，请联系站长。</p>}
        <h2 className="pt-2 font-semibold">第二步：兑换卡密</h2>
        <div className="flex gap-2">
          <Input placeholder="粘贴卡密，例如 SZ-XXXX-XXXX-XXXX-XXXX" value={code} onChange={(e) => setCode(e.target.value)} />
          <Button onClick={redeem} disabled={busy}>兑换</Button>
        </div>
      </div>
      <div className="space-y-3 rounded-2xl border bg-card p-6 shadow-card">
        <h2 className="font-semibold">兑换记录</h2>
        {!records ? (
          <p className="text-sm text-muted-foreground">读取兑换记录…</p>
        ) : records.length === 0 ? (
          <p className="text-sm text-muted-foreground">还没有兑换过卡密。</p>
        ) : (
          <ul className="divide-y">
            {records.map((r) => (
              <li key={r.code} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span className="font-mono text-xs text-muted-foreground">{r.code}</span>
                <span className="font-semibold">+{Number(r.credits).toFixed(1)} 积分</span>
                <span className="text-xs text-muted-foreground">{r.used_at ? new Date(r.used_at).toLocaleString() : ""}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
  );
}
