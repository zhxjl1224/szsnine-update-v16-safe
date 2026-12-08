import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Copy, Loader2, Play } from "lucide-react";
import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { refreshMyGenerations } from "@/lib/app.functions";
import { STATUS_LABEL } from "@/lib/pricing";
import { RETENTION_NOTICE, taskStartTime, taskDurationText, isPastRetention, retentionLeftText } from "@/lib/task-retention";
import type { Tables } from "@/integrations/supabase/types";
import { TaskVideo } from "@/components/TaskVideo";
import { TaskRefreshButton } from "@/components/TaskRefreshButton";
import { useSession } from "@/hooks/use-session";
import { readMyGenerations } from "@/lib/my-generations";
import { userErrorMessage } from "@/lib/user-error";

export type QueueTask = Tables<"generations">;
const FINAL = ["completed", "failed", "expired"];

export function TaskQueue({ onCopy, disabled, submitting, submissionError }: { onCopy: (task: QueueTask) => void; disabled: boolean; submitting?: string | undefined; submissionError?: string | undefined }) {
  const { user } = useSession();
  const [playing, setPlaying] = useState<QueueTask | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const refresh = useServerFn(refreshMyGenerations);
  const { data, isLoading, refetch } = useQuery({
    queryKey: ["generations", user?.id], enabled: !!user,
    queryFn: () => readMyGenerations(user?.id),
    refetchInterval: (q) => submitting ? 2000 : q.state.data?.some((g) => !FINAL.includes(g.status)) ? 30000 : false,
  });
  useEffect(() => {
    if (!data?.some((g) => !FINAL.includes(g.status))) return;
    let active = true;
    const update = () => { void refresh().then(() => { if (active) void refetch(); }).catch(() => null); };
    update();
    const timer = setInterval(update, 30000);
    return () => { active = false; clearInterval(timer); };
  }, [data?.some((g) => !FINAL.includes(g.status))]);
  const tasks = (data ?? []).filter((t) => !isPastRetention(t.status, t.created_at)).slice(0, 20);
  const hasRunning = tasks.some((t) => !FINAL.includes(t.status));
  useEffect(() => {
    if (!hasRunning) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [hasRunning]);

  return (
    <aside aria-label="任务队列" className="studio-section min-w-0 space-y-3 lg:sticky lg:top-6">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2"><h2 className="min-w-0 font-display text-base font-semibold">任务队列</h2><div className="flex shrink-0 items-center gap-2"><Link to="/history" className="text-xs text-primary-accent">全部作品</Link><TaskRefreshButton onRefresh={async () => { try { await refresh(); } finally { await refetch({ throwOnError: true }); } }} /></div></div>
      <p className="text-xs text-muted-foreground">{RETENTION_NOTICE}</p>
      {submitting && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />{submitting}</p>}
      {submissionError && <p role="alert" className="whitespace-pre-wrap [overflow-wrap:anywhere] text-sm text-destructive">{submissionError}</p>}
      {isLoading ? <Loader2 className="h-5 w-5 animate-spin text-primary-accent" /> : !tasks.length ? <p className="text-sm text-muted-foreground">还没有任务</p> : (
        <ul className="max-h-[70vh] space-y-2 overflow-y-auto pr-1">
          {tasks.map((t) => (
            <li key={t.id} className="task-card min-w-0 p-3">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                <span className="task-card-title min-w-0 truncate">{t.model_name}</span>
                <span className={`task-card-status ${t.status === "completed" ? "is-done" : t.status === "failed" || t.status === "expired" ? "is-fail" : ""}`}>
                  {!FINAL.includes(t.status) && t.progress != null ? `${t.progress}%` : STATUS_LABEL[t.status] ?? t.status}
                </span>
              </div>
              <p className="task-card-meta mt-1">{taskStartTime(t.created_at)}{t.duration != null ? ` · ${t.duration}秒` : ""} · {taskDurationText(t.created_at, t.updated_at, t.status, now)}</p>
              <p className="mt-2 line-clamp-2 break-all text-[13px] leading-relaxed text-foreground/85">{t.prompt || "（无画面描述）"}</p>
              {t.status === "completed" && <div className="mt-2 aspect-square w-full overflow-hidden rounded-lg bg-muted"><TaskVideo id={t.id} previewOnly /></div>}
              {t.error && ["failed", "expired", "delivery_blocked"].includes(t.status) && <p className="mt-2 whitespace-pre-wrap [overflow-wrap:anywhere] text-xs text-destructive">{userErrorMessage(t.error, "生成失败")}</p>}
              {t.refunded && <p className="task-card-meta mt-1">已退回积分</p>}
              {t.status === "delivery_blocked" && <p className="task-card-meta mt-1">退款确认中</p>}
              <div className="task-card-divider mt-3 flex items-center gap-1.5 pt-2.5">
                {t.status === "completed" && <>
                  <Button size="sm" variant="outline" className="task-card-btn h-7 flex-1 text-xs" onClick={() => setPlaying(t)}><Play className="h-3 w-3" />播放</Button>
                  <div className="flex-1"><TaskVideo id={t.id} downloadOnly /></div>
                </>}
                <Button size="sm" variant="outline" title="一键复制提示词" aria-label="一键复制提示词" className={`task-card-btn h-7 gap-1 text-xs ${t.status === "completed" ? "w-8 px-0" : "flex-1"}`} disabled={disabled} onClick={() => onCopy(t)}><Copy className="h-3 w-3" />{t.status !== "completed" && "一键复制提示词"}</Button>
              </div>
              {t.status === "completed" && retentionLeftText(t.created_at) && <p className="task-card-meta mt-2">{retentionLeftText(t.created_at)}后自动清除</p>}
            </li>
          ))}
        </ul>
      )}
      <Dialog open={playing !== null} onOpenChange={(open) => { if (!open) setPlaying(null); }}>
        <DialogContent className="max-w-4xl"><DialogHeader><DialogTitle>{playing?.model_name ?? "视频预览"}</DialogTitle></DialogHeader>
          {playing && <TaskVideo id={playing.id} autoPlay />}
        </DialogContent>
      </Dialog>
    </aside>
  );
}
