import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { adminGuardSetup, adminGuardStatus, adminGuardTrustHere, adminGuardVerify } from "@/lib/admin-guard.functions";

export const guardQuery = { queryKey: ["admin-guard"], staleTime: 60_000 } as const;

function useGuardStatus() {
  const status = useServerFn(adminGuardStatus);
  return useQuery({ ...guardQuery, queryFn: () => status() });
}

/** Blocks the whole site for the owner on an untrusted network until the security question is answered. */
export function AdminGuardGate() {
  const { data } = useGuardStatus();
  const verify = useServerFn(adminGuardVerify);
  const qc = useQueryClient();
  const [answer, setAnswer] = useState("");
  const [busy, setBusy] = useState(false);
  if (!data || !data.admin || !data.configured || data.passed) return null;
  const submit = async () => {
    if (!answer.trim()) return;
    setBusy(true);
    try { await verify({ data: { answer } }); setAnswer(""); toast.success("验证通过"); await qc.invalidateQueries(); }
    catch (e) { toast.error(e instanceof Error ? e.message : "验证失败"); }
    finally { setBusy(false); }
  };
  return (
    <Dialog open>
      <DialogContent className="max-w-sm [&>button]:hidden" onEscapeKeyDown={(e) => e.preventDefault()} onPointerDownOutside={(e) => e.preventDefault()} onInteractOutside={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><ShieldCheck className="h-5 w-5 text-primary-accent" />站长身份验证</DialogTitle>
          <DialogDescription>检测到你在新的设备或网络登录，请回答验证问题。</DialogDescription>
        </DialogHeader>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
          <div className="rounded-md border bg-muted/40 px-3 py-2 text-sm">{data.question}</div>
          <Input autoFocus type="password" autoComplete="new-password" placeholder="输入答案" value={answer} onChange={(e) => setAnswer(e.target.value)} />
          <div className="flex justify-between gap-2">
            <Button type="button" variant="ghost" onClick={() => void supabase.auth.signOut().then(() => { window.location.href = "/auth"; })}>退出登录</Button>
            <Button type="submit" disabled={busy || !answer.trim()}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}验证</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Admin panel: set the question/answer and see which network is trusted. */
export function AdminGuardSettings() {
  const { data, isLoading } = useGuardStatus();
  const setup = useServerFn(adminGuardSetup);
  const trust = useServerFn(adminGuardTrustHere);
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [a, setA] = useState("");
  const [a2, setA2] = useState("");
  const [busy, setBusy] = useState(false);
  if (isLoading || !data?.admin) return <Loader2 className="h-5 w-5 animate-spin text-primary-accent" />;
  const save = async () => {
    if (a.trim() !== a2.trim()) { toast.error("两次输入的答案不一致"); return; }
    setBusy(true);
    try { await setup({ data: { question: q, answer: a } }); setQ(""); setA(""); setA2(""); toast.success("已保存，并已信任这台电脑当前的网络"); await qc.invalidateQueries({ queryKey: guardQuery.queryKey }); }
    catch (e) { toast.error(e instanceof Error ? e.message : "保存失败"); }
    finally { setBusy(false); }
  };
  return (
    <div className="max-w-xl space-y-5">
      <div className="space-y-1 text-sm">
        <div className="font-medium">站长登录验证</div>
        <p className="text-muted-foreground">在受信任的网络登录不用验证；换设备或换网络登录时，会先弹出你设置的问题，答对才能进入。每次换网络都会重新询问。</p>
      </div>
      <div className="rounded-lg border px-3 py-2 text-sm space-y-1">
        <div>状态：{data.configured ? <span className="text-primary-accent">已开启</span> : <span className="text-muted-foreground">未开启</span>}</div>
        {data.configured && <div>验证问题：{data.question}</div>}
        {data.configured && <div>受信任网络：<span className="font-mono">{data.trustedIp ?? "—"}</span></div>}
        <div>当前网络：<span className="font-mono">{data.currentIp ?? "读取不到"}</span></div>
        {data.configured && data.currentIp && data.currentIp !== data.trustedIp && <Button size="sm" variant="outline" className="mt-1" onClick={async () => { await trust(); toast.success("已改为信任当前网络"); await qc.invalidateQueries({ queryKey: guardQuery.queryKey }); }}>改为信任当前网络</Button>}
      </div>
      <div className="space-y-3">
        <div className="space-y-1.5"><Label htmlFor="g-q">验证问题</Label><Input id="g-q" maxLength={100} placeholder="例如：我第一辆车是什么牌子？" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        <div className="space-y-1.5"><Label htmlFor="g-a">答案</Label><Input id="g-a" type="password" autoComplete="new-password" maxLength={200} value={a} onChange={(e) => setA(e.target.value)} /></div>
        <div className="space-y-1.5"><Label htmlFor="g-a2">再输一次答案</Label><Input id="g-a2" type="password" autoComplete="new-password" maxLength={200} value={a2} onChange={(e) => setA2(e.target.value)} /></div>
        <p className="text-xs text-muted-foreground">答案加密保存，谁都看不到原文；不区分大小写和空格。保存时会把这台电脑当前的网络设为受信任。</p>
        <Button disabled={busy || q.trim().length < 2 || !a.trim()} onClick={save}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}{data.configured ? "更新问题和答案" : "开启登录验证"}</Button>
      </div>
    </div>
  );
}
