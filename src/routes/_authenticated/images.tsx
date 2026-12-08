import { WaitGameDialog, gameNotice } from "@/components/WaitGame";
import { TaskRefreshButton } from "@/components/TaskRefreshButton";
import { ImageSettings } from "@/components/ImageSettings";
import { type ChannelCImageQuality } from "@/lib/channel-c";
import { readWaitGame } from "@/hooks/use-wait-game";
import { ReferenceRail } from "@/components/ReferenceRail";
import { ImagePreviewDialog } from "@/components/ImagePreviewDialog";
import { useResultDownload } from "@/components/ResultDownload";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Copy, Download, ImagePlus, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectGroup, SelectLabel, SelectSeparator, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { createImage, getImageModels, listMyImages } from "@/lib/image.functions";
import { IMAGE_GROUPS, IMAGE_MAX_COUNT, IMAGE_MAX_REFERENCES, imageKeyGroup, imagePrice, type ImageKeyGroup } from "@/lib/image-models";
import { RETENTION_NOTICE, retentionLeftText, taskDurationText, taskStartTime } from "@/lib/task-retention";
import { useTaskClock } from "@/hooks/use-task-clock";
import { loadImageTaskRefs } from "@/lib/image-task-refs";
import { validateImageFile } from "@/lib/media-rules";
import { userErrorMessage } from "@/lib/user-error";
import { useSession } from "@/hooks/use-session";
import { useCreationDraft } from "@/hooks/use-creation-draft";

