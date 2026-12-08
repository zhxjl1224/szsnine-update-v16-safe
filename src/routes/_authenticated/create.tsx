import { WaitGameDialog, gameNotice } from "@/components/WaitGame";
import { readWaitGame } from "@/hooks/use-wait-game";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { startTransition, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { ImagePlus, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ReferencePrompt, type ReferencePromptHandle } from "@/components/ReferencePrompt";
import { referenceToken, type ReferenceMention } from "@/lib/reference-mentions";
import { Label } from "@/components/ui/label";
import { VideoDuration } from "@/components/VideoDuration";
import { createGeneration, getModels, uploadReference, restoreTaskReferences, uploadMediaReference } from "@/lib/app.functions";
import { planCarry } from "@/lib/carry-references";
import { imageReferenceForm, mediaReferenceForm, uploadMediaWithRetry } from "@/lib/media-upload";
import { TASK_MODE_LABEL, userPrice } from "@/lib/pricing";
import { ModelSelector } from "@/components/ModelSelector";
import { MEDIA_FRAME, MediaUploads, type UploadedMedia } from "@/components/MediaUploads";
import { mediaRule, validateImageFile, validateMediaFile } from "@/lib/media-rules";
import { modelsForChannel, planAvailable, type ModelChannel } from "@/lib/model-catalog";
import { uploadProgressFetch } from "@/lib/upload-progress";
import { Progress } from "@/components/ui/progress";
import { useImageUploads, type ReferenceImage } from "@/lib/use-image-uploads";
import { ReferenceRail } from "@/components/ReferenceRail";
import { ImagePreviewDialog } from "@/components/ImagePreviewDialog";
import { TaskQueue, type QueueTask } from "@/components/TaskQueue";
import { loadSnapshot, remapDoc, saveSnapshot, sessionPreview, prepareDurableSnapshot, restoreDurableMedia, type TaskSnapshot } from "@/lib/task-snapshots";
import { snapshotSchema } from "@/lib/task-reuse";
import { userErrorMessage } from "@/lib/user-error";
import { useSession } from "@/hooks/use-session";
import { useCreationDraft } from "@/hooks/use-creation-draft";
import { draftPrompt } from "@/lib/creation-drafts";

export const Route = createFileRoute("/_authenticated/create")({
  head: () => ({ meta: [{ title: "创作 · Szsnine" }, { name: "description", content: "选择模型，生成你的 AI 视频。" }, { property: "og:title", content: "创作 · Szsnine" }, { property: "og:description", content: "选择视频模型，使用文字或参考图片创作 AI 视频。" }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: CreatePage,
});

type Ref = ReferenceImage;

function CreatePage() {
  const { user } = useSession();
  const interruptedDraft = useRef(new Set<string>());
  const fetchModels = useServerFn(getModels);
  const upload = useServerFn(uploadReference);
  const uploadMedia = useServerFn(uploadMediaReference);
  const create = useServerFn(createGeneration);
  const restoreReferences = useServerFn(restoreTaskReferences);
  const queryClient = useQueryClient();
  const pending = useRef<TaskSnapshot | null>(null);
  const restoredMedia = useRef<Awaited<ReturnType<typeof restoreDurableMedia>>>([]);
  const [restoring, setRestoring] = useState(false);
  const [restoreTick, setRestoreTick] = useState(0);

  const [routeId, setRouteId] = useState("");
  const [channel, setChannel] = useState<ModelChannel>("A");
  const { data, isLoading } = useQuery({ queryKey: ["models", channel], queryFn: () => fetchModels({ data: { source: channel } }) });
  const [mode, setMode] = useState("text");
  const [resolution, setResolution] = useState("");
  const [duration, setDuration] = useState(5);
  const [ratio, setRatio] = useState("16:9");
  const [prompt, setPrompt] = useState("");
  const maxImagesForUpload = mode === "text" ? 0 : mode === "first_frame" ? 1 : mode === "first_last_frame" ? 2 : (data?.models.find((m) => m.id === routeId)?.references?.images ?? 0);
  const { refs, setRefs, add: addImages, busy: imageBusy, ready: readyImages } = useImageUploads({
    scope: channel, max: maxImagesForUpload, mode,
    upload: async (file, progress) => {
      const active = data?.models.find((m) => m.id === routeId);
      if (!active) throw new Error("请先选择当前模型");
      await validateImageFile(file, active);
      const { id } = await upload({ data: imageReferenceForm(channel, active.id, file), fetch: uploadProgressFetch(progress) });
      return id;
    },
  });
  const [viewing, setViewing] = useState<Ref | null>(null);
  const [videoBusy, setVideoBusy] = useState(false);
  const [audioBusy, setAudioBusy] = useState(false);
  const uploading = imageBusy || videoBusy || audioBusy || restoring;
  const [submitting, setSubmitting] = useState(false);
  const [gameOpen, setGameOpen] = useState(false);
  const [submissionStage, setSubmissionStage] = useState("");
  const [submissionError, setSubmissionError] = useState("");
  const submitLock = useRef(false);
  const [videoFiles, setVideoFiles] = useState<UploadedMedia[]>([]);
  const [audioFiles, setAudioFiles] = useState<UploadedMedia[]>([]);
  const promptInput = useRef<ReferencePromptHandle>(null);
  const carry = useRef<{ mode: string; refs: Ref[]; videos: UploadedMedia[]; audios: UploadedMedia[] } | null>(null);
  const carryGen = useRef(0);
  // Media the current plan can't use; restored automatically when switching back to a plan that supports it.
  const parked = useRef<(Ref | UploadedMedia)[]>([]);
  const captureCarry = () => {
    const ok = <T extends { error?: string | undefined }>(l: T[]) => l.filter((x) => !x.error);
    carry.current = refs.length || videoFiles.length || audioFiles.length || parked.current.length ? { mode, refs: ok(refs), videos: ok(videoFiles), audios: ok(audioFiles) } : null;
  };
  const imageInput = useRef<HTMLInputElement>(null);
  const materials: ReferenceMention[] = [
    ...readyImages.map((r) => ({ ...r, kind: "image" as const, token: referenceToken(r.name) })),
    ...videoFiles.filter((r) => r.progress === undefined && !r.error).map((r) => ({ ...r, token: referenceToken(r.name) })),
    ...audioFiles.filter((r) => r.progress === undefined && !r.error).map((r) => ({ ...r, token: referenceToken(r.name) })),
  ];

  const channelModels = modelsForChannel(data?.models ?? [], channel);
  const model = channelModels.find((m) => m.id === routeId);
  const applySnapshotLists = (snap: TaskSnapshot) => {
    const previews = new Map<string, { preview: string; thumbnail?: string | undefined }>();
    const nextRefs: Ref[] = []; const nextVideos: UploadedMedia[] = []; const nextAudios: UploadedMedia[] = [];
    for (const m of snap.media) {
      const restored = restoredMedia.current.find((item) => item.id === m.id);
      const preview = restored?.preview ?? sessionPreview(m.id) ?? (m.kind === "image" ? m.thumbnail ?? "" : "");
      previews.set(m.id, { preview, thumbnail: m.thumbnail });
      const progress = interruptedDraft.current.has(m.id) ? 0 : undefined;
      if (m.kind === "image") nextRefs.push({ ...m, original: restored?.original, preview, progress, role: m.role as Ref["role"] });
      else (m.kind === "video" ? nextVideos : nextAudios).push({ ...m, original: restored?.original, kind: m.kind, preview, progress });
    }
    if (snap.doc) promptInput.current?.setDoc(remapDoc(snap.doc, previews)); else setPrompt(snap.prompt);
    restoredMedia.current = [];
    return { nextRefs, nextVideos, nextAudios };
  };
  useEffect(() => {
    const snap = pending.current;
    if (snap?.channel === channel) {
      if (!data || isLoading) return;
      const target = channelModels.find((m) => m.id === snap.routeId);
      if (target && planAvailable(target)) return;
      // Original model is gone or paused: keep the prompt and media, pick the best supported plan.
      pending.current = null;
      const { nextRefs, nextVideos, nextAudios } = applySnapshotLists(snap);
      const candidates = channelModels.filter(planAvailable);
      if (!candidates.length) { toast.error("该渠道暂无可用模型"); return; }
      const best = candidates.reduce((a, b) => {
        const kept = (m: typeof a) => { const p = planCarry(m, snap.mode, nextRefs, nextVideos, nextAudios).keep; return p.images.length + p.videos.length + p.audios.length; };
        return kept(b) > kept(a) ? b : a;
      });
      carry.current = { mode: snap.mode, refs: nextRefs, videos: nextVideos, audios: nextAudios };
      parked.current = [];
      toast.info("原模型已下架或暂停，已切换到支持这些素材的方案");
      setRouteId(best.id);
      return;
    }
    const first = channelModels.find(planAvailable) ?? channelModels[0];
    if (first && !channelModels.some((m) => m.id === routeId)) setRouteId(first.id);
  }, [data, routeId, channel]);
  useEffect(() => {
    if (!model) return;
    if (pending.current?.routeId === model.id && pending.current.channel === channel) return;
    setMode(model.modes[0] ?? "text");
    setResolution(model.resolutions[0] ?? "");
    setDuration(model.durations.includes(5) ? 5 : model.durations[0] ?? 5);
    setRatio(model.ratios.includes("16:9") ? "16:9" : model.ratios[0] ?? "16:9");
    const carried = carry.current;
    carry.current = null;
    if (!carried) { setRefs([]); setVideoFiles([]); setAudioFiles([]); return; }
    const ids = new Set([...carried.refs, ...carried.videos, ...carried.audios].map((x) => x.id));
    const extra = parked.current.filter((x) => !ids.has(x.id));
    const plan = planCarry(model, carried.mode, [...carried.refs, ...extra.filter((x): x is Ref => !("kind" in x))], [...carried.videos, ...extra.filter((x): x is UploadedMedia => "kind" in x && x.kind === "video")], [...carried.audios, ...extra.filter((x): x is UploadedMedia => "kind" in x && x.kind === "audio")]);
    parked.current = plan.dropped as (Ref | UploadedMedia)[];
    setMode(plan.mode);
    const gen = ++carryGen.current;
    const images = plan.keep.images.map((r, i) => ({ ...r, error: undefined, progress: 0, role: plan.mode === "references" ? "reference_image" as const : i === 0 ? "first_frame" as const : "last_frame" as const }));
    const videos = plan.keep.videos.map((f) => ({ ...f, error: undefined, progress: 0 }));
    const audios = plan.keep.audios.map((f) => ({ ...f, error: undefined, progress: 0 }));
    setRefs(images); setVideoFiles(videos); setAudioFiles(audios);
    promptInput.current?.remove(plan.dropped.map((d) => d.id));
    if (plan.dropped.length) toast.info(`新方案不支持的 ${plan.dropped.length} 个参考素材已移除`);
    const source = channel; const routeForUpload = model.id;
    const done = (oldId: string, id: string, item: { name: string; kind: "image" | "video" | "audio"; preview: string; thumbnail?: string | undefined }) => {
      if (gen !== carryGen.current) return;
      promptInput.current?.replace(oldId, { ...item, id, token: referenceToken(item.name) });
    };
    const fail = (e: unknown) => ({ progress: undefined, error: userErrorMessage(e, "上传失败，请重试") });
    for (const r of images) {
      void (async () => {
        const file = r.original as File;
        try {
          await validateImageFile(file, model);
          const { id } = await upload({ data: imageReferenceForm(source, routeForUpload, file) });
          if (gen !== carryGen.current) return;
          setRefs((items) => items.map((x) => x.id === r.id ? { ...x, id, progress: undefined } : x));
          done(r.id, id, { name: r.name, kind: "image", preview: r.preview });
        } catch (e) { if (gen === carryGen.current) setRefs((items) => items.map((x) => x.id === r.id ? { ...x, ...fail(e) } : x)); }
      })();
    }
    for (const [list, set] of [[videos, setVideoFiles], [audios, setAudioFiles]] as const) {
      for (const f of list) {
        void (async () => {
          const file = f.original as File;
          try {
            await validateMediaFile(model, f.kind, file);
            const form = mediaReferenceForm(source, routeForUpload, f.kind, file);
            const { id } = await uploadMediaWithRetry(() => uploadMedia({ data: form }));
            if (gen !== carryGen.current) return;
            set((items) => items.map((x) => x.id === f.id ? { ...x, id, progress: undefined } : x));
            done(f.id, id, f);
          } catch (e) { if (gen === carryGen.current) set((items) => items.map((x) => x.id === f.id ? { ...x, ...fail(e) } : x)); }
        })();
      }
    }
  }, [model?.id, channel]);
  useEffect(() => {
    const snap = pending.current;
    if (!snap || !model || model.id !== snap.routeId || channel !== snap.channel) return;
    if (snap.mode && model.modes.includes(snap.mode) && mode !== snap.mode) {
      setMode(snap.mode);
      return;
    }
    pending.current = null;
    if (model.resolutions.includes(snap.resolution)) setResolution(snap.resolution);
    if (model.durations.includes(snap.duration)) setDuration(snap.duration);
    if (model.ratios.includes(snap.ratio)) setRatio(snap.ratio);
    const { nextRefs, nextVideos, nextAudios } = applySnapshotLists(snap);
    parked.current = [];
    setRefs(nextRefs); setVideoFiles(nextVideos); setAudioFiles(nextAudios);
    for (const item of [...nextRefs, ...nextVideos, ...nextAudios]) {
      if (!interruptedDraft.current.has(item.id) || !item.original) continue;
      const kind = "kind" in item ? item.kind : "image";
      const update = (patch: { id?: string; progress: number | undefined; error?: string | undefined }) => {
        if (kind === "image") setRefs((list) => list.map((entry) => entry.id === item.id ? { ...entry, ...patch } : entry));
        else (kind === "video" ? setVideoFiles : setAudioFiles)((list) => list.map((entry) => entry.id === item.id ? { ...entry, ...patch } : entry));
      };
      const original = item.original;
      void (async () => {
        try {
          let id: string;
          if (kind === "image") {
            await validateImageFile(original, model);
            ({ id } = await upload({ data: imageReferenceForm(channel, model.id, original), fetch: uploadProgressFetch((progress) => update({ progress })) }));
          } else {
            await validateMediaFile(model, kind, original);
            ({ id } = await uploadMediaWithRetry(() => uploadMedia({ data: mediaReferenceForm(channel, model.id, kind, original), fetch: uploadProgressFetch((progress) => update({ progress })) })));
          }
          update({ id, progress: undefined });
          promptInput.current?.replace(item.id, { id, kind, name: item.name, preview: item.preview, token: referenceToken(item.name) });
        } catch (error) { update({ progress: undefined, error: userErrorMessage(error, "素材上传中断，请重新上传") }); }
      })();
    }
    interruptedDraft.current.clear();
  }, [model?.id, channel, mode, restoreTick]);

  const copyTask = async (task: QueueTask) => {
    if (uploading || submitting) return;
    const source = (["A", "B", "C", "D"].includes(task.api_source) ? task.api_source : "A") as ModelChannel;
    setRestoring(true);
    let temporaryMedia: Awaited<ReturnType<typeof restoreDurableMedia>> = [];
    try {
      const parsed = snapshotSchema.safeParse(task.reuse_snapshot);
      let snapshot: TaskSnapshot;
      if (parsed.success) {
        snapshot = { ...parsed.data, doc: parsed.data.doc ?? null };
        const media = await restoreDurableMedia(snapshot);
        temporaryMedia = media;
        const ids = await restoreReferences({ data: { id: task.id } });
        if (media.some((item) => !ids.some(({ oldId }) => oldId === item.id))) {
          throw new Error("部分参考素材未恢复成功，请重试；当前内容未替换");
        }
        const previews = new Map(ids.map(({ oldId, id }) => {
          const item = media.find((m) => m.id === oldId);
          return [oldId, { id, preview: item?.preview ?? "", thumbnail: item?.thumbnail }];
        }));
        restoredMedia.current = media.map((m) => ({ ...m, id: previews.get(m.id)?.id ?? m.id }));
        snapshot = { ...snapshot, media: restoredMedia.current, doc: snapshot.doc ? remapDoc(snapshot.doc, previews) : null };
      } else {
        snapshot = loadSnapshot(task.id) ?? { channel: source, routeId: task.route_id, mode: "", resolution: task.resolution ?? "", duration: task.duration ?? 5, ratio: task.ratio ?? "", prompt: task.prompt ?? "", doc: null, media: [] };
        toast.info("旧任务未保存云端素材，只能恢复原有记录");
      }
      pending.current = snapshot;
      setChannel(snapshot.channel);
      setRouteId(snapshot.routeId);
      setRestoreTick((n) => n + 1);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      temporaryMedia.forEach((item) => URL.revokeObjectURL(item.preview));
      restoredMedia.current = [];
      toast.error((error as Error).message || "任务恢复失败，当前内容未替换");
    }
    finally { setRestoring(false); }
  };

  const draftReady = useCreationDraft<Omit<TaskSnapshot, "media">>({
    userId: user?.id, kind: "video", canSave: !pending.current,
    value: { fields: { channel, routeId, mode, resolution, duration, ratio, prompt, doc: draftPrompt(promptInput.current?.getDoc() ?? null) },
      media: [...refs.map((item) => ({ ...item, kind: "image" as const })), ...videoFiles.map((item) => ({ ...item, role: "reference_video" })), ...audioFiles.map((item) => ({ ...item, role: "reference_audio" }))].map((item) => ({ id: item.id, name: item.name, kind: item.kind, role: item.role, original: item.original, preview: item.preview, pending: item.progress !== undefined, ...("thumbnail" in item && item.thumbnail ? { thumbnail: item.thumbnail } : {}) })) },
    restore: (draft) => {
      interruptedDraft.current = new Set(draft.media.filter((item) => item.pending).map((item) => item.id));
      const media = draft.media.flatMap((item) => item.original ? [{ ...item, original: item.original, role: item.role ?? (item.kind === "image" ? "reference_image" : `reference_${item.kind}`) }] : []);
      restoredMedia.current = media;
      pending.current = { ...draft.fields, media };
      setPrompt(draft.fields.prompt); setChannel(draft.fields.channel); setRouteId(draft.fields.routeId); setRestoreTick((tick) => tick + 1);
    },
  });
  const price = useMemo(() => (model ? userPrice(model, resolution, duration, data?.markup ?? 1) : null), [model, resolution, duration, data]);
  const maxImages = mode === "text" ? 0 : mode === "first_frame" ? 1 : mode === "first_last_frame" ? 2 : model?.references?.images ?? 0;
  const minImages = mode === "references" ? model?.references?.min_images ?? 0 : maxImages;

  const onFiles = async (files: FileList | null) => {
    if (!files || !draftReady || restoring || submitting) return;
    const valid: File[] = [];
    for (const file of Array.from(files)) {
      try { await validateImageFile(file, model); valid.push(file); }
      catch (error) { toast.error(userErrorMessage(error, "图片不符合当前模型要求")); }
    }
    addImages(valid);
  };

  const submit = async () => {
    if (!draftReady || submitLock.current || uploading || !model || !planAvailable(model) || price == null) return;
    if (refs.some((r) => r.error)) { toast.error("请移除上传失败的图片并重新上传"); return; }
    if ([...videoFiles, ...audioFiles].some((r) => r.error)) { toast.error("请移除上传失败的素材并重新上传"); return; }
    if (readyImages.length < minImages) { toast.error(`至少需要 ${minImages} 张图片`); return; }
    try {
      for (const ref of refs) if (ref.original) await validateImageFile(ref.original, model);
      for (const file of videoFiles) if (file.original) await validateMediaFile(model, "video", file.original);
      for (const file of audioFiles) if (file.original) await validateMediaFile(model, "audio", file.original);
    } catch (error) {
      toast.error(userErrorMessage(error, "参考素材不符合当前模型要求"));
      return;
    }
    submitLock.current = true;
    setSubmitting(true);
    if (readWaitGame()) setGameOpen(true);
    setSubmissionError("");
    setSubmissionStage("正在保存参考素材");
    try {
      const doc = promptInput.current?.getDoc() ?? null;
      const media = [...refs.map((r) => ({ ...r, kind: "image" as const })), ...videoFiles.map((f) => ({ ...f, role: "reference_video" })), ...audioFiles.map((f) => ({ ...f, role: "reference_audio" }))];
      const snapshot = await prepareDurableSnapshot({ channel, routeId: model.id, mode, resolution, duration, ratio, prompt, doc }, media);
      const reuse_snapshot = snapshotSchema.parse(snapshot);
      setSubmissionStage("正在提交上游");
      const { id } = await create({ data: { source: channel, expected_cost: price, route_id: model.id, prompt, duration, resolution, ratio, task_mode: mode as "text", reuse_snapshot, references: [...refs.map(({ id, role }) => ({ id, role })), ...videoFiles.map(({ id }) => ({ id, role: "reference_video" as const })), ...audioFiles.map(({ id }) => ({ id, role: "reference_audio" as const }))], videos: [], audios: [] } });
      void saveSnapshot(id, { channel, routeId: model.id, mode, resolution, duration, ratio, prompt, doc }, media).catch(() => null);
      if (!gameNotice("视频任务已提交，正在生成")) toast.success("任务已进入队列");
    } catch (e) {
      const message = userErrorMessage(e, "提交未完成，请查看任务队列确认结果");
      setSubmissionError(message); toast.error(message);
    }
    finally {
      submitLock.current = false; setSubmitting(false); setSubmissionStage("");
      void queryClient.invalidateQueries({ queryKey: ["generations"] });
      window.dispatchEvent(new Event("account-credits-updated"));
    }
  };

  return (
    <main className="studio-workspace studio-accent mx-auto grid w-full min-w-0 max-w-7xl grid-cols-1 items-start gap-6 px-4 pt-5 pb-8 sm:pl-5 sm:pr-8 lg:grid-cols-[minmax(0,1fr)_300px] lg:pr-10 lg:pt-7 lg:pb-10">
      <section className="@container min-w-0 space-y-5">
        <ModelSelector models={channelModels} routeId={routeId} markup={data?.markup ?? 1} onChange={(id) => { if (uploading || submitting || id === routeId) return; captureCarry(); setRouteId(id); }} channel={channel} onChannelChange={(next) => { if (uploading || submitting || next === channel) return; captureCarry(); setChannel(next); setRouteId(""); setRefs([]); setVideoFiles([]); setAudioFiles([]); }} />
        {isLoading && <Loader2 aria-label="加载模型" className="h-6 w-6 animate-spin text-primary-accent" />}
        {!isLoading && (data?.error || !channelModels.length) && <p role="status" className="text-sm text-muted-foreground">{data?.error ?? "暂无可用模型"}</p>}

        {model && <>
        {model && model.modes.length > 1 && (
          <div className="studio-section space-y-3"><Label>生成方式</Label>
            <div className="flex flex-wrap gap-2">
              {model.modes.map((m) => (
                <Button key={m} size="sm" disabled={uploading || submitting} variant="outline" className={mode === m ? "studio-selected" : undefined} onClick={() => startTransition(() => { parked.current = []; setMode(m); setRefs([]); setVideoFiles([]); setAudioFiles([]); })}>{m === "references" ? "参考素材生成" : TASK_MODE_LABEL[m] ?? m}</Button>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-5">
        {maxImages > 0 && (
          <div className="studio-section min-w-0 space-y-2">
            <div className="flex items-center justify-between gap-2"><Label>{mode === "first_last_frame" ? "首帧和尾帧图片" : mode === "first_frame" ? "首帧图片" : `参考图片（最多 ${maxImages} 张）`}</Label><span className="text-xs text-muted-foreground">{refs.length} 张</span></div>
            {refs.length > 0 || imageBusy ? <ReferenceRail label="参考图片列表">
              {refs.map((r, i) => (
                <div key={r.id + i} className="w-24 shrink-0">
                <div className={`relative ${MEDIA_FRAME} overflow-hidden rounded-lg border bg-muted`}>
                  <Button variant="ghost" aria-label={`查看${r.name}`} className="h-full w-full cursor-zoom-in rounded-none p-0" onClick={() => setViewing(r)}><img src={r.preview} alt={r.name} className="h-full w-full object-contain" /></Button>
                  <span className="absolute bottom-1 left-1 rounded bg-background/80 px-1 text-xs text-foreground">{i + 1}</span>
                  <Button size="icon" variant="secondary" aria-label="移除" onClick={() => setRefs((items) => items.filter((item) => item.id !== r.id))} className="absolute right-1 top-1 h-5 w-5"><X className="h-3 w-3" /></Button>
                </div>
                {r.progress !== undefined ? <div role="status" className="mt-1 space-y-1"><div className="flex justify-between text-xs text-muted-foreground"><span>上传中</span><span>{r.progress}%</span></div><Progress aria-label={`${r.name}上传进度`} value={r.progress} /></div> : r.error ? <p role="alert" className="mt-1 break-words text-xs text-destructive">{r.error}</p> : <Button size="sm" variant="ghost" className="mt-1 h-7 w-full px-1 text-primary-accent" onClick={() => promptInput.current?.insert({ ...r, kind: "image", token: referenceToken(r.name) })}>@引用</Button>}
                </div>
              ))}
              {refs.length < maxImages && (
                <Button variant="outline" aria-label="添加参考图片" className={`${MEDIA_FRAME} shrink-0 border-dashed text-muted-foreground`} disabled={restoring || submitting} onClick={() => imageInput.current?.click()}>
                  <ImagePlus className="h-5 w-5" />
                </Button>
              )}
            </ReferenceRail> : <Button variant="ghost" className="h-20 w-full flex-col gap-2 text-muted-foreground" disabled={restoring || submitting} onClick={() => imageInput.current?.click()}><ImagePlus className="h-5 w-5" /><span>添加参考图片</span></Button>}
            <input ref={imageInput} type="file" aria-label="上传参考图片文件" accept="image/png,image/jpeg,image/webp" multiple className="hidden" disabled={restoring || submitting} onChange={(e) => { void onFiles(e.target.files); e.target.value = ""; }} />
          </div>
        )}
        {mode === "references" && <div className="flex flex-wrap items-start gap-4">
          {mediaRule(model, "audio").max > 0 && <div className="studio-section studio-media-section min-w-0 basis-60 flex-1"><MediaUploads model={model} kind="audio" files={audioFiles} usedUrls={0} disabled={restoring || submitting} onChange={setAudioFiles} onBusy={setAudioBusy} onReference={(file) => promptInput.current?.insert({ ...file, token: referenceToken(file.name) })} /></div>}
          {mediaRule(model, "video").max > 0 && <div className="studio-section studio-media-section min-w-0 basis-60 flex-1"><MediaUploads model={model} kind="video" files={videoFiles} usedUrls={0} disabled={restoring || submitting} onChange={setVideoFiles} onBusy={setVideoBusy} onReplace={(oldId, file) => promptInput.current?.replace(oldId, { ...file, token: referenceToken(file.name) })} onReference={(file) => promptInput.current?.insert({ ...file, token: referenceToken(file.name) })} /></div>}
        </div>}
        </div>

        <div className="studio-section"><ReferencePrompt ref={promptInput} value={prompt} onChange={setPrompt} materials={materials} limit={model?.prompt_limit ?? 15000} /></div>
        </>}
      {model && <div className="studio-section generation-controls space-y-6">
        <div className="grid gap-5 @lg:grid-cols-2 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_160px]">
        <Option label="清晰度" values={model?.resolutions ?? []} value={resolution} onChange={setResolution} />
        <Option label="画面比例" values={model?.ratios ?? []} value={ratio} onChange={setRatio} />
        <VideoDuration durations={model.durations} value={duration} onChange={setDuration} disabled={uploading || submitting} />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-xs text-muted-foreground">本次消耗</div>
          <div className="mt-1 font-display text-2xl font-semibold text-foreground">{price ?? "—"} <span className="text-sm font-normal text-muted-foreground">积分</span></div>
        </div>
        <Button variant="action" className="w-full sm:w-56" size="lg" disabled={submitting || uploading || price == null || !model || !planAvailable(model)} onClick={submit}>
          {submitting ? <><Loader2 className="h-4 w-4 animate-spin" />{submissionStage}</> : "生成视频"}
        </Button>
        </div>
        <p className="text-xs text-muted-foreground">生成失败会自动退回积分。</p>
      </div>}
      <WaitGameDialog open={gameOpen} onOpenChange={setGameOpen} status={submissionStage || undefined} />
      {viewing && <ImagePreviewDialog image={viewing} onClose={() => setViewing(null)} />}
      </section>
      <TaskQueue onCopy={copyTask} disabled={uploading || submitting} submitting={submissionStage || undefined} submissionError={submissionError || undefined} />
    </main>
  );
}

function Option({ label, values, value, onChange }: { label: string; values: string[]; value: string; onChange: (v: string) => void }) {
  return (
    <div className="space-y-2"><Label>{label}</Label>
      <div className="flex flex-wrap gap-2">
        {values.map((v) => <Button key={v} size="sm" variant="outline" className={v === value ? "studio-selected" : undefined} onClick={() => onChange(v)}>{v}</Button>)}
      </div>
    </div>
  );
}
