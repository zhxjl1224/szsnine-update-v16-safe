import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { adminHandleAlert, adminChannelAlerts, adminCheckChannelsNow, adminSaveChannelSetting } from "@/lib/channel-alerts.functions";
import { CHANNEL_NAMES } from "@/lib/channel-alerts";

const KEY = ["admin-channel-alerts"];
export function useChannelAlerts(enabled: boolean) {
  const fn = useServerFn(adminChannelAlerts);
  return useQuery({ queryKey: KEY, queryFn: () => fn(), enabled, refetchInterval: 60000 });
}

/** Owner-only header bell: pops up when a channel goes down or runs low, naming the channel. */
export function AdminAlerts({ enabled, userId }: { enabled: boolean; userId: string }) {
  const { data } = useChannelAlerts(enabled);
  const open = data?.alerts.filter((a) => !a.resolved_at && !a.handled_at) ?? [];
  const [show, setShow] = useState(false);
  const storageKey = `szsnine:admin-alerts:${userId}`;
  const signature = open.map((a) => a.id).sort().join(",");
  useEffect(() => {
    if (!signature) return;
    let seen = "";
    try { seen = localStorage.getItem(storageKey) ?? ""; } catch { /* ignore */ }
    if (open.some((a) => !seen.split(",").includes(a.id))) setShow(true);
  }, [signature]);
  const close = (v: boolean) => {
    setShow(v);
    if (!v) try { localStorage.setItem(storageKey, signature); } catch { /* ignore */ }
  };
  const client = useQueryClient();
  const handleFn = useServerFn(adminHandleAlert);
  const handle = async (ids: string[]) => {
    try { await handleFn({ data: { ids } }); await client.invalidateQueries({ queryKey: KEY }); toast.success("已标记为已处理"); }
    catch (e) { toast.error((e as Error).message); }
  };
  if (!enabled) return null;
  return <>
    <Button variant="ghost" size="icon" className="relative h-8 w-8 shrink-0 sm:h-9 sm:w-9" aria-label="渠道异常提醒" title="站长提醒" onClick={() => setShow(true)}>
      <AlertTriangle className={`h-4 w-4 ${open.length ? "text-destructive" : ""}`} />
      {open.length > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] leading-none text-destructive-foreground">{open.length}</span>}
    </Button>
    <Dialog open={show} onOpenChange={close}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>站长提醒</DialogTitle><DialogDescription>只有站长能看到。系统每10分钟自动检查一次各渠道，恢复后提醒会自动消失。</DialogDescription></DialogHeader>
        <AlertList alerts={data?.alerts ?? []} onHandle={(id) => void handle([id])} />
        <div className="flex justify-end gap-2 border-t border-border pt-3">
          <Button variant="outline" onClick={() => close(false)}>稍后处理</Button>
          {open.length > 0 && <Button onClick={() => void handle(open.map((a) => a.id))}>全部已处理</Button>}
        </div>
      </DialogContent>
    </Dialog>
  </>;
}