export const Route = createFileRoute("/_authenticated/images")({
  head: () => ({ meta: [{ title: "图片创作 · Szsnine" }, { name: "description", content: "选择图片模型，用文字或参考图生成 AI 图片。" }, { property: "og:title", content: "图片创作 · Szsnine" }, { property: "og:description", content: "Nano Banana 与 GPT 图片模型，文字生图和参考图改图。" }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: ImagesPage,
});

type Ref = { file: File; preview: string };
const imageSeries = (id: string) => imageKeyGroup(id) === "C" ? 2 : imageKeyGroup(id);

function ImagesPage() {
  const { user } = useSession();
  const draftIds = useRef(new WeakMap<File, string>());
  const qc = useQueryClient();
  const fetchModels = useServerFn(getImageModels);
  const fetchImages = useServerFn(listMyImages);
  const submitImage = useServerFn(createImage);
  const [gameOpen, setGameOpen] = useState(false);
  const [zoom, setZoom] = useState<{ name: string; preview: string } | null>(null);
  const dl = useResultDownload();
  const { data, isLoading } = useQuery({ queryKey: ["image-models"], queryFn: () => fetchModels() });
  const [inFlight, setInFlight] = useState(0);
  const [busy, setBusy] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const { data: history, refetch: refreshImages } = useQuery({ queryKey: ["my-images"], queryFn: () => fetchImages(), refetchInterval: (q) => busy || inFlight > 0 || q.state.data?.some((t) => t.status === "processing") ? 2000 : false });
  const now = useTaskClock(busy || inFlight > 0 || !!history?.some((t) => t.status === "processing"));
  const models = data?.models ?? [];
  const groups = IMAGE_GROUPS.filter((g) => g.key !== "C" && models.some((m) => imageSeries(m.id) === g.key));
  const [group, setGroup] = useState<ImageKeyGroup | null>(null);
  const activeGroup = groups.find((g) => g.key === group)?.key ?? groups[0]?.key ?? null;
  const groupModels = models.filter((m) => imageSeries(m.id) === activeGroup);
  const lines = [
    { label: "线路1", models: groupModels.filter((m) => imageKeyGroup(m.id) === "C") },
    { label: "线路2", models: groupModels.filter((m) => imageKeyGroup(m.id) !== "C") },
  ].filter((line) => line.models.length > 0);
  const [modelId, setModelId] = useState("");
  const model = groupModels.find((m) => m.id === modelId) ?? lines[0]?.models[0];
  const [ratio, setRatio] = useState("1:1");
  const [resolution, setResolution] = useState("1K");
  const [quality, setQuality] = useState<ChannelCImageQuality>("auto");
  const [count, setCount] = useState(1);
  const [prompt, setPrompt] = useState("");
  const [refs, setRefs] = useState<Ref[]>([]);
  const acceptedSince = useRef<number | null>(null);
  // Release the button once the task row exists (charged and sent upstream); generation continues in the list below.
  useEffect(() => {
    const since = acceptedSince.current;
    if (since == null || !history?.some((t) => new Date(t.created_at).getTime() >= since - 5000)) return;
    acceptedSince.current = null; setBusy(false); window.dispatchEvent(new Event("account-credits-updated")); if (!gameNotice("任务已提交，正在生成，结果会出现在下方")) toast.success("任务已提交，正在生成，结果会出现在下方");
  }, [history]);
  const [viewing, setViewing] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const draftReady = useCreationDraft({ userId: user?.id, kind: "image",
    value: { fields: { group: activeGroup, modelId: model?.id ?? modelId, ratio, resolution, quality, count, prompt }, media: refs.map((item) => {
      let id = draftIds.current.get(item.file);
      if (!id) { id = crypto.randomUUID(); draftIds.current.set(item.file, id); }
      return { id, name: item.file.name, kind: "image" as const, original: item.file, preview: item.preview };
    }) },
    restore: (draft) => {
      setGroup(draft.fields.group); setModelId(draft.fields.modelId); setRatio(draft.fields.ratio); setResolution(draft.fields.resolution);
      setQuality(draft.fields.quality); setCount(draft.fields.count); setPrompt(draft.fields.prompt);
      setRefs(draft.media.flatMap((item) => { if (!item.original) return []; draftIds.current.set(item.original, item.id); return [{ file: item.original, preview: item.preview }]; }));
    },
  });

  useEffect(() => {
    if (!model) return;
    if (imageKeyGroup(model.id) !== "C" && !model.ratios.includes(ratio)) setRatio(model.ratios[0] ?? "1:1");
    if (!model.resolutions.includes(resolution)) setResolution(model.resolutions[0] ?? "1K");
  }, [model?.id]);
  useEffect(() => () => refs.forEach((r) => URL.revokeObjectURL(r.preview)), []);

  const price = useMemo(() => (model ? imagePrice(model, resolution, count) : null), [model, resolution, count]);

  const addFiles = async (list: FileList | null) => {
    if (!list || !draftReady) return;
    const ok: File[] = [];
    for (const file of Array.from(list)) {
      try { await validateImageFile(file, model); ok.push(file); }
      catch (error) { toast.error(userErrorMessage(error, "图片不符合当前模型要求")); }
    }
    setRefs((cur) => [...cur, ...ok.map((file) => ({ file, preview: URL.createObjectURL(file) }))].slice(0, IMAGE_MAX_REFERENCES));
  };

  const copyTask = async (t: NonNullable<typeof history>[number]) => {
    if (busy || restoring) return;
    setRestoring(true);
    try {
      const files = await loadImageTaskRefs(t.id);
      const nextRefs = files.map((file) => ({ file, preview: URL.createObjectURL(file) }));
      setRefs((cur) => {
        cur.forEach((r) => URL.revokeObjectURL(r.preview));
        return nextRefs;
      });
      setGroup(imageSeries(t.model_id) ?? null);
      setModelId(t.model_id);
      setRatio(t.ratio ?? "1:1");
      setResolution(t.resolution ?? "1K");
      setCount(Math.min(Math.max(t.n, 1), IMAGE_MAX_COUNT));
      setPrompt(t.prompt);
      window.scrollTo({ top: 0, behavior: "smooth" });
      toast.success(nextRefs.length ? `已复制该任务的模型、描述和 ${nextRefs.length} 张参考图` : "已复制该任务的模型和描述，可直接再次生成");
    } catch (e) {
      toast.error((e as Error).message || "参考图恢复失败，当前内容未替换");
    } finally {
      setRestoring(false);
    }
  };

  const submit = async () => {
    if (!draftReady || !model || price == null || busy) return;
    if (!prompt.trim()) { toast.error("请填写画面描述"); return; }
    try { for (const ref of refs) await validateImageFile(ref.file, model); }
    catch (error) { toast.error(userErrorMessage(error, "参考图不符合当前模型要求")); return; }
    setBusy(true);
    if (readWaitGame()) setGameOpen(true);
    const form = new FormData();
    form.append("model", model.id); form.append("prompt", prompt); form.append("ratio", ratio); form.append("resolution", resolution);
    form.append("n", String(count)); form.append("expected_cost", String(price));
    if (imageKeyGroup(model.id) === "C") form.append("quality", quality);
    for (const r of refs) form.append("image", r.file, r.file.name);
    acceptedSince.current = Date.now();
    setInFlight((n) => n + 1);
    try {
      const res = await submitImage({ data: form });
      ((m: string) => { if (!gameNotice(m)) toast.success(m); })(res.refund ? `已生成 ${res.delivered} 张，未生成部分已退回 ${res.refund} 积分` : `已生成 ${res.delivered} 张图片`);
    } catch (e) {
      toast.error(userErrorMessage(e, "图片生成失败，请稍后重试"));
    } finally {
      acceptedSince.current = null;
      setBusy(false); setInFlight((n) => n - 1);
      void qc.invalidateQueries({ queryKey: ["my-images"] });
      window.dispatchEvent(new Event("account-credits-updated"));
    }
  };

  return (
    <main className="studio-workspace studio-accent mx-auto grid w-full max-w-7xl items-start gap-6 px-4 pt-5 pb-8 sm:pl-5 sm:pr-8 lg:grid-cols-[minmax(0,1fr)_320px] lg:pr-10 lg:pt-7 lg:pb-10">
      <WaitGameDialog open={gameOpen} onOpenChange={setGameOpen} status={busy ? "图片生成中" : undefined} />
      {zoom && <ImagePreviewDialog image={zoom} onClose={() => setZoom(null)} />}
      <div className="@container min-w-0 space-y-6">
      <section className="studio-section space-y-5">
        <h1 className="text-xl font-semibold">图片创作</h1>
        {isLoading && <Loader2 aria-label="加载模型" className="h-6 w-6 animate-spin text-primary-accent" />}
        {!isLoading && (data?.error || !models.length) && <p role="status" className="text-sm text-muted-foreground">{data?.error ?? "图片模型暂未开放，请稍后再来"}</p>}
        {groups.length > 0 && <>
          <div className="flex flex-wrap gap-2" role="group" aria-label="模型系列">
            {groups.map((g) => <Button key={g.key} size="sm" variant="outline" aria-pressed={g.key === activeGroup} className={g.key === activeGroup ? "studio-selected" : undefined} disabled={busy} onClick={() => { setGroup(g.key); setModelId(""); }}>{g.label}</Button>)}
          </div>
          <div className="space-y-2">
            <Label htmlFor="image-model">模型</Label>
            <Select value={model?.id ?? ""} onValueChange={setModelId} disabled={busy}>
              <SelectTrigger id="image-model"><SelectValue>{model ? `${imageKeyGroup(model.id) === "C" ? "线路1" : "线路2"} · ${model.name} · ${model.site_prices?.["1K"] ?? "—"} 积分/张` : undefined}</SelectValue></SelectTrigger>
              <SelectContent>
                {lines.map((line, index) => <SelectGroup key={line.label}>
                  {index > 0 && <SelectSeparator />}
                  <SelectLabel className="bg-muted/40 text-muted-foreground">{line.label}</SelectLabel>
                  {line.models.map((m) => <SelectItem key={m.id} value={m.id}>{m.name} · {m.site_prices?.["1K"] ?? "—"} 积分/张</SelectItem>)}
                </SelectGroup>)}
              </SelectContent>
            </Select>
          </div>
        </>}
      </section>

      {model && <section className="studio-section space-y-5">
        <div className="space-y-2">
          <div className="flex items-center justify-between"><Label>参考图（可选，用于改图，最多 {IMAGE_MAX_REFERENCES} 张）</Label><span className="text-xs text-muted-foreground">{refs.length} 张</span></div>
          {refs.length === 0 ? <Button variant="outline" className="h-16 w-full gap-2 border-dashed text-muted-foreground" disabled={busy} onClick={() => fileInput.current?.click()}><ImagePlus className="h-5 w-5" /><span className="text-xs">上传参考图</span></Button> : <ReferenceRail label="参考图列表">
            {refs.map((r, i) => (
              <div key={r.preview} className="relative h-24 w-24 shrink-0 overflow-hidden rounded-lg border bg-muted">
                <Button variant="ghost" aria-label={`查看参考图 ${i + 1}`} className="h-full w-full cursor-zoom-in rounded-none p-0" onClick={() => setZoom({ name: r.file.name, preview: r.preview })}><img src={r.preview} alt={`参考图 ${i + 1}`} className="h-full w-full object-contain" /></Button>
                <Button size="icon" variant="secondary" aria-label="移除" className="absolute right-1 top-1 h-5 w-5" disabled={busy} onClick={() => { URL.revokeObjectURL(r.preview); setRefs((c) => c.filter((x) => x !== r)); }}><X className="h-3 w-3" /></Button>
              </div>
            ))}
            {refs.length < IMAGE_MAX_REFERENCES && <Button variant="outline" aria-label="添加参考图" className="h-24 w-24 shrink-0 border-dashed text-muted-foreground" disabled={busy} onClick={() => fileInput.current?.click()}><ImagePlus className="h-5 w-5" /></Button>}
          </ReferenceRail>}
          <input ref={fileInput} type="file" aria-label="上传参考图文件" accept="image/png,image/jpeg,image/webp" multiple className="hidden" onChange={(e) => { void addFiles(e.target.files); e.target.value = ""; }} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="image-prompt">画面描述</Label>
          <Textarea id="image-prompt" rows={5} maxLength={8000} value={prompt} onChange={(e) => setPrompt(e.target.value)} placeholder="描述你想要的画面；上传了参考图时，写清楚要怎么改" disabled={busy} />
        </div>
        <div className="grid gap-5 @xl:grid-cols-[minmax(0,1fr)_140px]">
          <ImageSettings ratios={model.ratios} resolutions={model.resolutions} ratio={ratio} resolution={resolution} quality={quality} onRatio={setRatio} onResolution={setResolution} onQuality={setQuality} channelC={imageKeyGroup(model.id) === "C"} disabled={busy} />
          <div className="space-y-2"><Label>张数</Label>
            <Select value={String(count)} onValueChange={(v) => setCount(Number(v))}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{Array.from({ length: IMAGE_MAX_COUNT }, (_, i) => i + 1).map((n) => <SelectItem key={n} value={String(n)}>{n} 张</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div><div className="text-xs text-muted-foreground">本次消耗</div><div className="mt-1 font-display text-2xl font-semibold">{price ?? "—"} <span className="text-sm font-normal text-muted-foreground">积分</span></div></div>
          <Button variant="action" size="lg" className="w-full sm:w-56" disabled={busy || price == null} onClick={submit}>{busy ? <><Loader2 className="h-4 w-4 animate-spin" />生成中，请稍候…</> : "生成图片"}</Button>
        </div>
        <p className="text-xs text-muted-foreground">生成通常需要几十秒；失败或少出的图片会自动退回积分。</p>
      </section>}
      </div>

      <aside aria-label="任务队列" className="studio-section min-w-0 space-y-3 lg:sticky lg:top-6">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2"><h2 className="min-w-0 font-display text-base font-semibold">任务队列</h2><TaskRefreshButton onRefresh={() => refreshImages({ throwOnError: true })} /></div>
        <p className="text-xs text-muted-foreground">{RETENTION_NOTICE}</p>
        {busy && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />正在提交图片任务</p>}
        {!history?.length ? <p className="text-sm text-muted-foreground">还没有任务</p> : (
        <ul className="max-h-[70vh] space-y-2 overflow-y-auto pr-1">
          {history.map((t) => (
            <li key={t.id} className="task-card min-w-0 p-3">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                <span className="task-card-title min-w-0 truncate">{t.model_name}</span>
                <span className={`task-card-status ${t.status === "completed" ? "is-done" : t.status === "failed" ? "is-fail" : ""}`}>
                  {t.status === "completed" ? "已完成" : t.status === "failed" ? "失败" : "生成中"}
                </span>
              </div>
              <p className="task-card-meta mt-1">{taskStartTime(t.created_at)} · {taskDurationText(t.created_at, t.updated_at, t.status, now)}</p>
              <p className="task-card-meta mt-0.5">{t.resolution} · {t.ratio} · {t.n} 张 · {t.cost} 积分</p>
              <p className="mt-2 line-clamp-2 break-all text-[13px] leading-relaxed text-foreground/85">{t.prompt || "（无画面描述）"}</p>
              {t.images.length > 0 && <div className={`mt-2 ${t.images.length === 1 ? "aspect-square w-full overflow-hidden rounded-lg bg-muted" : "grid grid-cols-2 gap-2"}`}>
                {t.images.map((url, i) => (
                  <div key={url} className={`group relative overflow-hidden rounded-lg bg-muted ${t.images.length === 1 ? "h-full w-full" : "aspect-square border"}`}>
                    <Button variant="ghost" className="h-full w-full cursor-zoom-in rounded-none p-0" aria-label={`查看第 ${i + 1} 张`} onClick={() => setViewing(url)}><img src={url} alt={`生成图片 ${i + 1}`} loading="lazy" className="h-full w-full object-contain" /></Button>
                    <button type="button" disabled={dl.busy} onClick={() => dl.download(url, "image", `szsnine-${t.id.slice(0, 8)}-${i + 1}.png`)} className="absolute bottom-1 right-1 rounded-md bg-background/85 p-1.5 text-foreground" aria-label="下载"><Download className="h-3.5 w-3.5" /></button>
                  </div>
                ))}
              </div>}
              {t.error && <p className={`mt-2 whitespace-pre-wrap [overflow-wrap:anywhere] text-xs ${t.status === "failed" ? "text-destructive" : "text-muted-foreground"}`}>{userErrorMessage(t.error, "图片生成失败")}</p>}
              <div className="task-card-divider mt-3 flex items-center gap-1.5 pt-2.5">
                {t.status === "completed" && t.images[0] && <>
                  <Button size="sm" variant="outline" className="task-card-btn h-7 flex-1 text-xs" onClick={() => setViewing(t.images[0]!)}>预览</Button>
                  <Button size="sm" variant="outline" className="task-card-btn h-7 flex-1 text-xs" disabled={dl.busy} onClick={() => dl.download(t.images[0]!, "image", `szsnine-${t.id.slice(0, 8)}-1.png`)}><Download className="h-3 w-3" />下载</Button>
                </>}
                <Button size="sm" variant="outline" title="一键复制提示词" aria-label="一键复制提示词" className={`task-card-btn h-7 gap-1 text-xs ${t.status === "completed" && t.images[0] ? "w-8 px-0" : "flex-1"}`} disabled={busy || restoring} onClick={() => copyTask(t)}><Copy className="h-3 w-3" />{!(t.status === "completed" && t.images[0]) && "一键复制提示词"}</Button>
              </div>
              {t.status === "completed" && retentionLeftText(t.created_at) && <p className="task-card-meta mt-2">{retentionLeftText(t.created_at)}后自动清除</p>}
            </li>
          ))}
        </ul>
        )}
      </aside>

      <Dialog open={!!viewing} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent className="max-w-4xl p-2"><DialogTitle className="sr-only">图片预览</DialogTitle>{viewing && <img src={viewing} alt="图片预览" className="mx-auto block h-auto max-h-[80dvh] w-auto max-w-full object-contain" />}</DialogContent>
      </Dialog>
    </main>
  );
}
