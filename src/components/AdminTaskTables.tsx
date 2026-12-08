import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Eye, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { AdminTaskDownload } from "@/components/AdminTaskDownload";
import { TaskVideo } from "@/components/TaskVideo";
import { adminImageTasks } from "@/lib/image.functions";
import { imageRouteLabel } from "@/lib/image-models";
import { STATUS_LABEL } from "@/lib/pricing";
import { taskDurationText } from "@/lib/task-retention";

type VideoTask = { id: string; user_id: string; api_source: string | null; model_name: string | null; duration: number | null; cost: number | string; status: string; created_at: string; updated_at: string; prompt: string | null; via_api: boolean | null };
type User = { id: string; username: string | null };
type Preview = { kind: "video"; id: string; title: string; prompt: string | null } | { kind: "image"; url: string; title: string; prompt: string | null };
const CHANNEL: Record<string, string> = { A: "渠道A", B: "渠道B", C: "渠道C", D: "Muse" };
const IMAGE_STATUS: Record<string, string> = { processing: "生成中", completed: "已完成", failed: "失败" };
const FINAL_VIDEO = ["completed", "failed", "expired"];

export function AdminTaskTables({ videos, users }: { videos: VideoTask[]; users: User[] }) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [query, setQuery] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const name = (id: string) => users.find((u) => u.id === id)?.username ?? "—";
  const needle = query.trim().toLowerCase();
  const matches = (userId: string) => !needle || name(userId).toLowerCase().includes(needle);
  const filteredVideos = videos.filter((g) => matches(g.user_id));
  const hasRunningVideo = filteredVideos.some((g) => !FINAL_VIDEO.includes(g.status));
  useEffect(() => {
    if (!hasRunningVideo) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [hasRunningVideo]);
  return <>
    <Tabs defaultValue="video">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <TabsList><TabsTrigger value="video">视频任务</TabsTrigger><TabsTrigger value="image">图片任务</TabsTrigger></TabsList>
        <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="按用户名搜索历史任务…" aria-label="按用户名搜索任务" className="w-full sm:w-64" />
      </div>
      <TabsContent value="video">
        <TaskTable emptyText={needle ? "未找到该用户的视频任务" : "暂无任务"} head={["时间", "用户名", "渠道", "模型", "时长", "用时", "描述", "积分", "状态", "预览", "下载"]} rows={filteredVideos.map((g) => {
          const channel = CHANNEL[g.api_source ?? ""] ?? "未知渠道", model = `${g.via_api ? "[API] " : ""}${g.model_name ?? "—"}`;
          return [new Date(g.created_at).toLocaleString(), name(g.user_id), channel, model, g.duration != null ? `${g.duration}秒` : "—", taskDurationText(g.created_at, g.updated_at, g.status, now), <Prompt key="p" text={g.prompt} />, String(g.cost), STATUS_LABEL[g.status] ?? g.status,
            g.status === "completed" ? <Button key="v" size="sm" variant="outline" aria-label="预览视频" onClick={() => setPreview({ kind: "video", id: g.id, title: `${name(g.user_id)} · ${channel} · ${model}`, prompt: g.prompt })}><Eye className="h-3 w-3" />预览</Button> : "—",
            g.status === "completed" ? <AdminTaskDownload key="d" id={g.id} /> : "—"];
        })} />
      </TabsContent>
      <TabsContent value="image"><ImageTasks name={name} needle={needle} onPreview={setPreview} /></TabsContent>
    </Tabs>
    <Dialog open={!!preview} onOpenChange={(open) => !open && setPreview(null)}>
      <DialogContent className="max-w-4xl gap-3">
        <DialogTitle className="pr-8 text-sm font-medium">{preview?.title}</DialogTitle>
        <DialogDescription className="line-clamp-3 break-words">{preview?.prompt || "（无描述）"}</DialogDescription>
        {preview?.kind === "video" && <div className="overflow-hidden rounded-lg"><TaskVideo id={preview.id} autoPlay /></div>}
        {preview?.kind === "image" && <img src={preview.url} alt="图片任务预览" className="mx-auto block h-auto max-h-[70dvh] w-auto max-w-full rounded-lg object-contain" />}
      </DialogContent>
    </Dialog>
  </>;
}

function ImageTasks({ name, needle, onPreview }: { name: (id: string) => string; needle: string; onPreview: (p: Preview) => void }) {
  const read = useServerFn(adminImageTasks);
  const [now, setNow] = useState(() => Date.now());
  const { data, error, isLoading } = useQuery({ queryKey: ["admin-image-tasks"], queryFn: () => read(), staleTime: 30_000 });
  const rows = (data ?? []).filter((t) => !needle || name(t.user_id).toLowerCase().includes(needle));
  const hasRunning = rows.some((t) => t.status === "processing");
  useEffect(() => {
    if (!hasRunning) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [hasRunning]);
  if (isLoading) return <Loader2 aria-label="读取图片任务" className="m-4 h-5 w-5 animate-spin text-primary-accent" />;
  if (error) return <p role="alert" className="py-4 text-sm text-destructive">{(error as Error).message}</p>;
  return <TaskTable emptyText={needle ? "未找到该用户的图片任务" : "暂无任务"} head={["时间", "用户名", "渠道/线路", "模型", "用时", "描述", "规格", "积分", "状态", "预览"]} rows={rows.map((t) => {
    const route = imageRouteLabel(t.model_id), model = `${t.via_api ? "[API] " : ""}${t.model_name}`;
    return [new Date(t.created_at).toLocaleString(), name(t.user_id), route, model, taskDurationText(t.created_at, t.updated_at, t.status, now), <Prompt key="p" text={t.prompt} />, `${t.resolution ?? "—"} · ${t.ratio ?? "—"} · ${t.n} 张`, String(t.cost),
      <span key="s" title={t.error ?? undefined}>{IMAGE_STATUS[t.status] ?? t.status}</span>,
      t.images.length ? <div key="i" className="flex gap-1">{t.images.map((url, i) => <Button key={url} variant="ghost" aria-label={`预览第 ${i + 1} 张`} onClick={() => onPreview({ kind: "image", url, title: `${name(t.user_id)} · ${route} · ${model}`, prompt: t.prompt })} className="h-10 w-10 shrink-0 overflow-hidden rounded border bg-muted p-0"><img src={url} alt="" loading="lazy" className="h-full w-full object-contain" /></Button>)}</div> : "—"];
  })} />;
}

function Prompt({ text }: { text: string | null }) {
  return <span className="block max-w-56 truncate font-sans" title={text ?? undefined}>{text || "（无描述）"}</span>;
}

function TaskTable({ head, rows, emptyText = "暂无任务" }: { head: string[]; rows: React.ReactNode[][]; emptyText?: string }) {
  if (!rows.length) return <p className="py-6 text-sm text-muted-foreground">{emptyText}</p>;
  return <div className="overflow-x-auto"><table className="w-full text-left text-sm">
    <thead className="text-xs text-muted-foreground"><tr>{head.map((h) => <th key={h} className="whitespace-nowrap py-2 pr-4 font-medium">{h}</th>)}</tr></thead>
    <tbody>{rows.map((r, i) => <tr key={i} className="border-t">{r.map((c, j) => <td key={j} className="whitespace-nowrap py-2 pr-4 align-middle text-xs">{c}</td>)}</tr>)}</tbody>
  </table></div>;
}