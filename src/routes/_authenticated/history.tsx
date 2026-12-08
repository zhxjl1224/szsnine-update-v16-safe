import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { Loader2, Play } from "lucide-react";
import { TaskVideo } from "@/components/TaskVideo";
import { TaskRefreshButton } from "@/components/TaskRefreshButton";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { refreshMyGenerations } from "@/lib/app.functions";
import { STATUS_LABEL } from "@/lib/pricing";
import { RETENTION_NOTICE, taskStartTime, taskDurationText, isPastRetention, retentionLeftText } from "@/lib/task-retention";
import { useSession } from "@/hooks/use-session";
import { readMyGenerations } from "@/lib/my-generations";
import { userErrorMessage } from "@/lib/user-error";

export const Route = createFileRoute("/_authenticated/history")({
  head: () => ({ meta: [{ title: "我的作品 · Szsnine" }, { name: "description", content: "查看生成进度、播放和下载视频。" }, { property: "og:title", content: "我的作品 · Szsnine" }, { property: "og:description", content: "查看 Szsnine 视频生成进度，播放和下载你的作品。" }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: HistoryPage,
});

function HistoryPage() {
  const { user } = useSession();
  const refresh = useServerFn(refreshMyGenerations);
  const [now, setNow] = useState(() => Date.now());
  const [open, setOpen] = useState<{ id: string; prompt: string | null; meta: string } | null>(null);
  const { data, isLoading, refetch } = useQuery({
    queryKey: ["generations", user?.id], enabled: !!user,
    queryFn: async () => {
      await refresh().catch(() => null);
      return readMyGenerations(user?.id);
    },
    refetchInterval: (q) => (q.state.data?.some((g) => !["completed", "failed", "expired"].includes(g.status)) ? 30000 : false),
  });

  const tasks = (data ?? []).filter((g) => !isPastRetention(g.status, g.created_at));
  const hasRunning = tasks.some((g) => !["completed", "failed", "expired"].includes(g.status));
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), hasRunning ? 1000 : 60000);
    return () => clearInterval(timer);
  }, [hasRunning]);

  if (isLoading) return <div className="grid min-h-[60vh] place-items-center"><Loader2 className="h-6 w-6 animate-spin text-primary-accent" /></div>;

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:pl-5 sm:pr-6">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
        <h1>我的作品</h1>
        <div className="flex shrink-0 items-center gap-3">{!!tasks.length && <span className="font-display text-3xl font-light text-foreground/90">{tasks.length}</span>}<TaskRefreshButton onRefresh={() => refetch({ throwOnError: true })} /></div>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">{RETENTION_NOTICE}</p>
      {!tasks.length ? (
        <div className="mt-10 text-center text-muted-foreground">还没有作品，<Link to="/create" className="text-primary-accent">去创作</Link></div>
      ) : (
        <div className="mt-8 grid gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
          {tasks.map((g) => {
            const done = g.status === "completed";
            const meta = `${g.model_name} · ${g.duration}秒 · ${g.resolution}`;
            return (
              <article key={g.id} className="work-tile">
                <div className="relative grid aspect-video place-items-center overflow-hidden rounded-2xl bg-card">
                  {done ? (
                    <button type="button" aria-label="播放作品" onClick={() => setOpen({ id: g.id, prompt: g.prompt, meta })} className="work-media grid h-full w-full place-items-center bg-primary/10 text-primary-accent hover:bg-primary/15 hover:text-primary-accent">
                      <span className="grid h-12 w-12 place-items-center rounded-full bg-background/70 backdrop-blur"><Play className="h-5 w-5" /></span>
                    </button>
                  ) : g.status === "failed" || g.status === "expired" || g.status === "delivery_blocked" ? (
                    <span className="whitespace-pre-wrap break-words px-4 text-center text-sm text-destructive">{userErrorMessage(g.error, "生成失败")}{g.status === "delivery_blocked" && <span className="block text-muted-foreground">退款确认中</span>}</span>
                  ) : (
                    <div className="flex flex-col items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin text-primary-accent" />{STATUS_LABEL[g.status] ?? g.status}{g.progress != null && ` ${g.progress}%`}</div>
                  )}
                </div>
                <div className="space-y-1.5 px-1 pt-3">
                  <p className="break-words text-xs text-muted-foreground">开始：{taskStartTime(g.created_at)}（北京时间）</p>
                  <p className="text-xs text-muted-foreground">{taskDurationText(g.created_at, g.updated_at, g.status, now)}</p>
                  {done && retentionLeftText(g.created_at, now) && <p className="text-xs text-muted-foreground">{retentionLeftText(g.created_at, now)}后自动清除</p>}
                  <p className="line-clamp-2 text-sm">{g.prompt || "（无描述）"}</p>
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>{meta}</span>
                    <span>{Number(g.cost)} 积分{g.refunded && "（已退）"}</span>
                  </div>
                  {done && <div className="pt-1"><TaskVideo id={g.id} downloadOnly /></div>}
                </div>
              </article>
            );
          })}
        </div>
      )}
      <Dialog open={!!open} onOpenChange={(v) => !v && setOpen(null)}>
        <DialogContent className="max-w-4xl gap-3 rounded-2xl border-0 p-4">
          <DialogTitle className="pr-8 text-sm font-normal text-muted-foreground">{open?.meta}</DialogTitle>
          {open && <div className="overflow-hidden rounded-xl"><TaskVideo id={open.id} autoPlay /></div>}
          {open?.prompt && <p className="text-sm">{open.prompt}</p>}
          {open && <TaskVideo id={open.id} downloadOnly />}
        </DialogContent>
      </Dialog>
    </main>
  );
}
