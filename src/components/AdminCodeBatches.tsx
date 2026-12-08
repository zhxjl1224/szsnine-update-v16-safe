import { useMemo, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Archive, ChevronDown, Copy, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { adminDeleteCodes, adminArchiveCodes, adminArchivedCodes, adminReadCodeBatch, adminEditCodeBatch } from "@/lib/app.functions";
import { batchEditSchema, planBatchEdit, type BatchCard } from "@/lib/code-price";
import { SITE_CREDITS_PER_YUAN } from "@/lib/pricing";

type Code = { id: string; code: string; credits: number; used_by: string | null; used_at: string | null; created_at: string; batch_id: string | null; price_yuan: number | null; credited_at?: string | null; balance_before?: number | null; balance_after?: number | null };

export function tierLabel(c: { credits: number; price_yuan: number | null }) {
  const price = c.price_yuan ?? Number(c.credits) / SITE_CREDITS_PER_YUAN;
  return `${Number(price)}元 ${Number(c.credits)}积分`;
}

export function AdminCodeBatches({ codes, onChanged }: { codes: Code[]; onChanged: () => void }) {
  const del = useServerFn(adminDeleteCodes);
  const archive = useServerFn(adminArchiveCodes);
  const loadArchived = useServerFn(adminArchivedCodes);
  const savePrice = useServerFn(adminEditCodeBatch);
  const readBatch = useServerFn(adminReadCodeBatch);
  const [editing, setEditing] = useState<{ batchId: string; createdAt: string; price: string; credits: string; count: string; rows: BatchCard[]; loaded: boolean } | null>(null);
  const [confirmReduction, setConfirmReduction] = useState(false);
  const [addedCodes, setAddedCodes] = useState<string[]>([]);
  const [savingPrice, setSavingPrice] = useState(false);
  const [view, setView] = useState<"active" | "archived">("active");
  const [busy, setBusy] = useState(false);
  const history = useQuery({ queryKey: ["admin-archived-codes"], queryFn: () => loadArchived(), enabled: view === "archived" });
  const visibleCodes = view === "active" ? codes : history.data ?? [];
  const tiers = useMemo(() => {
    const m = new Map<string, Map<string, Code[]>>();
    for (const c of visibleCodes) {
      const t = tierLabel(c); const b = c.batch_id ?? c.id;
      if (!m.has(t)) m.set(t, new Map());
      const bm = m.get(t); if (!bm) continue; if (!bm.has(b)) bm.set(b, []); bm.get(b)?.push(c);
    }
    return [...m.entries()].sort((a, b) => parseFloat(a[0]) - parseFloat(b[0]));
  }, [visibleCodes]);
  const [tier, setTier] = useState<string>("all");
  const [open, setOpen] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{ kind: "delete" | "archive"; title: string; ids?: string[] | undefined; batchId?: string | undefined; count: number } | null>(null);
  const shown = tier === "all" ? tiers : tiers.filter(([t]) => t === tier);

  const startEditing = async (first: Code) => {
    if (!first.batch_id) return;
    const batchId = first.batch_id;
    setConfirmReduction(false);
    setEditing({ batchId, createdAt: first.created_at, price: "", credits: "", count: "", rows: [], loaded: false });
    try {
      const rows = await readBatch({ data: { batchId } });
      const current = rows.find(r => r.used_by === null) ?? rows[0];
      if (!current) throw new Error("本批次没有卡密");
      setEditing(e => e?.batchId === batchId ? { ...e, rows, count: String(rows.length), credits: String(current.credits), price: String(current.price_yuan ?? Number(current.credits) / SITE_CREDITS_PER_YUAN), loaded: true } : e);
    } catch (e) { toast.error((e as Error).message); setEditing(null); }
  };

  const submitPrice = async (confirmed = false) => {
    if (!editing?.loaded || savingPrice) return;
    let plan;
    try { plan = planBatchEdit(editing.rows, Number(editing.count)); }
    catch (e) { toast.error((e as Error).message); return; }
    const parsed = batchEditSchema.safeParse({ batchId: editing.batchId, count: Number(editing.count), credits: Number(editing.credits), price: Number(editing.price), deleteIds: plan.removed.map(r => r.id) });
    if (!parsed.success) { toast.error("数量需为1至500的整数；售价和积分需大于0且不超过100000，售价最多两位小数"); return; }
    if (plan.removed.length && !confirmed) { setConfirmReduction(true); return; }
    setSavingPrice(true);
    try {
      const result = await savePrice({ data: parsed.data });
      toast.success(`本批已保存：共 ${result.count} 张，新增 ${result.added} 张，删除 ${result.removed} 张未用卡密`);
      setAddedCodes(result.codes); setConfirmReduction(false); setEditing(null); setTier("all"); onChanged(); void history.refetch();
    } catch (e) { toast.error((e as Error).message); } finally { setSavingPrice(false); }
  };

  const run = async () => {
    if (!confirm || busy) return;
    setBusy(true);
    try {
      const selection = { ids: confirm.ids, batchId: confirm.batchId };
      if (confirm.kind === "archive") { const r = await archive({ data: selection }); toast.success(`已归档 ${r.archived} 张已用卡密`); }
      else { const r = await del({ data: selection }); toast.success(`已删除 ${r.deleted} 张未使用卡密`); }
      setConfirm(null); onChanged(); void history.refetch();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <Button size="sm" variant={view === "active" ? "default" : "outline"} onClick={() => { setView("active"); setTier("all"); }}>当前卡密</Button>
        <Button size="sm" variant={view === "archived" ? "default" : "outline"} onClick={() => { setView("archived"); setTier("all"); }}><Archive className="h-4 w-4" />归档记录</Button>
      </div>
      {history.isLoading && view === "archived" && <p className="text-sm text-muted-foreground">读取归档记录…</p>}
      {history.error && view === "archived" && <p className="text-sm text-destructive">归档记录读取失败</p>}
      <div className="flex flex-wrap gap-2">
        {[["all", `全部 ${visibleCodes.length}`] as const, ...tiers.map(([t, bm]) => [t, `${t} · ${[...bm.values()].flat().length}张`] as const)].map(([k, l]) => (
          <Button key={k} size="sm" variant={tier === k ? "default" : "outline"} onClick={() => setTier(k)}>{l}</Button>
        ))}
      </div>
      {shown.map(([t, bm]) => (
        <div key={t} className="space-y-2">
          <h3 className="text-sm font-semibold">{t}</h3>
          {[...bm.entries()].map(([bid, list]) => {
            const unused = list.filter((c) => !c.used_by);
            const used = list.filter((c) => c.used_by && c.used_at);
            const first = list[0];
            if (!first) return null;
            const isOpen = open === bid;
            return (
              <div key={bid} className="rounded-xl border bg-muted/20">
                <div className="flex flex-wrap items-center gap-2 p-3 text-sm">
                  <Button variant="ghost" className="h-auto flex-1 flex-wrap justify-start text-left" onClick={() => setOpen(isOpen ? null : bid)}>
                    <ChevronDown className={`h-4 w-4 transition-transform ${isOpen ? "" : "-rotate-90"}`} />
                    <span>批次生成时间：{new Date(first.created_at).toLocaleString()}</span>
                    <span className="text-muted-foreground">共 {list.length} 张 · 未用 {unused.length} · 已用 {used.length}</span>
                  </Button>
                  <Button size="sm" variant="outline" disabled={!first.batch_id || savingPrice} onClick={() => { void startEditing(first); }}><Pencil className="h-4 w-4" />修改</Button>
                  <Button size="sm" variant="outline" disabled={!unused.length} onClick={() => { navigator.clipboard.writeText(unused.map((c) => c.code).join("\n")); toast.success("已复制本批未使用卡密"); }}><Copy className="h-4 w-4" />复制未用</Button>
                  {view === "active" && <Button size="sm" variant="outline" disabled={!used.length || busy} onClick={() => setConfirm({ kind: "archive", title: `归档本批已用卡密（${t}）`, batchId: first.batch_id ?? undefined, ids: first.batch_id ? undefined : used.map((c) => c.id), count: used.length })}><Archive className="h-4 w-4" />归档本批已用</Button>}
                  {view === "active" && <Button size="sm" variant="outline" disabled={!unused.length || busy} onClick={() => setConfirm({ kind: "delete", title: `删除本批未用卡密（${t}）`, batchId: first.batch_id ?? undefined, ids: first.batch_id ? undefined : unused.map((c) => c.id), count: unused.length })}><Trash2 className="h-4 w-4" />删除本批未用</Button>}
                </div>
                {isOpen && (
                  <div className="overflow-x-auto border-t px-3 pb-2">
                    <table className="w-full text-left text-sm">
                      <tbody>{list.map((c) => (
                        <tr key={c.id} className="border-t first:border-t-0">
                          <td className="py-2 pr-4 font-mono text-xs">{c.code}</td>
                          <td className="py-2 pr-4 text-xs">{c.used_by ? `已用 ${new Date(c.used_at ?? c.created_at).toLocaleString()}` : "未使用"}</td>
                          <td className="py-2 pr-4 text-xs">{c.credited_at ? `已到账 +${c.credits}（${c.balance_before} → ${c.balance_after}）` : c.used_by ? "旧记录：无独立到账凭证" : "—"}</td>
                          <td className="py-2 text-right">{!c.used_by && <Button size="sm" variant="ghost" aria-label="删除卡密" onClick={() => setConfirm({ kind: "delete", title: "删除这张卡密", ids: [c.id], count: 1 })}><Trash2 className="h-4 w-4" /></Button>}</td>
                        </tr>))}</tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ))}
      <Dialog open={!!editing} onOpenChange={(o) => { if (!o && !savingPrice) setEditing(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>修改本批卡密</DialogTitle>
            <DialogDescription>{editing && new Date(editing.createdAt).toLocaleString()} 生成的批次（含归档）。售价整批更新；每张积分仅修改未兑换卡密，已到账积分不变。店铺需同步价格和库存。</DialogDescription>
          </DialogHeader>
          <form onSubmit={(e) => { e.preventDefault(); void submitPrice(); }} className="space-y-4">
            {!editing?.loaded && <p className="text-sm text-muted-foreground">读取完整批次…</p>}
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="space-y-2"><Label htmlFor="batch-count">批次总数量</Label><Input id="batch-count" type="number" min="1" max="500" step="1" required disabled={savingPrice || !editing?.loaded} value={editing?.count ?? ""} onChange={(e) => setEditing(current => current ? { ...current, count: e.target.value } : null)} /></div>
              <div className="space-y-2"><Label htmlFor="batch-unit-price">单张售价（元）</Label><Input id="batch-unit-price" type="number" min="0.01" max="100000" step="0.01" required disabled={savingPrice || !editing?.loaded} value={editing?.price ?? ""} onChange={(e) => setEditing(current => current ? { ...current, price: e.target.value } : null)} /></div>
              <div className="space-y-2"><Label htmlFor="batch-credits">每张积分</Label><Input id="batch-credits" type="number" min="0.01" max="100000" step="any" required disabled={savingPrice || !editing?.loaded} value={editing?.credits ?? ""} onChange={(e) => setEditing(current => current ? { ...current, credits: e.target.value } : null)} /></div>
            </div>
            <DialogFooter><Button type="button" variant="outline" disabled={savingPrice} onClick={() => setEditing(null)}>取消</Button><Button type="submit" disabled={savingPrice || !editing?.loaded}>{savingPrice ? "保存中…" : "保存整批修改"}</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <AlertDialog open={confirmReduction} onOpenChange={(o) => { if (!savingPrice) setConfirmReduction(o); }}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>确认减少本批数量</AlertDialogTitle><AlertDialogDescription>下列未用卡密将永久删除，不能再兑换；已兑换卡密不删除。若已放到店铺，必须同步下架。</AlertDialogDescription></AlertDialogHeader>
          <pre className="max-h-48 overflow-auto rounded-md bg-muted p-3 text-xs">{editing && editing.rows.filter(r => r.used_by === null).sort((a,b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id)).slice(0, Math.max(0, editing.rows.length - Number(editing.count))).map(r => r.code).join("\n")}</pre>
          <AlertDialogFooter><AlertDialogCancel disabled={savingPrice}>返回修改</AlertDialogCancel><AlertDialogAction disabled={savingPrice} onClick={(e) => { e.preventDefault(); void submitPrice(true); }}>{savingPrice ? "保存中…" : "确认删除并保存"}</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {addedCodes.length > 0 && <div className="space-y-2"><Button size="sm" variant="outline" onClick={() => { void navigator.clipboard.writeText(addedCodes.join("\n")); toast.success("已复制本次新增卡密"); }}><Copy className="h-4 w-4" />复制本次新增 {addedCodes.length} 张</Button><pre className="max-h-48 overflow-auto rounded-md bg-muted p-3 text-xs">{addedCodes.join("\n")}</pre></div>}
      <AlertDialog open={!!confirm} onOpenChange={(o) => { if (!o) setConfirm(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>{confirm?.title}</AlertDialogTitle>
            <AlertDialogDescription>{confirm?.kind === "archive" ? `将归档本批 ${confirm.count} 张已用卡密，未用卡密不变，已到账积分不变。兑换凭证和卡密找回密码继续保留，可在归档记录中查看。` : `将删除 ${confirm?.count} 张未使用的卡密，删除后无法兑换。已用卡密保留；如果已上架店铺，请同步下架。`}</AlertDialogDescription></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel disabled={busy}>取消</AlertDialogCancel><AlertDialogAction disabled={busy} onClick={(e) => { e.preventDefault(); void run(); }}>{busy ? "处理中…" : confirm?.kind === "archive" ? "确认归档" : "确认删除"}</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
