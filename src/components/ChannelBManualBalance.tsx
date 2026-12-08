import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Pencil, RefreshCw, Save, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { adminChannelBBalance, adminSetChannelBBalance } from "@/lib/app.functions";
import { CHANNEL_B_CREDITS_PER_YUAN } from "@/lib/pricing";

export function ChannelBManualBalance() {
  const read = useServerFn(adminChannelBBalance);
  const save = useServerFn(adminSetChannelBBalance);
  const query = useQuery({ queryKey: ["admin-channel-b-balance"], queryFn: () => read(), refetchInterval: 5000, retry: false });
  const [edit, setEdit] = useState<{ value: string; revision: number } | null>(null);
  const [saving, setSaving] = useState(false);
  async function submit() {
    if (!edit || saving) return;
    if (!edit.value.trim() || !Number.isFinite(Number(edit.value)) || Number(edit.value) < 0) {
      toast.error("请输入非负上游积分"); return;
    }
    setSaving(true);
    try {
      await save({ data: { balance: Number(edit.value), revision: edit.revision } });
      setEdit(null);
      await query.refetch();
      toast.success("渠道B余额已保存");
    } catch (e) { toast.error(e instanceof Error ? e.message : "保存失败"); await query.refetch(); }
    finally { setSaving(false); }
  }
  return <div className="min-w-0 rounded-xl border bg-muted/20 p-4">
    <div className="flex items-center justify-between gap-2">
      <p className="text-xs text-muted-foreground">渠道B 上游余额 · 手动记账</p>
      <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0" aria-label="刷新渠道B余额" title="刷新渠道B余额" disabled={query.isFetching} onClick={() => void query.refetch()}>
        <RefreshCw className={`h-3.5 w-3.5 ${query.isFetching ? "animate-spin" : ""}`} />
      </Button>
    </div>
    <div className="mt-1 flex items-start gap-2">
      <p className="min-w-0 flex-1 break-words font-display text-xl font-semibold">
        {query.error ? "读取失败" : !query.data ? "读取中…" : query.data.balance == null ? "未设置" : `${Number(query.data.balance).toLocaleString("zh-CN", { maximumFractionDigits: 6 })} 积分`}
      </p>
      {!edit && <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0" aria-label="设置渠道B余额" title="设置渠道B余额" disabled={!query.data} onClick={() => {
        if (query.data) setEdit({ value: query.data.balance == null ? "" : String(query.data.balance), revision: query.data.revision });
      }}><Pencil className="h-3.5 w-3.5" /></Button>}
    </div>
    <p className="mt-1 text-xs text-muted-foreground">1元 = {CHANNEL_B_CREDITS_PER_YUAN} 上游积分</p>
    {edit && <form className="mt-3 space-y-2" onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <Label htmlFor="channel-b-balance" className="text-xs">上游可用积分（不含冻结）</Label>
      <div className="flex min-w-0 items-center gap-1">
        <Input id="channel-b-balance" type="number" min="0" step="0.000001" className="min-w-0 flex-1" value={edit.value} disabled={saving} onChange={(e) => setEdit({ ...edit, value: e.target.value })} />
        <Button type="submit" size="icon" variant="outline" className="shrink-0" disabled={saving} aria-label="保存渠道B余额" title="保存渠道B余额"><Save className="h-4 w-4" /></Button>
        <Button type="button" size="icon" variant="ghost" className="shrink-0" disabled={saving} aria-label="取消余额修改" title="取消" onClick={() => setEdit(null)}><X className="h-4 w-4" /></Button>
      </div>
      {query.data && query.data.revision !== edit.revision && <p className="text-xs text-destructive">余额已变化，请取消后重新核对并填写。</p>}
    </form>}
  </div>;
}