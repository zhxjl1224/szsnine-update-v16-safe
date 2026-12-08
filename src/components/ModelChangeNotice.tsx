import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { ModelPricingPanel, useModelPricing, useModelScan, OPEN_MODEL_NOTICE } from "@/components/ModelPricingPanel";
import { Button } from "@/components/ui/button";
import { ModelHistory } from "@/components/ModelHistory";
import { History, RefreshCw, Layers } from "lucide-react";
import { hasUnseenModelNotice, pendingNoticeTokens } from "@/lib/model-notice";

/** Owner-only single entry: auto-pops on new/repriced models; inside are one-click scan, pricing and history. */
export function ModelChangeNotice({ enabled, userId }: { enabled: boolean; userId?: string }) {
  const { data } = useModelPricing(enabled);
  const pendingAll = data?.rows.filter((r) => r.status !== "published").length ?? 0;
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<"changes" | "history">("changes");
  const tokens = pendingNoticeTokens(data?.rows ?? []);
  const signature = JSON.stringify(tokens);
  const storageKey = `szsnine:model-notice:${userId ?? ""}`;
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [loadedKey, setLoadedKey] = useState("");
  useEffect(() => {
    let seen: string[] = [];
    try {
      const parsed: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
      if (Array.isArray(parsed)) seen = parsed.filter((v): v is string => typeof v === "string");
    } catch { /* Storage unavailable: still allow dismissal for this visit. */ }
    setDismissed(seen); setLoadedKey(storageKey); setOpen(false);
  }, [storageKey]);
  useEffect(() => {
    if (!enabled || loadedKey !== storageKey) return;
    if (pending > 0 && hasUnseenModelNotice(tokens, dismissed)) { setView("changes"); setOpen(true); }
  }, [signature, dismissed, loadedKey, storageKey, enabled]);
  const dismiss = () => {
    setOpen(false);
    const seen = [...new Set([...dismissed, ...tokens])];
    setDismissed(seen);
    try { localStorage.setItem(storageKey, JSON.stringify(seen)); } catch { /* Keep in-memory dismissal. */ }
  };
  const handledKey = `szsnine:model-notice-handled:${userId ?? ""}`;
  const [handled, setHandled] = useState<string[]>([]);
  useEffect(() => {
    try { const v: unknown = JSON.parse(localStorage.getItem(handledKey) ?? "[]"); setHandled(Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []); } catch { setHandled([]); }
  }, [handledKey]);
  // The badge stays until the owner marks the current changes handled; new changes bring it back.
  const pending = tokens.filter((t) => !handled.includes(t)).length > 0 ? pendingAll : 0;
  const markHandled = () => {
    const next = [...new Set([...handled, ...tokens])];
    setHandled(next);
    try { localStorage.setItem(handledKey, JSON.stringify(next)); } catch { /* keep in memory */ }
    dismiss();
  };
  const scan = useModelScan();
  useEffect(() => {
    const show = () => { setView("changes"); setOpen(true); };
    window.addEventListener(OPEN_MODEL_NOTICE, show);
    return () => window.removeEventListener(OPEN_MODEL_NOTICE, show);
  }, []);
  if (!enabled) return null;
  return (
    <>
      <Button variant="ghost" size="sm" title="模型变动（站长）" onClick={() => { setView("changes"); setOpen(true); }} aria-label="模型变动" className="relative h-8 w-8 shrink-0 gap-1 rounded-full p-0 text-xs sm:w-auto sm:px-2.5">
        <Layers className="h-4 w-4" /><span className="hidden sm:inline">模型变动</span>
        {pending > 0 && <span className="absolute -right-0.5 -top-0.5 rounded-full bg-destructive px-1 text-[10px] text-destructive-foreground sm:static sm:px-1.5">{pending}</span>}
      </Button>
      <Dialog open={open} onOpenChange={(o) => { if (o) setOpen(true); else dismiss(); }}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>站长提醒：模型变动</DialogTitle>
            <DialogDescription>上新模型定价后才对用户开放；上游改价的模型已暂停，重新定价后恢复。价格已按各渠道比例自动换算。</DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={scan.isPending} onClick={() => scan.mutate()}><RefreshCw className={`h-4 w-4 ${scan.isPending ? "animate-spin" : ""}`} />{scan.isPending ? "检测中…" : "一键检测"}</Button>
            <Button size="sm" variant={view === "changes" ? "secondary" : "outline"} onClick={() => setView("changes")}>待处理 {pendingAll}</Button>
            <Button size="sm" variant={view === "history" ? "secondary" : "outline"} onClick={() => setView("history")}><History className="h-4 w-4" />历史记录</Button>
          </div>
          {view === "changes" ? <ModelPricingPanel pendingOnly /> : <ModelHistory />}
          <div className="sticky bottom-0 flex justify-end border-t bg-background py-3"><div className="flex gap-2"><Button variant="outline" onClick={dismiss}>稍后处理</Button>{pending > 0 && <Button onClick={markHandled}>已处理</Button>}</div></div>
        </DialogContent>
      </Dialog>
    </>
  );
}
