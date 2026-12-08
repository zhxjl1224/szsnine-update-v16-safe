import { AdminGuardSettings } from "@/components/AdminGuard";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Copy, Crown, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { adminDeleteUser, adminSetUserBan, adminSetUserVip, adminRenameUser, adminBalances, adminGenerateCodes, adminOverview, adminUpdateSettings } from "@/lib/app.functions";
import { SITE_CREDITS_PER_YUAN, STATUS_LABEL } from "@/lib/pricing";
import { AnnouncementSettings } from "@/components/AnnouncementSettings";
import { CreditAdjustmentDialog } from "@/components/CreditAdjustmentDialog";
import { AdminCodeLookup } from "@/components/AdminCodeLookup";
import { AdminTaskTables } from "@/components/AdminTaskTables";
import { ModelPricingPanel } from "@/components/ModelPricingPanel";
import { ChannelAlertSettings } from "@/components/AdminAlerts";
import { ChannelHealthPanel } from "@/components/ChannelHealthPanel";
import { AdminCodeBatches } from "@/components/AdminCodeBatches";
import { AdminApiKeysPanel } from "@/components/AdminApiKeysPanel";
import { ChannelBManualBalance } from "@/components/ChannelBManualBalance";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({ meta: [{ title: "后台 · Szsnine" }, { name: "description", content: "Szsnine 站长管理后台，管理用户、卡密和价格。" }, { property: "og:title", content: "后台 · Szsnine" }, { property: "og:description", content: "Szsnine 用户、卡密和价格管理。" }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: AdminPage,
});

function AdminPage() {
  const overview = useServerFn(adminOverview);
  const gen = useServerFn(adminGenerateCodes);
  const save = useServerFn(adminUpdateSettings);
  const banFn = useServerFn(adminSetUserBan);
  const deleteFn = useServerFn(adminDeleteUser);
  const vipFn = useServerFn(adminSetUserVip);
  const renameFn = useServerFn(adminRenameUser);
  const [rename, setRename] = useState<{ id: string; value: string; old: string } | null>(null);
  const [renaming, setRenaming] = useState(false);
  const toggleVip = async (id: string, vip: boolean) => { try { await vipFn({ data: { userId: id, vip } }); toast.success(vip ? "已设为 VIP" : "已取消 VIP"); void refetch(); } catch (e) { toast.error((e as Error).message); } };
  const runRename = async () => {
    if (!rename) return; setRenaming(true);
    try { const r = await renameFn({ data: { userId: rename.id, username: rename.value } }); toast.success(`用户名已改为 ${r.username}，对方需用新用户名登录`); setRename(null); void refetch(); }
    catch (e) { toast.error((e as Error).message); } finally { setRenaming(false); }
  };
  const [confirmAction, setConfirmAction] = useState<{ kind: "ban" | "unban" | "delete"; id: string; name: string } | null>(null);
  const runConfirm = async () => {
    if (!confirmAction) return;
    const { kind, id } = confirmAction;
    try {
      if (kind === "delete") { await deleteFn({ data: { userId: id } }); toast.success("用户已删除"); }
      else { const r = await banFn({ data: { userId: id, banned: kind === "ban" } }); toast.success(kind === "ban" ? `已封禁，同时封了 ${r.ipCount} 个IP` : "已解除封禁"); }
      setConfirmAction(null); void refetch();
    } catch (e) { toast.error((e as Error).message); }
  };
  const [adjustAccount, setAdjustAccount] = useState<{ id: string; name: string; credits: number } | null>(null);
  const { data, error, isLoading, refetch } = useQuery({ queryKey: ["admin"], queryFn: () => overview(), retry: false });

  const balancesFn = useServerFn(adminBalances);
  const balances = useQuery({ queryKey: ["admin-balances"], queryFn: () => balancesFn(), retry: false, staleTime: 60_000, enabled: !!data });
  const bal = (r?: { ok: boolean; text?: string; error?: string }) => balances.isFetching && !r ? "读取中…" : !r ? "—" : r.ok ? r.text ?? "—" : `读取失败：${r.error}`;
  const [markup, setMarkup] = useState("1");
  const [url, setUrl] = useState("");
  const [count, setCount] = useState("10");
  const [credits, setCredits] = useState("100");
  const [price, setPrice] = useState("10");
  const [newCodes, setNewCodes] = useState<string[]>([]);
  useEffect(() => { if (data) { setMarkup(String(data.settings.markup)); setUrl(data.settings.recharge_url); } }, [data]);

  if (isLoading) return <div className="grid min-h-[60vh] place-items-center"><Loader2 className="h-6 w-6 animate-spin text-primary-accent" /></div>;
  if (error || !data) return <p className="p-10 text-center text-muted-foreground">无权访问</p>;

  const used = data.codes.filter((c) => c.used_by).length;

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:pl-5 sm:pr-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-display text-2xl font-semibold">站长后台</h1>
        <span className="text-sm text-muted-foreground">用户 {data.users.length} · 卡密已用 {used}/{data.codes.length}</span>
      </div>

      <Tabs defaultValue="overview">
        <TabsList className="h-auto flex-wrap"><TabsTrigger value="overview">上游与渠道</TabsTrigger><TabsTrigger value="users">用户</TabsTrigger><TabsTrigger value="codes">卡密</TabsTrigger><TabsTrigger value="tasks">任务</TabsTrigger><TabsTrigger value="models">模型定价</TabsTrigger><TabsTrigger value="api">API 管理</TabsTrigger><TabsTrigger value="announcement">公告</TabsTrigger><TabsTrigger value="security">登录安全</TabsTrigger></TabsList>

        <TabsContent value="overview" className="space-y-6 rounded-2xl border bg-card p-6 shadow-card">
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm" onClick={() => balances.refetch()} disabled={balances.isFetching}><RefreshCw className={`h-4 w-4 ${balances.isFetching ? "animate-spin" : ""}`} />{balances.isFetching ? "正在读取…" : "一键读取上游余额"}</Button>
            {balances.data && <span className="text-xs text-muted-foreground">上次读取：{new Date(balances.data.checkedAt).toLocaleTimeString()}</span>}
            <span className="ml-auto rounded-lg border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs text-primary-accent">本站：1元 = {SITE_CREDITS_PER_YUAN} 站内积分</span>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="渠道A 上游余额" value={bal(balances.data?.a)} ratio="沿用上游原报价" />
            <ChannelBManualBalance />
            <Stat label="渠道C 上游余额" value={bal(balances.data?.c)} ratio="1元 = 100 积分" />
            <Stat label="图片 / Muse 共用上游余额" value={bal(balances.data?.d)} ratio="1元 = 100 积分" />
          </div>
          <ChannelAlertSettings />
          <ChannelHealthPanel />
        </TabsContent>

        <TabsContent value="api" className="rounded-2xl border bg-card p-6 shadow-card"><AdminApiKeysPanel /></TabsContent>
        <TabsContent value="security" className="rounded-2xl border bg-card p-6 shadow-card"><AdminGuardSettings /></TabsContent>

        <TabsContent value="models" className="space-y-5 rounded-2xl border bg-card p-6 shadow-card">
          <div className="flex flex-wrap items-end gap-4 rounded-xl border bg-muted/30 p-4">
            <div className="space-y-1"><Label>价格倍数</Label><Input value={markup} onChange={(e) => setMarkup(e.target.value)} className="w-28" /></div>
            <Button size="sm" onClick={async () => { try { await save({ data: { markup: Number(markup), recharge_url: url.trim() } }); toast.success("价格倍数已保存"); } catch (e) { toast.error((e as Error).message); } }}>保存倍数</Button>
            <p className="min-w-60 flex-1 text-xs leading-relaxed text-muted-foreground">整体加价系数，1.2 即加价 20%。只对下方还没单独定价的模型生效；已单独定价的模型不受影响。</p>
          </div>
          <div className="space-y-1">
            <h2 className="font-display text-base font-semibold">模型单独定价</h2>
            <p className="text-xs text-muted-foreground">上新模型需定价后才对用户开放；上游改价会自动暂停，重新确认价格后恢复。</p>
          </div>
          <ModelPricingPanel />
        </TabsContent>

        <TabsContent value="announcement" className="studio-section"><AnnouncementSettings /></TabsContent>

        <TabsContent value="codes" className="space-y-4 rounded-2xl border bg-card p-6 shadow-card">
          <div className="flex flex-wrap items-end gap-3 rounded-xl border bg-muted/30 p-4">
            <div className="min-w-60 flex-1 space-y-1"><Label>卡密购买链接</Label><p className="text-xs text-muted-foreground">用户在「充值」页点「前往购买卡密」会跳转到这个网址。</p><Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://..." /></div>
            <Button size="sm" onClick={async () => { try { await save({ data: { markup: Number(markup), recharge_url: url.trim() } }); toast.success("购买链接已保存"); } catch (e) { toast.error((e as Error).message); } }}>保存链接</Button>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1"><Label>数量</Label><Input className="w-28" value={count} onChange={(e) => setCount(e.target.value)} /></div>
            <div className="space-y-1"><Label>售价（元）</Label><Input className="w-28" value={price} onChange={(e) => setPrice(e.target.value)} /></div>
            <div className="space-y-1"><Label>每张积分</Label><Input className="w-28" value={credits} onChange={(e) => setCredits(e.target.value)} /></div>
            <Button onClick={async () => {
              try { const r = await gen({ data: { count: Number(count), credits: Number(credits), price: Number(price) } }); setNewCodes(r.codes); toast.success("已生成"); refetch(); }
              catch (e) { toast.error((e as Error).message); }
            }}>生成卡密</Button>
          </div>
          <p className="text-sm text-muted-foreground">生成后自动归入「{Number(price) || "—"}元 {Number(credits) || "—"}积分」档位</p>
          {newCodes.length > 0 && (
            <div className="space-y-2">
              <Button size="sm" variant="outline" onClick={() => { navigator.clipboard.writeText(newCodes.join("\n")); toast.success("已复制，可粘贴到卡密平台"); }}><Copy className="h-4 w-4" />复制新卡密</Button>
              <pre className="max-h-48 overflow-auto rounded-lg bg-muted p-3 text-xs">{newCodes.join("\n")}</pre>
            </div>
          )}
          <AdminCodeBatches codes={data.codes} onChanged={() => void refetch()} />
        </TabsContent>

        <AlertDialog open={!!confirmAction} onOpenChange={(o) => { if (!o) setConfirmAction(null); }}>
          <AlertDialogContent><AlertDialogHeader>
            <AlertDialogTitle>{confirmAction?.kind === "delete" ? "删除用户" : confirmAction?.kind === "ban" ? "封禁用户" : "解除封禁"}：{confirmAction?.name}</AlertDialogTitle>
            <AlertDialogDescription>{confirmAction?.kind === "delete" ? "账号、积分和记录会被删除，对方需要重新注册。此操作无法撤销。" : confirmAction?.kind === "ban" ? "对方将无法登录；他注册和登录用过的IP也会被封，这些IP无法再注册新账号。" : "对方可以重新登录，相关IP也会解封。"}</AlertDialogDescription>
          </AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>取消</AlertDialogCancel><AlertDialogAction onClick={(e) => { e.preventDefault(); void runConfirm(); }}>确定</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
        </AlertDialog>
        <AlertDialog open={!!rename} onOpenChange={(o) => { if (!o) setRename(null); }}>
          <AlertDialogContent><AlertDialogHeader>
            <AlertDialogTitle>修改用户名：{rename?.old}</AlertDialogTitle>
            <AlertDialogDescription>改完后对方要用新用户名登录，密码、积分和作品都不变。</AlertDialogDescription>
          </AlertDialogHeader>
            <Input value={rename?.value ?? ""} maxLength={32} onChange={(e) => setRename((r) => r && { ...r, value: e.target.value })} placeholder="2-32 位中文、字母、数字或下划线" />
            <AlertDialogFooter><AlertDialogCancel>取消</AlertDialogCancel><AlertDialogAction disabled={renaming} onClick={(e) => { e.preventDefault(); void runRename(); }}>{renaming ? "保存中…" : "保存"}</AlertDialogAction></AlertDialogFooter></AlertDialogContent>
        </AlertDialog>
        <TabsContent value="users" className="space-y-4 rounded-2xl border bg-card p-6 shadow-card">
          <AdminCodeLookup />
          <div className="space-y-2">
            {data.users.map((u) => (
              <div key={u.id} className="flex flex-wrap items-center gap-3 border-b py-2 text-sm last:border-0">
                <span className="min-w-48 flex-1 break-all">{u.vip && <span className="admin-vip-tag mr-2 inline-flex items-center gap-0.5 rounded-full px-1.5 text-[10px] font-bold leading-4 align-middle"><Crown className="h-3 w-3" />VIP</span>}{u.username ?? u.email}{u.id === data.currentUserId && <span className="ml-2 text-muted-foreground">（自己）</span>}</span>
                <span className="w-28">{Number(u.credits).toFixed(1)} 积分</span>
                {u.banned_at && <span className="rounded bg-destructive/15 px-2 py-0.5 text-xs text-destructive">已封禁</span>}
                <Button size="sm" variant="outline" onClick={() => setRename({ id: u.id, value: u.username ?? "", old: u.username ?? u.email ?? "用户" })}>改用户名</Button>
                <Button size="sm" variant="outline" className={u.vip ? "studio-selected" : undefined} onClick={() => void toggleVip(u.id, !u.vip)}>{u.vip ? "取消VIP" : "设为VIP"}</Button>
                <Button size="sm" variant="outline" onClick={() => setAdjustAccount({ id: u.id, name: u.username ?? u.email ?? "用户", credits: Number(u.credits) })}>调整积分</Button>
                {u.id !== data.currentUserId && <>
                  <Button size="sm" variant="outline" onClick={() => setConfirmAction({ kind: u.banned_at ? "unban" : "ban", id: u.id, name: u.username ?? u.email ?? "用户" })}>{u.banned_at ? "解除封禁" : "封禁"}</Button>
                  <Button size="sm" variant="destructive" onClick={() => setConfirmAction({ kind: "delete", id: u.id, name: u.username ?? u.email ?? "用户" })}>删除</Button>
                </>}
              </div>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="tasks" className="rounded-2xl border bg-card p-6 shadow-card">
          <AdminTaskTables videos={data.generations} users={data.users} />
        </TabsContent>
      </Tabs>
      {adjustAccount && <CreditAdjustmentDialog account={adjustAccount} onClose={() => setAdjustAccount(null)} />}
    </main>
  );
}

function Stat({ label, value, detail, ratio }: { label: string; value: string; detail?: string; ratio?: string }) {
  return <div className="flex min-w-0 flex-col"><div className="mb-1 px-1 text-center text-[11px] font-medium leading-none text-primary-accent/90">{ratio ?? "\u00A0"}</div><div className="flex flex-1 flex-col rounded-xl border bg-card p-4 shadow-card"><div className="text-xs text-muted-foreground">{label}</div><div className="mt-1 break-words font-display text-xl font-semibold">{value}</div>{detail && <div className="mt-2 text-xs text-muted-foreground">{detail}</div>}</div></div>;
}

function Table({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-xs text-muted-foreground"><tr>{head.map((h) => <th key={h} className="py-2 pr-4 font-medium">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className="border-t">{r.map((c, j) => <td key={j} className="py-2 pr-4 font-mono text-xs">{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}
