import { useState } from "react";
import { RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export function TaskRefreshButton({ onRefresh }: { onRefresh: () => Promise<unknown> }) {
  const [busy, setBusy] = useState(false);
  return <Button variant="ghost" size="icon" className="h-7 w-7 shrink-0" aria-label="刷新任务列表" title="刷新任务列表" disabled={busy} onClick={async () => {
    setBusy(true);
    try { await onRefresh(); } catch { toast.error("刷新失败，请稍后重试"); } finally { setBusy(false); }
  }}><RefreshCw className={`h-4 w-4 ${busy ? "animate-spin" : ""}`} /></Button>;
}