type AlertRow = { id: string; message: string; created_at: string; resolved_at: string | null; handled_at: string | null; kind: string };
function AlertList({ alerts, onHandle }: { alerts: AlertRow[]; onHandle: (id: string) => void }) {
  const open = alerts.filter((a) => !a.resolved_at && !a.handled_at);
  const past = alerts.filter((a) => a.resolved_at || a.handled_at).slice(0, 20);
  return <div className="max-h-[60dvh] space-y-4 overflow-y-auto text-sm">
    <div className="space-y-2">
      <h3 className="font-semibold">当前问题</h3>
      {open.length === 0 ? <p className="text-muted-foreground">没有待处理的问题</p> : open.map((a) => (
        <div key={a.id} className="rounded-md border border-destructive/40 bg-destructive/10 p-3">
          <p className="font-medium text-destructive">{a.kind === "down" ? "连接失败" : "余额不足"}</p>
          <p className="break-words">{a.message}</p>
          <div className="mt-1 flex items-center justify-between gap-2"><p className="text-xs text-muted-foreground">发现时间：{new Date(a.created_at).toLocaleString("zh-CN", { hour12: false })}</p>
            <Button size="sm" variant="outline" className="h-7" onClick={() => onHandle(a.id)}>已处理</Button></div>
        </div>))}
    </div>
    {past.length > 0 && <div className="space-y-2">
      <h3 className="font-semibold">已处理 / 已恢复</h3>
      {past.map((a) => <div key={a.id} className="rounded-md border border-border bg-card p-3 text-muted-foreground">
        <p className="break-words">{a.message}</p>
        <p className="mt-1 text-xs">{new Date(a.created_at).toLocaleString("zh-CN", { hour12: false })} → {a.resolved_at ? `恢复于 ${new Date(a.resolved_at).toLocaleString("zh-CN", { hour12: false })}` : `已处理于 ${new Date(a.handled_at!).toLocaleString("zh-CN", { hour12: false })}`}</p>
      </div>)}
    </div>}
  </div>;
}

/** Admin overview panel: per-channel low-balance lines and a manual check. */
export function ChannelAlertSettings() {
  const { data } = useChannelAlerts(true);
  const client = useQueryClient();
  const saveFn = useServerFn(adminSaveChannelSetting);
  const checkFn = useServerFn(adminCheckChannelsNow);
  const [lines, setLines] = useState<Record<string, string>>({});
  const [checking, setChecking] = useState(false);
  useEffect(() => {
    if (!data) return;
    const next: Record<string, string> = {};
    for (const ch of ["A", "C", "D"]) next[ch] = String(data.settings.find((s) => s.channel === ch)?.low_balance ?? 100);
    setLines(next);
  }, [data]);
  return <div className="space-y-3 rounded-xl border bg-muted/30 p-4">
    <div className="flex flex-wrap items-center gap-3">
      <h2 className="font-display text-base font-semibold">站长提醒</h2>
      <p className="flex-1 text-xs text-muted-foreground">每10分钟自动检查。渠道连不上，或上游余额低于下面的提醒线，右上角会弹窗告诉你是哪个渠道。提醒线填 0 就是不提醒余额。</p>
      <Button size="sm" variant="outline" disabled={checking} onClick={async () => {
        setChecking(true);
        try { const r = await checkFn(); await client.invalidateQueries({ queryKey: KEY }); toast.success(`检查完成：新问题 ${r.opened} 个，已恢复 ${r.resolved} 个`); }
        catch (e) { toast.error((e as Error).message); } finally { setChecking(false); }
      }}><RefreshCw className={`h-4 w-4 ${checking ? "animate-spin" : ""}`} />{checking ? "检查中…" : "立即检查"}</Button>
    </div>
    <div className="grid gap-3 sm:grid-cols-3">
      {(["A", "C", "D"] as const).map((ch) => <div key={ch} className="flex items-end gap-2">
        <div className="flex-1 space-y-1"><label className="text-xs text-muted-foreground">{CHANNEL_NAMES[ch]} 余额提醒线（上游积分）</label>
          <Input inputMode="decimal" value={lines[ch] ?? ""} onChange={(e) => setLines({ ...lines, [ch]: e.target.value })} /></div>
        <Button size="sm" onClick={async () => {
          const n = Number(lines[ch]);
          if (!Number.isFinite(n) || n < 0) { toast.error("请填一个不小于 0 的数字"); return; }
          try { await saveFn({ data: { channel: ch, low_balance: n } }); await client.invalidateQueries({ queryKey: KEY }); toast.success("已保存"); } catch (e) { toast.error((e as Error).message); }
        }}>保存</Button>
      </div>)}
    </div>
    <p className="text-xs text-muted-foreground">渠道B 上游不提供余额，只检查能不能连上。</p>
  </div>;
}
