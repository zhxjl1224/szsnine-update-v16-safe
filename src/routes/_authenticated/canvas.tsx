import { WaitGameDialog, gameNotice } from "@/components/WaitGame";
import { TaskRefreshButton } from "@/components/TaskRefreshButton";
import { readMyGenerations } from "@/lib/my-generations";
import { CanvasGuide } from "@/components/canvas/CanvasGuide";
import { pinchView, type TouchPoint } from "@/lib/canvas-gestures";
import { canvasPreviewAspect, CANVAS_GEN_DEFAULT_HEIGHT, canvasVideoState, newCanvasTaskId, pendingCanvasTask, type PendingCanvasTask } from "@/lib/canvas-preview";
import { audioTrackOffset, audioTrackWidth, audioWaveformPeaks, fallbackAudioWaveformPeaks, formatMediaDuration, mediaDimensionsText } from "@/lib/canvas-media";
import { directedCanvasEdge, pendingCanvasReferences, upstreamPosition } from "@/lib/canvas-graph";
import { ImageSettings } from "@/components/ImageSettings";
import { VideoDuration } from "@/components/VideoDuration";
import { type ChannelCImageQuality } from "@/lib/channel-c";
import { VipBadge } from "@/components/VipBadge";
import { readWaitGame } from "@/hooks/use-wait-game";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Fragment, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { toast } from "sonner";
import { fetchImageBlob, saveImageBlob } from "@/lib/image-download";
import { Moon, Sun, Camera, Copy, CopyPlus, ClipboardPaste, Download, Maximize2, Minimize2, Pause, Play, ArrowUp, SlidersHorizontal, Zap, Trash2, Scissors, ArrowLeft, Clapperboard, Image as ImageIcon, Loader2, Minus, Music, Plus, Upload, Video, X, History, LayoutGrid, Undo2, MousePointer2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { MediaCropDialog } from "@/components/canvas/MediaCropDialog";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { RETENTION_NOTICE, isPastRetention, retentionLeftText, taskStartTime } from "@/lib/task-retention";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ReferencePrompt, type ReferencePromptHandle } from "@/components/ReferencePrompt";
import { referenceToken, type PromptNode, type ReferenceMention } from "@/lib/reference-mentions";
import { restoreDurableMedia, remapDoc } from "@/lib/task-snapshots";
import { snapshotSchema } from "@/lib/task-reuse";
import { loadImageTaskRefs } from "@/lib/image-task-refs";
import { createImage, getImageModels, getImageAccess, listMyImages } from "@/lib/image.functions";
import { imageKeyGroup, imagePrice, IMAGE_MAX_REFERENCES } from "@/lib/image-models";
import { refreshMyGenerations, refreshCanvasGeneration, createGeneration, getModels, uploadCanvasReference, uploadMediaReference, uploadReference } from "@/lib/app.functions";
import { modelsForChannel, planAvailable, type ModelChannel } from "@/lib/model-catalog";
import { userPrice } from "@/lib/pricing";
import { canvasReferenceForm, imageReferenceForm, mediaReferenceForm, uploadMediaWithRetry } from "@/lib/media-upload";
import { canvasFileKind, validateCanvasFile, validateImageFile, validateMediaFile } from "@/lib/media-rules";
import { uploadProgressFetch } from "@/lib/upload-progress";
import { supabase } from "@/integrations/supabase/client";
import { TaskVideo } from "@/components/TaskVideo";
import { getVideoAccess } from "@/lib/video-access.functions";
import { STATUS_LABEL } from "@/lib/pricing";
import { useProfile, useSession } from "@/hooks/use-session";
import { listProjects, getProject, saveProject, deleteProject, exportProject, importProject, projectPreviewSource, type CanvasProject } from "@/lib/canvas-projects";
import { userErrorMessage } from "@/lib/user-error";

export const Route = createFileRoute("/_authenticated/canvas")({
  head: () => ({ meta: [{ title: "无限画布 · Szsnine" }, { name: "description", content: "在无限画布上摆放素材，双击生成图片或视频。" }, { property: "og:title", content: "无限画布 · Szsnine" }, { property: "og:description", content: "上传图片、视频、音频到画布，@引用素材生成 AI 图片和视频。" }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: CanvasPage,
});

type MediaKind = "image" | "video" | "audio";
type GenInit = { prompt?: string; doc?: PromptNode | null; channel?: ModelChannel; routeId?: string; resolution?: string; duration?: number; ratio?: string; modelId?: string; quality?: ChannelCImageQuality; taskId?: string; pending?: PendingCanvasTask | null };
type Node = { id: string; x: number; y: number; w?: number } & ({ type: "media"; kind: MediaKind; name: string; url: string; localPreview?: string; file?: File; progress?: number | undefined; checking?: boolean | undefined; uploadError?: string | undefined } | { type: "gen"; kind: "image" | "video"; init?: GenInit });
type Edge = { from: string; to: string };
type View = { x: number; y: number; scale: number };
type UploadRequest = (validate?: (file: File, kind: MediaKind) => void | Promise<void>) => void;

function formatCanvasError(err: unknown): string {
  return userErrorMessage(err);
}

const ACCEPT: Record<MediaKind, string> = { image: "image/png,image/jpeg,image/webp", video: "video/mp4,video/quicktime,video/webm", audio: "audio/mpeg,audio/wav,audio/x-wav,audio/mp4,audio/aac" };
const uid = () => crypto.randomUUID();

function ProjectPreview({ project }: { project: CanvasProject }) {
  const source = projectPreviewSource(project);
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!source) { setUrl(undefined); return; }
    const next = typeof source === "string" ? source : URL.createObjectURL(source);
    setUrl(next);
    return () => { if (typeof source !== "string") URL.revokeObjectURL(next); };
  }, [source]);
  return <div className="canvas-project-preview flex aspect-[4/3] w-full items-center justify-center overflow-hidden">
    {url ? <img src={url} alt={`${project.name}预览`} className="h-full w-full object-contain" /> : <ImageIcon className="h-8 w-8 opacity-25" />}
  </div>;
}

function CanvasPage() {
  const [open, setOpen] = useState<CanvasProject | null>(null);
  const [list, setList] = useState<CanvasProject[] | null>(null);
  const importInput = useRef<HTMLInputElement>(null);
  const [all, setAll] = useState(false);
  const [light, setLight] = useState(false);
  useEffect(() => { setLight(localStorage.getItem("canvas-theme") === "light"); }, []);
  useEffect(() => { const h = document.documentElement; h.classList.toggle("canvas-light", light); return () => h.classList.remove("canvas-light"); }, [light]);
  const reload = () => listProjects().then(setList).catch(() => setList([]));
  useEffect(() => { if (!open) void reload(); }, [open]);
  if (open) return <CanvasEditor key={open.id} project={open} onBack={() => setOpen(null)} />;
  const create = async () => { const p: CanvasProject = { id: uid(), name: `未命名项目 ${new Date().toLocaleString("zh-CN", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}`, updatedAt: Date.now(), nodes: [], edges: [], outputs: {}, view: { x: 0, y: 0, scale: 1 } }; await saveProject(p); setOpen(p); };
  const download = async (p: CanvasProject) => { const full = await getProject(p.id); if (!full) return; const b = await exportProject(full); const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = `${full.name}.szcanvas.json`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); };
  const onImport = async (f: File | undefined) => { if (!f) return; try { const p = await importProject(f); await saveProject(p); toast.success("项目已导入"); void reload(); } catch (e) { toast.error(e instanceof Error ? e.message : "导入失败"); } };
  return (
    <main className="canvas-stage canvas-home fixed inset-0 z-40 flex flex-col overflow-auto">
      <div className="canvas-homebar flex items-center justify-between p-3">
        <Link to="/create" className="canvas-tool canvas-top flex h-9 items-center gap-2 rounded-xl px-3.5 text-sm font-medium"><ArrowLeft className="h-[17px] w-[17px]" strokeWidth={1.5} />返回</Link>
        <div className="flex gap-1.5">
          <button type="button" className="canvas-tool canvas-top flex h-9 items-center gap-2 rounded-xl px-3.5 text-sm" onClick={() => importInput.current?.click()}><Upload className="h-[17px] w-[17px]" strokeWidth={1.5} />导入项目</button>
          <button type="button" aria-label="切换主题" className="canvas-tool canvas-top flex h-9 w-9 items-center justify-center rounded-xl" onClick={() => { setLight((v) => { localStorage.setItem("canvas-theme", v ? "dark" : "light"); return !v; }); }}>{light ? <Moon className="h-[18px] w-[18px]" /> : <Sun className="h-[18px] w-[18px]" />}</button>
        </div>
        <input ref={importInput} type="file" accept=".json,application/json" className="hidden" onChange={(e) => { void onImport(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
      <div className="mx-auto flex w-full max-w-5xl flex-col items-center px-6 pb-16 pt-[8vh]">
        <h1 className="mb-8 text-2xl font-semibold">无限画布</h1>
        <Button variant="ghost" type="button" onClick={() => void create()} className="canvas-card canvas-new group flex h-44 w-full max-w-2xl flex-col items-center justify-center gap-4 rounded-lg text-lg font-medium"><span className="canvas-new-icon flex h-14 w-20 items-center justify-center rounded-lg"><Plus className="h-7 w-7" /></span>新建项目</Button>
        <p className="mt-4 text-xs opacity-60">项目只保存在当前浏览器，不占用服务器；换设备请先「下载」再「导入」。</p>
        <div className="mt-12 w-full">
          <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-medium opacity-80">历史项目</h2>{list && list.length > 4 && <button type="button" className="text-xs opacity-70 hover:opacity-100" onClick={() => setAll((v) => !v)}>{all ? "收起" : `全部（${list.length}）`}</button>}</div>
          {list === null ? <p className="text-sm opacity-60">加载中…</p> : list.length === 0 ? <p className="text-sm opacity-60">还没有项目</p> : (
            <div className="grid grid-cols-1 gap-4 min-[460px]:grid-cols-2 lg:grid-cols-4">
              {(all ? list : list.slice(0, 4)).map((p) => (
                <div key={p.id} className="canvas-card group flex min-w-0 flex-col overflow-hidden rounded-lg">
                  <Button variant="ghost" type="button" aria-label={`打开项目 ${p.name}`} className="canvas-project-open block h-auto w-full whitespace-normal rounded-none p-0 text-left" onClick={() => void getProject(p.id).then((f) => f && setOpen(f))}>
                    <ProjectPreview project={p} />
                    <div className="px-3 pt-3">
                      <div className="truncate text-sm font-medium">{p.name}</div>
                      <div className="mt-1 text-xs font-normal opacity-60">{p.nodes.length} 个节点 · {new Date(p.updatedAt).toLocaleDateString("zh-CN")}</div>
                    </div>
                  </Button>
                  <div className="flex items-center gap-1 px-2 pb-2 pt-3">
                    <Button variant="ghost" size="sm" type="button" className="canvas-project-action gap-1 px-1.5 opacity-70 hover:opacity-100" onClick={() => void download(p)}><Download className="h-3.5 w-3.5" />下载</Button>
                    <Button variant="ghost" size="sm" type="button" className="canvas-project-action px-1.5 opacity-70 hover:opacity-100" onClick={() => { const n = prompt("项目名称", p.name)?.trim(); if (n) void getProject(p.id).then((f) => f && saveProject({ ...f, name: n })).then(reload); }}>重命名</Button>
                    <Button variant="ghost" size="icon" type="button" aria-label={`删除项目 ${p.name}`} className="canvas-project-action ml-auto h-8 w-8 opacity-70 hover:opacity-100" onClick={() => { if (confirm(`删除「${p.name}」？`)) void deleteProject(p.id).then(reload); }}><Trash2 className="h-3.5 w-3.5" /></Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

function hydrateSavedNodes(list: CanvasProject["nodes"], trackBlob?: (url: string) => void): Node[] {
  return list.map((n) => {
    if (n.type === "gen") return n as Node;
    const w = typeof n.w === "number" ? { w: n.w } : {};
    if (n.blob) {
      const file = new File([n.blob], n.name, { type: n.mime || n.blob.type });
      const url = URL.createObjectURL(file);
      trackBlob?.(url);
      return { id: n.id, x: n.x, y: n.y, ...w, type: "media", kind: n.kind, name: n.name, url, file };
    }
    return { id: n.id, x: n.x, y: n.y, ...w, type: "media", kind: n.kind, name: n.name, url: n.url ?? "" };
  });
}

function serializeNodes(list: Node[]): CanvasProject["nodes"] {
  return list.filter((n) => n.type === "gen" || n.url || n.file).map((n) => {
    const w = typeof n.w === "number" ? { w: n.w } : {};
    if (n.type === "gen") return { id: n.id, x: n.x, y: n.y, ...w, type: "gen" as const, kind: n.kind, init: n.init };
    if (n.file) return { id: n.id, x: n.x, y: n.y, ...w, type: "media" as const, kind: n.kind, name: n.name, blob: n.file, mime: n.file.type };
    return { id: n.id, x: n.x, y: n.y, ...w, type: "media" as const, kind: n.kind, name: n.name, url: n.url };
  });
}

function historySignature(nodes: Node[], edges: Edge[]) {
  return JSON.stringify({
    nodes: nodes.map((n) => n.type === "gen"
      ? { id: n.id, x: n.x, y: n.y, w: n.w, type: n.type, kind: n.kind, init: n.init }
      : { id: n.id, x: n.x, y: n.y, w: n.w, type: n.type, kind: n.kind, name: n.name }),
    edges,
  });
}

function CanvasEditor({ project, onBack }: { project: CanvasProject; onBack: () => void }) {
  const preQc = useQueryClient();
  const preImg = useServerFn(getImageModels);
  const preVid = useServerFn(getModels);
  useEffect(() => {
    // Warm model lists so the first image/video box opens instantly.
    void preQc.prefetchQuery({ queryKey: ["image-models"], queryFn: () => preImg(), staleTime: 5 * 60 * 1000 });
    void preQc.prefetchQuery({ queryKey: ["models", "A"], queryFn: () => preVid({ data: { source: "A" } }), staleTime: 5 * 60 * 1000 });
  }, [preQc, preImg, preVid]);
  // Keep session blob URLs alive until editor unmount so Ctrl+Z can restore deleted media.
  const sessionBlobUrls = useRef(new Set<string>());
  const trackBlobUrl = (url: string) => { sessionBlobUrls.current.add(url); };
  const [nodes, setNodes] = useState<Node[]>(() => hydrateSavedNodes(project.nodes, trackBlobUrl));
  const [projectName, setProjectName] = useState(project.name);
  const [editingName, setEditingName] = useState(false);
  const commitProjectName = (value: string) => {
    const name = value.trim() || projectName;
    setProjectName(name);
    setEditingName(false);
  };
  const [light, setLight] = useState(false);
  useEffect(() => { setLight(localStorage.getItem("canvas-theme") === "light"); }, []);
  useEffect(() => { const h = document.documentElement; h.classList.toggle("canvas-light", light); localStorage.setItem("canvas-theme", light ? "light" : "dark"); return () => h.classList.remove("canvas-light"); }, [light]);
  const [view, setView] = useState<View>(project.view);
  const [menu, setMenu] = useState<{ sx: number; sy: number; x: number; y: number; kind: "upload" | "create"; upstreamFor?: string; from?: string; froms?: string[] } | null>(null);
  const board = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const pendingKind = useRef<{ kind?: MediaKind; x: number; y: number; target?: string; validate?: (file: File, kind: MediaKind) => void | Promise<void> } | null>(null);
  const uploadCanvas = useServerFn(uploadCanvasReference);
  // Preview URLs are session-only; persistence and provider references still use url.
  const localPreviews = useRef(new Map<string, string>());
  useEffect(() => {
    const previews = localPreviews.current;
    const blobs = sessionBlobUrls.current;
    return () => {
      previews.forEach((url) => URL.revokeObjectURL(url));
      previews.clear();
      blobs.forEach((url) => URL.revokeObjectURL(url));
      blobs.clear();
    };
  }, []);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [panning, setPanning] = useState(false);
  const pan = useRef<{ px: number; py: number; vx: number; vy: number } | null>(null);
  const touches = useRef(new Map<number, TouchPoint>());
  const pinch = useRef<{ view: View; points: [TouchPoint, TouchPoint] } | null>(null);
  const [gameOpen, setGameOpen] = useState(false);
  const confirmAndPlay = async () => { if (readWaitGame()) setGameOpen(true); return true; };
  const [edges, setEdges] = useState<Edge[]>(project.edges);
  const [outputs, setOutputs] = useState<Record<string, { kind: "image" | "video"; url: string; taskId?: string }>>(project.outputs);
  const projectSnapshot = () => ({ ...project, name: projectName, updatedAt: Date.now(), view, edges, outputs,
    nodes: serializeNodes(nodes), history: hist.current.map((entry) => ({ nodes: serializeNodes(entry.nodes), edges: entry.edges })) });
  const leaveProject = async () => {
    try { await saveProject(projectSnapshot()); onBack(); }
    catch { toast.error("项目保存失败，请重试，暂未退出"); }
  };
  useEffect(() => {
    const t = setTimeout(() => {
      void saveProject(projectSnapshot()).catch(() => {});
    }, 600);
    return () => clearTimeout(t);
  }, [nodes, edges, outputs, view, project, projectName]);
  const [link, setLink] = useState<{ from: string; many?: string[]; pending?: boolean } | null>(null);
  const linkDot = useRef<SVGCircleElement>(null);
  const [group, setGroup] = useState<string[]>([]);
  const [marquee, setMarquee] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const groupDrag = useRef<{ x: number; y: number } | null>(null);
  const linkPath = useRef<SVGPathElement>(null);
  const linkTarget = useRef<string | null>(null);
  const linkBase = useRef<SVGPathElement>(null);
  const hoverEl = useRef<HTMLElement | null>(null);
  const linkPos = useRef<{ x: number; y: number } | null>(null);
  const [sizes, setSizes] = useState<Record<string, number>>({});
  const [hoverEdge, setHoverEdge] = useState<string | null>(null);
  const [hoverEdgePoint, setHoverEdgePoint] = useState({ x: 0, y: 0 });
  const nearestOnPath = (path: SVGPathElement, x: number, y: number) => {
    const total = path.getTotalLength();
    let best = 0, bestD = Infinity;
    const dist = (l: number) => { const p = path.getPointAtLength(l); return (p.x - x) ** 2 + (p.y - y) ** 2; };
    for (let i = 0; i <= 80; i++) { const l = (total * i) / 80, d = dist(l); if (d < bestD) { bestD = d; best = l; } }
    let step = total / 80;
    while (step > 0.25) { step /= 2; for (const l of [best - step, best + step]) { if (l < 0 || l > total) continue; const d = dist(l); if (d < bestD) { bestD = d; best = l; } } }
    const p = path.getPointAtLength(best);
    return { x: p.x, y: p.y };
  };
  const trackEdgePointer = (e: { currentTarget: SVGGElement; target: EventTarget; clientX: number; clientY: number }, placeCut = false) => {
    if (!placeCut && (e.target as Element).closest?.("[data-cut-edge]")) return true;
    const hitPath = e.currentTarget.querySelector<SVGPathElement>("[data-edge-hit]");
    if (!hitPath || !board.current) return false;
    const w = toWorld(e.clientX, e.clientY);
    const point = new DOMPoint(w.x, w.y);
    if (!hitPath.isPointInStroke(point)) {
      setHoverEdge(null);
      return false;
    }
    if (placeCut) setHoverEdgePoint(nearestOnPath(hitPath, w.x, w.y));
    return true;
  };
  const [selected, setSelected] = useState<string | null>(null);
  const [nodeMenu, setNodeMenu] = useState<{ id: string; sx: number; sy: number } | null>(null);
  const [cropId, setCropId] = useState<string | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [works, setWorks] = useState(false);
  const clip = useRef<Node | null>(null);
  const labelFor = (n: Node) => { if (n.type === "media") return n.name; return `${n.kind === "image" ? "图片节点" : "视频节点"} ${nodes.filter((x) => x.type === "gen" && x.kind === n.kind).findIndex((x) => x.id === n.id) + 1}`; };
  const duplicate = (n: Node, dx = 40, dy = 40) => { const copy = { ...n, id: uid(), x: n.x + dx, y: n.y + dy } as Node; setNodes((c) => [...c, copy]); setEdges((c) => [...c, ...c.filter((e) => e.to === n.id).map((e) => ({ from: e.from, to: copy.id })), ...c.filter((e) => e.from === n.id).map((e) => ({ from: copy.id, to: e.to }))]); setSelected(copy.id); };
  const copyToClipboard = async (n: Node) => {
    try {
      if (n.type === "media" && n.kind === "image") { const blob = await (await fetch(n.url)).blob(); const png = blob.type === "image/png" ? blob : await new Promise<Blob>((res) => { const img = new Image(); img.onload = () => { const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight; c.getContext("2d")!.drawImage(img, 0, 0); c.toBlob((b) => res(b!), "image/png"); }; img.src = n.url; }); await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]); }
      else await navigator.clipboard.writeText(labelFor(n));
      toast.success("已复制到剪贴板");
    } catch { toast.error("浏览器不允许复制到剪贴板"); }
  };
  const download = async (n: Node) => {
    let m = n.type === "media" ? n : outNode(n);
    if (!m) return;
    try {
      m = await freshMedia(n.id) ?? m;
      if (m.kind === "image") {
        saveImageBlob(await fetchImageBlob(m.url, m.name), m.name);
        return;
      }
      const a = document.createElement("a"); a.href = m.url; a.download = m.name; document.body.appendChild(a); a.click(); a.remove();
    } catch (e) { toast.error((e as Error).message || "下载失败"); }
  };
  const hist = useRef<{ nodes: Node[]; edges: Edge[] }[]>(
    (project.history ?? []).map((entry) => ({ nodes: hydrateSavedNodes(entry.nodes, trackBlobUrl), edges: entry.edges })),
  );
  const last = useRef<{ nodes: Node[]; edges: Edge[] }>({ nodes, edges });
  const lastSig = useRef(historySignature(nodes, edges));
  const skipHist = useRef(false);
  const [canUndo, setCanUndo] = useState(() => hist.current.length > 0);
  useEffect(() => {
    const sig = historySignature(nodes, edges);
    if (skipHist.current) { skipHist.current = false; last.current = { nodes, edges }; lastSig.current = sig; return; }
    if (sig === lastSig.current) { last.current = { nodes, edges }; return; }
    const prev = last.current;
    const t = setTimeout(() => { hist.current = [...hist.current, prev]; last.current = { nodes, edges }; lastSig.current = sig; setCanUndo(true); }, 350);
    return () => clearTimeout(t);
  }, [nodes, edges]);
  const undo = () => {
    const p = hist.current.pop();
    if (!p) return;
    skipHist.current = true;
    setNodes(p.nodes.map((n) => n.type === "media" ? { ...n, checking: undefined, progress: undefined } : n));
    setEdges(p.edges);
    setTidyPrev(null);
    setCanUndo(hist.current.length > 0);
  };
  const [tidyPrev, setTidyPrev] = useState<Node[] | null>(null);
  const tidy = () => {
    if (!nodes.length) return;
    const before = nodes;
    const hOf = (n: Node) => sizes[n.id] ?? (n.type === "gen" ? CANVAS_GEN_DEFAULT_HEIGHT : 80);
    const media = nodes.filter((n) => n.type === "media").sort((a, b) => a.y - b.y || a.x - b.x);
    const gens = nodes.filter((n) => n.type === "gen").sort((a, b) => a.y - b.y || a.x - b.x);
    const ox = Math.min(...nodes.map((n) => n.x)), oy = Math.min(...nodes.map((n) => n.y)), GAP = 24;
    const pos: Record<string, { x: number; y: number }> = {};
    let right = ox;
    if (media.length) {
      const cols = Math.ceil(Math.sqrt(media.length)), colW = Math.max(...media.map(nodeW));
      const colY = Array<number>(cols).fill(oy);
      media.forEach((n, i) => { const k = i % cols; pos[n.id] = { x: ox + k * (colW + GAP), y: colY[k]! }; colY[k] = colY[k]! + hOf(n) + GAP + 20; });
      right = ox + cols * (colW + GAP) + 120;
    }
    let gy = oy;
    gens.forEach((n) => { pos[n.id] = { x: right, y: gy }; gy += hOf(n) + GAP + 40; });
    setNodes(nodes.map((n) => pos[n.id] ? { ...n, ...pos[n.id] } : n));
    setTidyPrev(before);
  };
  const nodesRef = useRef(nodes); nodesRef.current = nodes;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement; if (t.closest("input,textarea,[contenteditable=true]")) return;
      if (e.code === "Space") { e.preventDefault(); setSpaceHeld(true); return; }
      const n = nodesRef.current.find((x) => x.id === selected);
      const mod = e.ctrlKey || e.metaKey;
      if (e.key === "Escape") { setMenu(null); setNodeMenu(null); setLink(null); return; }
      if (mod && !e.shiftKey && e.key.toLowerCase() === "z") { e.preventDefault(); undo(); return; }
      if (n && (e.key === "Delete" || e.key === "Backspace")) { e.preventDefault(); remove(n.id); setSelected(null); }
      else if (n && mod && e.key.toLowerCase() === "c") { clip.current = n; toast.success("已复制节点"); }
      else if (n && mod && e.key.toLowerCase() === "d") { e.preventDefault(); duplicate(n); }
      else if (mod && e.key.toLowerCase() === "v" && clip.current) { e.preventDefault(); duplicate(clip.current, 60, 60); }
    };
    const releaseSpace = (e: KeyboardEvent) => { if (e.code === "Space") { setSpaceHeld(false); pan.current = null; setPanning(false); } };
    const blur = () => { setSpaceHeld(false); pan.current = null; setPanning(false); };
    window.addEventListener("keydown", onKey); window.addEventListener("keyup", releaseSpace); window.addEventListener("blur", blur);
    return () => { window.removeEventListener("keydown", onKey); window.removeEventListener("keyup", releaseSpace); window.removeEventListener("blur", blur); };
  });
  const portY = (n: Node) => n.y + (sizes[n.id] ?? (n.type === "gen" ? CANVAS_GEN_DEFAULT_HEIGHT : 80)) / 2;
  const curve = (x1: number, y1: number, x2: number, y2: number) => { const k = Math.max(40, Math.abs(x2 - x1) * 0.45); return `M${x1},${y1} C${x1 + k},${y1} ${x2 - k},${y2} ${x2},${y2}`; };
  const nearGen = (wx: number, wy: number, from: string, m = 0) =>
    nodes.find((n) => n.type === "gen" && n.id !== from && wx >= n.x - m && wx <= n.x + nodeW(n) + m && wy >= n.y - m && wy <= n.y + (sizes[n.id] ?? CANVAS_GEN_DEFAULT_HEIGHT) + m)?.id ?? null;
  const dragLink = (cx: number, cy: number) => {
    if (!link) return; const w = toWorld(cx, cy); linkPos.current = w;
    let sx: number, sy: number;
    if (link.many) { const b = groupBox(); if (!b) return; sx = b.x2; sy = (b.y1 + b.y2) / 2; }
    else { const a = nodes.find((n) => n.id === link.from); if (!a) return; sx = a.x + nodeW(a); sy = portY(a); }
    const d = curve(sx, sy, w.x, w.y);
    linkPath.current?.setAttribute("d", d); linkBase.current?.setAttribute("d", d);
    linkDot.current?.setAttribute("cx", String(w.x)); linkDot.current?.setAttribute("cy", String(w.y));
    const t = nearGen(w.x, w.y, link.from, 40); setHover(t);
  };
  const setHover = (t: string | null) => {
    if (hoverEl.current?.dataset["genId"] === t) return;
    hoverEl.current?.classList.remove("canvas-link-over"); hoverEl.current = null;
    if (t) { const el = board.current?.querySelector<HTMLElement>(`[data-gen-id="${t}"]`) ?? null; el?.classList.add("canvas-link-over"); hoverEl.current = el; }
  };
  const onSize = (id: string, h: number) => setSizes((c) => c[id] === h ? c : { ...c, [id]: h });
  const nodeW = (n: Node) => n.w ?? (n.type === "gen" ? 360 : 260);
  const startLink = (id: string, e: ReactPointerEvent) => { e.stopPropagation(); e.preventDefault(); linkTarget.current = null; linkPos.current = null; setLink({ from: id }); board.current?.setPointerCapture(e.pointerId); };
  const endLink = () => {
    if (!link || link.pending) return;
    const p = linkPos.current;
    const to = linkTarget.current ?? (p ? nearGen(p.x, p.y, link.from, 80) : null);
    const froms = link.many ?? [link.from];
    if (link.many && (to || p)) arrange(link.many);
    if (to) {
      const target = nodes.find((n) => n.id === to);
      const additions = froms.flatMap((id) => { const source = nodes.find((n) => n.id === id); const edge = source && target ? directedCanvasEdge(source, target) : null; return edge ? [edge] : []; });
      setEdges((c) => [...c, ...additions.filter((edge) => !c.some((x) => x.from === edge.from && x.to === edge.to))]);
    }
    else if (p) {
      const from = froms[0];
      if (from) { const rect = board.current?.getBoundingClientRect(); setMenu({ x: p.x, y: p.y, sx: Math.max(8, Math.min(p.x * view.scale + view.x + 12, (rect?.width ?? 393) - 184)), sy: Math.max(8, Math.min(p.y * view.scale + view.y + 12, (rect?.height ?? 852) - 108)), kind: "create", from, froms }); setLink({ ...link, pending: true }); }
    }
    setHover(null); if (to || !p) setLink(null);
  };
  const groupBox = () => { const g = nodes.filter((n) => group.includes(n.id)); if (g.length < 2) return null; const P = 14;
    return { x1: Math.min(...g.map((n) => n.x)) - P, y1: Math.min(...g.map((n) => n.y)) - P - 24, x2: Math.max(...g.map((n) => n.x + nodeW(n))) + P, y2: Math.max(...g.map((n) => n.y + (n.type === "gen" ? sizes[n.id] ?? CANVAS_GEN_DEFAULT_HEIGHT : sizes[n.id] ?? 80))) + P }; };
  const arrange = (ids: string[]) => setNodes((c) => {
    const g = c.filter((n) => ids.includes(n.id)).sort((a, b) => a.y - b.y || a.x - b.x); if (g.length < 2) return c;
    const cols = Math.ceil(Math.sqrt(g.length)), GAP = 14, ox = Math.min(...g.map((n) => n.x)), oy = Math.min(...g.map((n) => n.y));
    const colW = Math.max(...g.map(nodeW)), hOf = (n: Node) => sizes[n.id] ?? (n.type === "gen" ? CANVAS_GEN_DEFAULT_HEIGHT : 80);
    const colY = Array<number>(cols).fill(oy), pos: Record<string, { x: number; y: number }> = {};
    g.forEach((n) => { const k = colY.indexOf(Math.min(...colY)); pos[n.id] = { x: ox + k * (colW + GAP), y: colY[k]! }; colY[k] = colY[k]! + hOf(n) + GAP + 24; });
    return c.map((n) => pos[n.id] ? { ...n, ...pos[n.id] } : n);
  });
  const finishMarquee = (m: { x1: number; y1: number; x2: number; y2: number }) => {
    const [ax, bx] = [Math.min(m.x1, m.x2), Math.max(m.x1, m.x2)], [ay, by] = [Math.min(m.y1, m.y2), Math.max(m.y1, m.y2)];
    if (bx - ax < 4 && by - ay < 4) { setGroup([]); return; }
    const hit = nodes.filter((n) => { const h = sizes[n.id] ?? (n.type === "gen" ? CANVAS_GEN_DEFAULT_HEIGHT : 80); return n.x < bx && n.x + nodeW(n) > ax && n.y < by && n.y + h > ay && (n.type === "media" || !!outputs[n.id]); }).map((n) => n.id);
    setGroup((g) => { const all = [...g, ...hit.filter((id) => !g.includes(id))]; return all.length >= 2 ? all : g; });
  };
  const outNode = (n: Node): MediaNode | null => { if (n.type !== "gen") return null; const o = outputs[n.id]; return o ? { id: n.id, x: n.x, y: n.y, type: "media", kind: o.kind, url: o.url, name: `${labelFor(n)}.${o.kind === "image" ? "png" : "mp4"}` } : null; };
  const linkedTo = (id: string) => edges.filter((x) => x.to === id).flatMap((x) => { const n = nodes.find((m) => m.id === x.from); if (!n) return []; if (n.type === "media") return [n]; const o = outNode(n); return [o ?? { id: n.id, x: n.x, y: n.y, type: "media" as const, kind: n.kind, url: "", name: `${labelFor(n)}.${n.kind === "image" ? "png" : "mp4"}` }]; });
  const setOutput = (id: string) => (o: { kind: "image" | "video"; url: string; taskId?: string }) => setOutputs((c) => c[id]?.url === o.url && c[id]?.taskId === o.taskId ? c : { ...c, [id]: o });
  const saveDraft = (id: string) => (init: GenInit) => setNodes((current) => current.map((node) => node.id === id && node.type === "gen" && JSON.stringify(node.init) !== JSON.stringify(init) ? { ...node, init } : node));
  const unlink = (to: string) => (from: string) => setEdges((c) => c.filter((x) => !(x.from === from && x.to === to)));

  const toWorld = (cx: number, cy: number) => {
    const r = board.current!.getBoundingClientRect();
    return { x: (cx - r.left - view.x) / view.scale, y: (cy - r.top - view.y) / view.scale, sx: cx - r.left, sy: cy - r.top };
  };
  const isBoard = (t: EventTarget) => t === board.current || (t as HTMLElement).dataset?.["layer"] === "1";
  const materials: ReferenceMention[] = nodes.flatMap((n) => { const m = n.type === "media" ? n : outNode(n); return m ? [{ id: m.id, kind: m.kind, name: m.name, preview: m.url, token: referenceToken(m.name) }] : []; });
  const move = (id: string, dx: number, dy: number) => setNodes((c) => c.map((n) => n.id === id ? { ...n, x: n.x + dx, y: n.y + dy } : n));
  const resize = (id: string, w: number, x: number, y: number) => setNodes((c) => c.map((n) => n.id === id ? { ...n, w, x, y } : n));
  const [renamed, setRenamed] = useState<{ id: string; item: ReferenceMention } | null>(null);
  const renameMedia = (id: string, name: string) => {
    const n = nodesRef.current.find((x) => x.id === id);
    if (!n || n.type !== "media") return;
    setNodes((c) => c.map((x) => x.id === id ? { ...x, name } : x));
    setRenamed({ id, item: { id, kind: n.kind, name, preview: n.url, token: referenceToken(name) } });
  };
  const resolveMedia = (id: string | null) => { const n = nodes.find((x) => x.id === id); return !n ? undefined : n.type === "media" ? n : outNode(n) ?? undefined; };
  const freshMedia = async (id: string) => {
    const media = resolveMedia(id);
    const output = outputs[id];
    if (!media || !output?.taskId) return media;
    const url = media.kind === "video" ? (await getVideoAccess({ data: { id: output.taskId } })).url : (await getImageAccess({ data: { id: output.taskId } })).images[0];
    if (!url) throw new Error("生成结果不可用或已过期清除");
    setOutputs((current) => current[id]?.url === url ? current : { ...current, [id]: { ...output, url } });
    return { ...media, url };
  };
  const cropNode = resolveMedia(cropId);
  const previewNode = resolveMedia(previewId);
  useEffect(() => { const el = document.documentElement; el.classList.toggle("canvas-works-open", !!previewNode); return () => el.classList.remove("canvas-works-open"); }, [previewNode]);
  const addCropped = (file: File) => { const src = nodesRef.current.find((n) => n.id === cropId); if (!src) return; startUploads([{ file, kind: file.type.startsWith("audio") ? "audio" : src.kind }], { x: src.x + nodeW(src) + 40, y: src.y }); };
  const captureFrame = async (id: string) => {
    const src = nodesRef.current.find((x) => x.id === id);
    const media = !src ? null : src.type === "media" ? src : outNode(src);
    if (!src || !media || media.kind !== "video" || !media.url) return;
    const videoEl = document.querySelector<HTMLVideoElement>(`[data-node-id="${id}"] video`);
    const time = videoEl && Number.isFinite(videoEl.currentTime) ? videoEl.currentTime : 0;
    try {
      const fresh = await freshMedia(id);
      const blob = await captureVideoFrameBlob(videoEl, fresh?.url ?? media.url, time);
      const base = media.name.replace(/\.[^.]+$/, "");
      const sec = Math.max(0, Math.round(time * 10) / 10);
      const file = new File([blob], `${base}-${sec}s.png`, { type: "image/png" });
      startUploads([{ file, kind: "image" }], { x: src.x + nodeW(src) + 40, y: src.y });
      toast.success("已截取当前帧，正在上传");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "截取当前帧失败，请稍后重试");
    }
  };
  const copyPrompt = async (text: string) => { try { await navigator.clipboard.writeText(text); toast.success("提示词已复制"); } catch { toast.error("复制失败，请手动选择文字"); } };
  const restoreVideo = async (row: { prompt: string; reuse_snapshot: unknown }) => {
    const parsed = snapshotSchema.safeParse(row.reuse_snapshot);
    if (!parsed.success) { await copyPrompt(row.prompt); return; }
    const snap = parsed.data;
    try {
      const media = await restoreDurableMedia({ ...snap, doc: snap.doc ?? null });
      const r = board.current!.getBoundingClientRect();
      const base = toWorld(r.left + 90, r.top + r.height / 2 - media.length * 90);
      const genId = uid();
      const created = startUploads(media.map((m) => ({ file: m.original, kind: m.kind })), { x: base.x, y: base.y, target: genId });
      const previews = new Map(media.map((m, i) => [m.id, { id: created[i]!.id, preview: "", thumbnail: m.thumbnail }]));
      setNodes((c) => [...c, { id: genId, type: "gen" as const, kind: "video" as const, x: base.x + 330, y: base.y, init: { prompt: snap.prompt, doc: snap.doc ? remapDoc(snap.doc, previews) : null, channel: snap.channel, routeId: snap.routeId, resolution: snap.resolution, duration: snap.duration, ratio: snap.ratio } }]);
      await copyPrompt(row.prompt);
      toast.success("素材、模型和设置已恢复到画布");
    } catch (e) { toast.error((e as Error).message); }
  };
  const restoreImage = async (row: { id: string; prompt: string; model_id: string; ratio: string | null; resolution: string | null }) => {
    try {
      const files = await loadImageTaskRefs(row.id);
      const r = board.current!.getBoundingClientRect();
      const base = toWorld(r.left + 90, r.top + r.height / 2 - files.length * 90);
      const genId = uid();
      const created = startUploads(files.map((file) => ({ file, kind: "image" as const })), { x: base.x, y: base.y, target: genId });
      const center = toWorld(r.left + r.width / 2 - 180, r.top + r.height / 2 - CANVAS_GEN_DEFAULT_HEIGHT / 2);
      setNodes((c) => [...c, { id: genId, type: "gen" as const, kind: "image" as const, x: created.length ? base.x + 330 : center.x, y: created.length ? base.y : center.y, init: { prompt: row.prompt, modelId: row.model_id, ratio: row.ratio ?? "1:1", resolution: row.resolution ?? "1K" } }]);
      await copyPrompt(row.prompt);
      toast.success(created.length ? "参考图、模型和设置已恢复到画布" : "图片模型和设置已恢复到画布");
    } catch (e) { toast.error((e as Error).message); }
  };
  const remove = (id: string) => { setNodes((c) => c.filter((x) => x.id !== id)); setEdges((c) => c.filter((x) => x.from !== id && x.to !== id)); };
  const startUploads = (items: { file: File; kind: MediaKind }[], p: { x: number; y: number; target?: string; validate?: (file: File, kind: MediaKind) => void | Promise<void> }) => {
    const created: Node[] = items.map(({ file, kind }, i) => {
      const id = uid();
      const localPreview = URL.createObjectURL(file);
      localPreviews.current.set(id, localPreview);
      return { id, type: "media", kind, name: file.name, url: "", localPreview, checking: true, progress: 0, x: p.x, y: p.y + i * 210 };
    });
    setNodes((c) => [...c, ...created]);
    if (p.target) setEdges((c) => [...c, ...created.map((n) => ({ from: n.id, to: p.target as string }))]);
    let cursor = 0;
    const worker = async () => {
      while (cursor < created.length) {
        const index = cursor++;
        const pending = created[index];
        const item = items[index];
        if (!pending || !item || pending.type !== "media") continue;
        const patch = (update: Partial<Extract<Node, { type: "media" }>>) => setNodes((current) => current.map((n) => n.id === pending.id && n.type === "media" ? { ...n, ...update } : n));
        try {
          await validateCanvasFile(item.file, item.kind);
          await p.validate?.(item.file, item.kind);
          patch({ checking: false, progress: 0 });
          const { url } = await uploadMediaWithRetry(() => uploadCanvas({
            data: canvasReferenceForm(item.kind, item.file),
            fetch: uploadProgressFetch((progress) => patch({ progress })),
          }));
          patch({ url, checking: false, progress: undefined, uploadError: undefined });
          setRenamed({ id: pending.id, item: { id: pending.id, kind: item.kind, name: item.file.name, preview: url, token: referenceToken(item.file.name) } });
        } catch (error) {
          const message = formatCanvasError(error);
          patch({ checking: false, progress: undefined, uploadError: message });
          toast.error(message);
        }
      }
    };
    void Promise.all(Array.from({ length: Math.min(3, created.length) }, () => worker()));
    return created;
  };

  const onFiles = (list: FileList | null) => {
    const p = pendingKind.current; if (!list || !p) return;
    const files = [...list].flatMap((file) => {
      const kind = canvasFileKind(file);
      if (!kind || (p.kind && kind !== p.kind)) return [];
      return [{ file, kind }];
    });
    if (files.length < list.length) toast.error("有文件类型不符，已跳过");
    startUploads(files, p);
    pendingKind.current = null;
  };
  const pickReferences = (id: string, kind: "image" | "video", validate?: (file: File, mediaKind: MediaKind) => void | Promise<void>) => {
    const node = nodesRef.current.find((n) => n.id === id);
    const input = fileInput.current;
    if (!node || !input) return;
    const pending = { x: node.x - 310, y: node.y, target: id, ...(kind === "image" ? { kind: "image" as const } : {}) };
    pendingKind.current = validate ? { ...pending, validate } : pending;
    input.accept = kind === "image" ? ACCEPT.image : Object.values(ACCEPT).join(",");
    input.click();
  };
  const pick = (kind: MediaKind) => { if (!menu) return; pendingKind.current = { kind, x: menu.x, y: menu.y }; setMenu(null); if (fileInput.current) { fileInput.current.accept = ACCEPT[kind]; fileInput.current.click(); } };

  const wheelRef = useRef<(e: WheelEvent) => void>(() => {});
  wheelRef.current = (e: WheelEvent) => {
    const t = e.target as HTMLElement;
    if (!e.ctrlKey && t.closest("[data-composer],[role=listbox],[data-node] video")) return;
    e.preventDefault();
    const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
    const dx = e.deltaX * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
    if (e.ctrlKey || e.metaKey) { const r = board.current!.getBoundingClientRect(); zoom(Math.exp(-dy * 0.0015), e.clientX - r.left, e.clientY - r.top); }
    else if (e.shiftKey) setView((v) => ({ ...v, x: v.x - (dx || dy) }));
    else setView((v) => ({ ...v, x: v.x - dx, y: v.y - dy }));
  };
  useEffect(() => {
    const el = board.current; if (!el) return;
    const h = (e: WheelEvent) => wheelRef.current(e);
    el.addEventListener("wheel", h, { passive: false });
    return () => el.removeEventListener("wheel", h);
  }, []);
  const zoom = (factor: number, cx?: number, cy?: number) => setView((v) => {
    const scale = Math.min(2.5, Math.max(0.2, v.scale * factor));
    const r = board.current!.getBoundingClientRect();
    const px = cx ?? r.width / 2, py = cy ?? r.height / 2;
    return { scale, x: px - ((px - v.x) * scale) / v.scale, y: py - ((py - v.y) * scale) / v.scale };
  });

  return (
    <main className="canvas-stage fixed inset-0 z-40 flex flex-col">
      <WaitGameDialog open={gameOpen} onOpenChange={setGameOpen} />
      <WorksDialog open={works} onOpenChange={setWorks} onRestoreVideo={restoreVideo} onRestoreImage={restoreImage} />
      <div className="absolute inset-x-3 top-3 z-30 flex items-center justify-between gap-2">
      <div className="flex min-w-0 items-center gap-2">
        <button type="button" onClick={() => { void leaveProject(); }} className="canvas-tool canvas-back flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-sm font-medium"><ArrowLeft className="h-4 w-4" />项目</button>
        {editingName ? <input autoFocus aria-label="项目名称" defaultValue={projectName} className="canvas-chip h-9 w-48 min-w-0 rounded-md px-2 text-sm outline-none" onBlur={(e) => commitProjectName(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") setEditingName(false); }} /> : <Button variant="ghost" type="button" title="点击修改项目名称" aria-label="修改项目名称" className="canvas-ghost h-9 min-w-0 max-w-[min(55vw,320px)] truncate rounded-md px-2 text-sm font-medium" onClick={() => setEditingName(true)}>{projectName}</Button>}
      </div>
      <div aria-label="画布账户积分" className="shrink-0"><CanvasCredits /></div>
      </div>
      <nav aria-label="画布工具栏" className="canvas-topbar absolute inset-x-3 bottom-3 z-30 flex flex-wrap items-center justify-center gap-1.5 rounded-2xl border p-1.5 shadow-lg backdrop-blur-md sm:inset-x-auto sm:left-1/2 sm:w-max sm:max-w-[calc(100vw-1.5rem)] sm:-translate-x-1/2 [&>*]:shrink-0">
        <Button variant="ghost" type="button" className="canvas-tool canvas-tool-primary h-8 gap-1.5 rounded-xl px-3 text-xs font-medium" onClick={(e) => { const el = board.current; if (!el) return; const r = el.getBoundingClientRect(); const btn = e.currentTarget.getBoundingClientRect(); const w = toWorld(r.left + r.width / 2, r.top + r.height / 2); setMenu({ ...w, sx: btn.left - r.left, sy: Math.max(8, btn.top - r.top - 136), kind: "upload" }); }}><Upload className="h-3.5 w-3.5" />上传</Button>
        <span className="mx-1 h-5 w-px bg-border" />
        <Button variant="ghost" type="button" className="canvas-tool h-8 gap-1.5 rounded-md px-2.5 text-xs font-normal" onClick={tidy}><LayoutGrid className="h-3.5 w-3.5" />一键整理</Button>
        <Button variant="ghost" type="button" className="canvas-tool h-8 gap-1.5 rounded-md px-2.5 text-xs font-normal" disabled={!canUndo} title="撤回 (Ctrl+Z)" onClick={undo}><Undo2 className="h-3.5 w-3.5" />撤回</Button>
        <Button variant="ghost" type="button" className="canvas-tool h-8 gap-1.5 rounded-md px-2.5 text-xs font-normal" onClick={() => setWorks(true)}><History className="h-3.5 w-3.5" />生成历史</Button>
        <CanvasGuide />
        <span className="mx-1 h-5 w-px bg-border" />
        <Button variant="ghost" type="button" className="canvas-tool h-8 gap-1.5 rounded-md px-2.5 text-xs font-normal" onClick={() => setLight((v) => !v)}>{light ? <Moon className="h-3.5 w-3.5" /> : <Sun className="h-3.5 w-3.5" />}{light ? "黑色" : "白色"}</Button>
      </nav>
      {tidyPrev && <div className="canvas-topbar absolute left-1/2 top-3 z-40 flex -translate-x-1/2 items-center gap-3 rounded-xl border px-4 py-2.5 text-sm shadow-xl backdrop-blur-md" style={{ borderColor: "color-mix(in oklab, currentColor 12%, transparent)", background: "color-mix(in oklab, var(--canvas-bg, oklch(0.12 0 0)) 88%, transparent)" }}>
        <span>是否保存当前整理？</span>
        <Button size="sm" variant="ghost" className="canvas-tool h-7 px-3" onClick={() => { skipHist.current = true; setNodes(tidyPrev); setTidyPrev(null); }}>否</Button>
        <Button size="sm" className="h-7 px-3" onClick={() => setTidyPrev(null)}>是</Button>
      </div>}
      <div ref={board} data-layer="1" className={`canvas-board relative h-full w-full touch-none overflow-hidden select-none ${link ? "canvas-linking" : ""} ${spaceHeld ? (panning ? "[&_*]:!cursor-grabbing !cursor-grabbing" : "[&_*]:!cursor-grab !cursor-grab") : ""}`}
        style={{ backgroundPosition: `${view.x}px ${view.y}px`, backgroundSize: `${24 * view.scale}px ${24 * view.scale}px` }}
        onPointerDownCapture={(e) => {
          if (spaceHeld && e.pointerType !== "touch" && e.button === 0) { e.preventDefault(); e.stopPropagation(); e.currentTarget.setPointerCapture(e.pointerId); pan.current = { px: e.clientX, py: e.clientY, vx: view.x, vy: view.y }; setPanning(true); return; }
          if (e.pointerType !== "touch" || (e.target as HTMLElement).closest(".canvas-menu,.canvas-zoombar,[data-composer]")) return;
          const rect = e.currentTarget.getBoundingClientRect(); touches.current.set(e.pointerId, { x: e.clientX - rect.left, y: e.clientY - rect.top });
          const points = [...touches.current.values()]; const a = points[0], b = points[1];
          if (a && b) { pinch.current = { view, points: [a, b] }; pan.current = null; groupDrag.current = null; setMarquee(null); setLink(null); setMenu(null); e.currentTarget.setPointerCapture(e.pointerId); e.preventDefault(); e.stopPropagation(); }
        }}
        onPointerMoveCapture={(e) => {
          if (spaceHeld && pan.current) { const p = pan.current; setView((v) => ({ ...v, x: p.vx + e.clientX - p.px, y: p.vy + e.clientY - p.py })); e.stopPropagation(); return; }
          if (e.pointerType !== "touch" || !touches.current.has(e.pointerId)) return;
          const rect = e.currentTarget.getBoundingClientRect(); touches.current.set(e.pointerId, { x: e.clientX - rect.left, y: e.clientY - rect.top });
          const points = [...touches.current.values()]; const a = points[0], b = points[1], start = pinch.current;
          if (a && b && start) { setView(pinchView(start.view, start.points, [a, b])); e.preventDefault(); e.stopPropagation(); }
        }}
        onPointerUpCapture={(e) => { setPanning(false); touches.current.delete(e.pointerId); if (pinch.current) { pinch.current = null; pan.current = null; groupDrag.current = null; touches.current.clear(); } }}
        onPointerCancel={() => { setPanning(false); touches.current.clear(); pinch.current = null; pan.current = null; groupDrag.current = null; setMarquee(null); setLink(null); setMenu(null); }}
        onPointerDown={(e) => { if (!isBoard(e.target) || (e.button !== 0 && e.button !== 1)) return; setMenu(null); setLink(null); setNodeMenu(null); setSelected(null); (e.target as HTMLElement).setPointerCapture(e.pointerId);
          if (e.pointerType === "touch" || e.button === 1 || e.shiftKey) { e.preventDefault(); pan.current = { px: e.clientX, py: e.clientY, vx: view.x, vy: view.y }; return; }
          const w = toWorld(e.clientX, e.clientY); setMarquee({ x1: w.x, y1: w.y, x2: w.x, y2: w.y }); }}
        onPointerMove={(e) => { if (link) { if (!link.pending) dragLink(e.clientX, e.clientY); return; }
          const gd = groupDrag.current; if (gd) { if (e.buttons === 0) { groupDrag.current = null; return; } const dx = (e.clientX - gd.x) / view.scale, dy = (e.clientY - gd.y) / view.scale; gd.x = e.clientX; gd.y = e.clientY; setNodes((c) => c.map((n) => group.includes(n.id) ? { ...n, x: n.x + dx, y: n.y + dy } : n)); return; }
          if (marquee) { if (e.buttons === 0) { finishMarquee(marquee); setMarquee(null); return; } const w = toWorld(e.clientX, e.clientY); setMarquee((m) => m && { ...m, x2: w.x, y2: w.y }); return; }
          const p = pan.current; if (p) setView((v) => ({ ...v, x: p.vx + e.clientX - p.px, y: p.vy + e.clientY - p.py })); }}
        onPointerUp={() => { pan.current = null; groupDrag.current = null; if (marquee) { finishMarquee(marquee); setMarquee(null); } endLink(); }}
        onDoubleClick={(e) => { if (!isBoard(e.target)) return; const w = toWorld(e.clientX, e.clientY); setMenu({ ...w, kind: "create" }); }}
        onContextMenu={(e) => { if ((e.target as HTMLElement).closest("[data-node], input, textarea, [contenteditable='true'], .ProseMirror")) return; e.preventDefault(); const w = toWorld(e.clientX, e.clientY); setMenu({ ...w, kind: "upload" }); }}
      >
        <div data-layer="1" className="absolute left-0 top-0 origin-top-left" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`, ["--cs" as string]: view.scale }}>
          {nodes.map((n, index) => { const layer = (selected === n.id ? nodes.length : index) * 2 + 1; return <Fragment key={n.id}>
          <svg data-edge-source={n.id} className="pointer-events-none absolute left-0 top-0 overflow-visible" style={{ zIndex: layer + 1 }} width="1" height="1">
            {edges.filter((ed) => ed.from === n.id).map((ed) => { const a = n, b = nodes.find((n) => n.id === ed.to); if (!b) return null; const x1 = a.x + nodeW(a), y1 = portY(a), x2 = b.x, y2 = portY(b), d = curve(x1, y1, x2, y2), key = ed.from + ed.to, on = hoverEdge === key;
              return <g key={key} className="pointer-events-auto" style={{ cursor: "pointer" }} onMouseEnter={(e) => { if (trackEdgePointer(e, true)) setHoverEdge(key); }} onMouseMove={(e) => { if (hoverEdge !== key) { if (trackEdgePointer(e, true)) setHoverEdge(key); } else trackEdgePointer(e); }} onMouseLeave={() => setHoverEdge(null)} onClick={(e) => { if (!(e.target as Element).closest("[data-cut-edge]")) return; e.stopPropagation(); setEdges((c) => c.filter((x) => x !== ed)); setHoverEdge(null); }}>
                <path data-edge-hit="1" d={d} stroke="transparent" strokeWidth={18} fill="none" /><path d={d} stroke="var(--canvas-link)" strokeWidth={2} fill="none" />
                {on && <>
                  <defs><radialGradient id={`edge-light-${key}`}><stop offset="0%" stopColor="var(--canvas-accent-bright)" /><stop offset="35%" stopColor="var(--canvas-accent-bright)" stopOpacity={0.65} /><stop offset="100%" stopColor="var(--canvas-accent-bright)" stopOpacity={0} /></radialGradient></defs>
                  <path d={d} className="canvas-edge-light-static" />
                  <g className="canvas-edge-light-stream">
                    <ellipse rx={36} ry={5} fill={`url(#edge-light-${key})`} opacity={0.4} />
                    <ellipse rx={28} ry={1.8} fill={`url(#edge-light-${key})`} />
                    <animateMotion path={d} dur="1.5s" repeatCount="indefinite" rotate="auto" />
                  </g>
                  <g transform={`translate(${hoverEdgePoint.x - 14},${hoverEdgePoint.y - 14})`}>
                    <g data-cut-edge="1" className="canvas-edge-cut-reveal"><circle cx={14} cy={14} r={14} fill="var(--canvas-edge-cut-bg)" /><Scissors x={6} y={6} width={16} height={16} color="var(--canvas-edge-cut-fg)" /></g>
                  </g>
                </>}
              </g>; })}
          </svg>
            <NodeFrame layer={layer} node={n} width={nodeW(n)} label={labelFor(n)} selected={selected === n.id} grouped={group.includes(n.id)} hasVideoOutput={n.type === "gen" && !!outputs[n.id]?.url} onSelect={(id) => { setSelected(id); setMenu(null); setNodeMenu(null); }} onContext={(id, e) => { e.preventDefault(); e.stopPropagation(); setSelected(id); setMenu(null); const r = board.current!.getBoundingClientRect(); setNodeMenu({ id, sx: e.clientX - r.left, sy: e.clientY - r.top }); }} scale={view.scale} onMove={move} onResize={resize} onRemove={remove} onLinkStart={startLink} onAddUpstream={(id, e) => { const node = nodes.find((n) => n.id === id); const rect = board.current?.getBoundingClientRect(); if (!node || !rect) return; setLink(null); setMenu({ ...upstreamPosition(node), sx: Math.max(8, Math.min(e.clientX - rect.left, rect.width - 184)), sy: Math.max(8, Math.min(e.clientY - rect.top, rect.height - 108)), kind: "create", upstreamFor: id }); }} canLink={n.type === "gen"} onSize={onSize} onRename={renameMedia} onCrop={(id) => { void freshMedia(id).then(() => setCropId(id)).catch((error) => toast.error(formatCanvasError(error))); }} onCaptureFrame={(id) => { void captureFrame(id); }} onDownload={() => { void download(n); }} onPreview={(id) => { void freshMedia(id).then(() => setPreviewId(id)).catch((error) => toast.error(formatCanvasError(error))); }}>
              {n.type === "media" ? <MediaBody node={n} /> : n.kind === "image"
                ? <ImageGen onDraft={saveDraft(n.id)} onUpload={(validate) => pickReferences(n.id, "image", validate)} rename={renamed} init={n.init} materials={materials} nodes={nodes} linked={linkedTo(n.id)} onUnlink={unlink(n.id)} confirm={confirmAndPlay} onOutput={setOutput(n.id)} saved={outputs[n.id]} />
                : <VideoGen onDraft={saveDraft(n.id)} onUpload={(validate) => pickReferences(n.id, "video", validate)} rename={renamed} init={n.init} materials={materials} nodes={nodes} linked={linkedTo(n.id)} onUnlink={unlink(n.id)} confirm={confirmAndPlay} onOutput={setOutput(n.id)} saved={outputs[n.id]} />}
            </NodeFrame>
          </Fragment>; })}
          {marquee && <div className="pointer-events-none absolute z-30 border border-dashed" style={{ left: Math.min(marquee.x1, marquee.x2), top: Math.min(marquee.y1, marquee.y2), width: Math.abs(marquee.x2 - marquee.x1), height: Math.abs(marquee.y2 - marquee.y1), borderColor: "var(--canvas-link)", borderWidth: 1 / view.scale, background: "color-mix(in oklab, var(--canvas-link) 6%, transparent)" }} />}
          {(() => { const b = groupBox(); if (!b || marquee) return null; return <div data-node="1" className="group absolute cursor-grab rounded-[4px] border border-dashed active:cursor-grabbing" title="拖动可整体移动；右侧加号可一起连线" style={{ zIndex: Math.max(...nodes.map((n, i) => group.includes(n.id) ? (selected === n.id ? nodes.length : i) * 2 + 2 : 0)), left: b.x1, top: b.y1, width: b.x2 - b.x1, height: b.y2 - b.y1, borderColor: "var(--canvas-link)", borderWidth: 1 / view.scale, background: "color-mix(in oklab, var(--canvas-link) 4%, transparent)" }}
            onPointerDown={(e) => { if (e.button !== 0 || e.target !== e.currentTarget) return; e.stopPropagation(); groupDrag.current = { x: e.clientX, y: e.clientY }; board.current?.setPointerCapture(e.pointerId); }}>
            <span className="absolute left-2 top-1 text-[11px] text-muted-foreground">已框选 {group.length} 个</span>
            <span data-port="1" title="拖到生成节点，全部一起连线" className="absolute -right-6 top-1/2 z-10 flex h-12 w-12 -translate-y-1/2 cursor-crosshair items-center justify-center" onPointerDown={(e) => { startLink(group[0]!, e); setLink({ from: group[0]!, many: group }); }}><span className="canvas-port flex h-6 w-6 items-center justify-center rounded-full"><Plus className="h-3.5 w-3.5" /></span></span>
          </div>; })()}
          {link && <svg data-pending-link={link.pending ? "true" : "false"} className="pointer-events-none absolute left-0 top-0 overflow-visible" style={{ zIndex: nodes.length * 2 + 4 }} width="1" height="1"><path ref={linkBase} stroke="var(--canvas-link)" strokeOpacity={0.35} strokeWidth={2} strokeLinecap="round" fill="none" /><path ref={linkPath} className="canvas-link-flow" stroke="var(--canvas-accent-bright)" strokeWidth={3} strokeDasharray="10 14" strokeLinecap="round" fill="none" /><circle ref={linkDot} r={5} fill="var(--canvas-accent-bright)" /></svg>}
        </div>

        {!nodes.length && <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-6">
          <p className="flex items-center gap-2 text-sm text-muted-foreground"><MousePointer2 className="h-4 w-4 canvas-empty-cursor" />双击画布创建视频或图片生成节点</p>
          <div className="pointer-events-auto flex flex-wrap justify-center gap-3">
            {(["image", "video"] as const).map((k) => <button type="button" key={k} className="canvas-empty-card group/ec flex h-16 w-60 items-center gap-4 rounded-xl border p-2.5 text-left text-[15px] font-medium" onClick={() => { const r = board.current!.getBoundingClientRect(); const w = toWorld(r.left + r.width / 2 - 180, r.top + 60); setNodes((c) => [...c, { id: uid(), type: "gen", kind: k, x: w.x, y: w.y }]); }}>
              <span className="canvas-empty-icon flex h-11 w-11 items-center justify-center rounded-lg">{k === "image" ? <ImageIcon className="h-5 w-5" /> : <Clapperboard className="h-5 w-5" />}</span>{k === "image" ? "图片生成" : "视频生成"}</button>)}
          </div>
        </div>}

        {nodeMenu && (() => { const n = nodes.find((x) => x.id === nodeMenu.id); if (!n) return null; const close = () => setNodeMenu(null);
          return <div className="canvas-menu absolute z-30 w-52 rounded-xl border p-1 text-sm shadow-xl" style={{ left: nodeMenu.sx, top: nodeMenu.sy }} onPointerDown={(e) => e.stopPropagation()} onContextMenu={(e) => e.preventDefault()}>
            <MenuRow icon={<Download className="h-4 w-4" />} disabled={n.type !== "media"} onClick={() => { download(n); close(); }}>下载</MenuRow>
            <div className="my-1 h-px bg-border" />
            <MenuRow icon={<CopyPlus className="h-4 w-4" />} hint="Ctrl+D" onClick={() => { duplicate(n); close(); }}>创建副本</MenuRow>
            <MenuRow icon={<ClipboardPaste className="h-4 w-4" />} hint="Ctrl+V" disabled={!clip.current} onClick={() => { if (clip.current) duplicate(clip.current, 60, 60); close(); }}>粘贴</MenuRow>
            <MenuRow icon={<Trash2 className="h-4 w-4" />} hint="Del" onClick={() => { remove(n.id); close(); }}>删除</MenuRow>
            <div className="my-1 h-px bg-border" />
            <MenuRow icon={<ClipboardPaste className="h-4 w-4" />} onClick={() => { void copyToClipboard(n); close(); }}>复制到剪贴板</MenuRow>
          </div>; })()}
        {menu && <div key={menu.kind} className="canvas-menu canvas-menu-stagger absolute z-20 w-44 rounded-xl border bg-popover p-1 text-popover-foreground shadow-lg" style={{ left: menu.sx, top: menu.sy }} onPointerDown={(e) => e.stopPropagation()}>
          {menu.kind === "upload" ? <>
            <MenuItem icon={<ImageIcon className="h-4 w-4" />} onClick={() => pick("image")}>上传图片</MenuItem>
            <MenuItem icon={<Video className="h-4 w-4" />} onClick={() => pick("video")}>上传视频</MenuItem>
            <MenuItem icon={<Music className="h-4 w-4" />} onClick={() => pick("audio")}>上传音频</MenuItem>
          </> : <>
            {(["image", "video"] as const).map((k) => <MenuItem key={k} icon={k === "image" ? <ImageIcon className="h-4 w-4" /> : <Clapperboard className="h-4 w-4" />} onClick={() => { const id = uid(), from = menu.from; setNodes((c) => [...c, { id, type: "gen", kind: k, x: menu.x + (from ? 20 : 0), y: menu.y - (from ? CANVAS_GEN_DEFAULT_HEIGHT / 2 : 0) }]); const upstreamFor = menu.upstreamFor; if (upstreamFor) setEdges((c) => [...c, { from: id, to: upstreamFor }]); else if (from) { const fs = menu.froms ?? [from]; setEdges((c) => [...c, ...fs.map((f) => ({ from: f, to: id }))]); } setMenu(null); setLink(null); }}>{k === "image" ? "图片生成" : "视频生成"}</MenuItem>)}
            {!menu.from && !menu.upstreamFor && <MenuItem icon={<Upload className="h-4 w-4" />} onClick={() => setMenu({ ...menu, kind: "upload" })}>上传素材…</MenuItem>}
          </>}
        </div>}

        <div className="canvas-zoombar absolute bottom-28 left-3 flex items-center gap-0.5 rounded-[10px] p-0.5 sm:bottom-20 xl:bottom-3">
          <button type="button" className="canvas-tool flex h-6 w-6 items-center justify-center rounded-[6px]" aria-label="缩小" onClick={() => zoom(0.9)}><Minus className="h-3.5 w-3.5" /></button>
          <button type="button" className="w-9 text-center text-[11px] font-medium" onClick={() => setView({ x: 0, y: 0, scale: 1 })}>{Math.round(view.scale * 100)}%</button>
          <button type="button" className="canvas-tool flex h-6 w-6 items-center justify-center rounded-[6px]" aria-label="放大" onClick={() => zoom(1.1)}><Plus className="h-3.5 w-3.5" /></button>
        </div>
        {cropNode && <MediaCropDialog open kind={cropNode.kind} name={cropNode.name} url={cropNode.url} getFile={async () => {
          if (cropNode.file) return cropNode.file;
          const media = cropNode;
          const response = await fetch(cropNode.localPreview ?? media.url);
          if (!response.ok) throw new Error("素材读取失败，请重新打开后重试");
          const blob = await response.blob();
          return new File([blob], media.name, { type: blob.type || (media.kind === "image" ? "image/png" : media.kind === "video" ? "video/mp4" : "audio/mpeg") });
        }} onClose={() => setCropId(null)} onDone={addCropped} />}
        <Dialog open={!!previewNode} onOpenChange={(v) => { if (!v) setPreviewId(null); }}>
          <DialogContent className="flex max-h-[85dvh] w-[min(92vw,760px)] max-w-[760px] items-center justify-center overflow-hidden !border-0 !bg-transparent !p-0 !shadow-none sm:max-w-[760px]">
            <DialogTitle className="sr-only">{previewNode?.name ?? "素材预览"}</DialogTitle>
            {previewNode?.kind === "image" && <img src={previewNode.url} alt={previewNode.name} className="mx-auto block h-auto max-h-[80dvh] w-auto max-w-full rounded-xl object-contain" />}
            {previewNode?.kind === "video" && <video src={previewNode.url} controls autoPlay className="mx-auto block h-auto max-h-[80dvh] w-auto max-w-full rounded-xl object-contain" />}
            {previewNode?.kind === "audio" && <div className="canvas-composer w-full max-w-md rounded-2xl border p-5 shadow-2xl"><p className="mb-3 truncate text-sm font-medium">{previewNode.name}</p><audio src={previewNode.url} controls autoPlay className="w-full" /></div>}
          </DialogContent>
        </Dialog>
        <input ref={fileInput} type="file" multiple className="hidden" aria-label="上传素材文件" onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }} />
      </div>
    </main>
  );
}

function MenuRow({ icon, hint, disabled, children, onClick }: { icon: React.ReactNode; hint?: string; disabled?: boolean; children: React.ReactNode; onClick: () => void }) {
  return <button type="button" disabled={disabled} onClick={onClick} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left font-medium hover:bg-accent disabled:pointer-events-none disabled:opacity-40">{icon}<span className="flex-1">{children}</span>{hint && <span className="text-xs text-muted-foreground">{hint}</span>}</button>;
}

function MenuItem({ icon, children, onClick }: { icon: React.ReactNode; children: React.ReactNode; onClick: () => void }) {
  return <button type="button" onClick={onClick} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-accent hover:text-accent-foreground">{icon}{children}</button>;
}

function NodeFrame({ layer, grouped, hasVideoOutput, node, width, label, selected, onSelect, onContext, scale, onMove, onResize, onRemove, onLinkStart, onAddUpstream, onSize, onRename, onCrop, onCaptureFrame, onDownload, onPreview, canLink, children }: { onAddUpstream: (id: string, e: React.MouseEvent) => void; onCrop?: (id: string) => void; onCaptureFrame?: (id: string) => void; onDownload?: () => void; onPreview?: (id: string) => void; layer: number; grouped?: boolean; hasVideoOutput?: boolean; canLink?: boolean; node: Node; width: number; label: string; selected: boolean; onSelect: (id: string) => void; onContext: (id: string, e: React.MouseEvent) => void; onSize: (id: string, h: number) => void; scale: number; onMove: (id: string, dx: number, dy: number) => void; onResize: (id: string, w: number, x: number, y: number) => void; onRemove: (id: string) => void; onLinkStart: (id: string, e: ReactPointerEvent) => void; onRename?: (id: string, name: string) => void; children: React.ReactNode }) {
  const drag = useRef<{ x: number; y: number; d: number; pid: number } | null>(null);
  const moved = useRef(false);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const resizing = useRef<{ corner: "nw" | "ne" | "sw" | "se"; cx: number; cy: number; x: number; y: number; w: number; ratio: number } | null>(null);
  const minW = node.type === "gen" ? 240 : 140;
  const maxW = 1200;
  const startResize = (corner: "nw" | "ne" | "sw" | "se") => (e: ReactPointerEvent<HTMLSpanElement>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    onSelect(node.id);
    const h = boxRef.current?.offsetHeight ?? (node.type === "gen" ? CANVAS_GEN_DEFAULT_HEIGHT : 160);
    resizing.current = { corner, cx: e.clientX, cy: e.clientY, x: node.x, y: node.y, w: width, ratio: width > 0 ? h / width : 0.75 };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const moveResize = (e: ReactPointerEvent<HTMLSpanElement>) => {
    const r = resizing.current;
    if (!r) return;
    if (e.buttons === 0) { resizing.current = null; return; }
    e.stopPropagation();
    const dx = (e.clientX - r.cx) / scale;
    const dy = (e.clientY - r.cy) / scale;
    const sx = r.corner === "ne" || r.corner === "se" ? 1 : -1;
    const sy = r.corner === "sw" || r.corner === "se" ? 1 : -1;
    const delta = Math.abs(dx) >= Math.abs(dy) ? dx * sx : (dy * sy) / Math.max(0.25, r.ratio);
    const nextW = Math.round(Math.min(maxW, Math.max(minW, r.w + delta)));
    const dw = nextW - r.w;
    const nextX = sx === -1 ? r.x - dw : r.x;
    const nextY = sy === -1 ? r.y - dw * r.ratio : r.y;
    onResize(node.id, nextW, nextX, nextY);
  };
  const endResize = () => { resizing.current = null; };
  const corners = (
    <>
      {(["nw", "ne", "sw", "se"] as const).map((corner) => (
        <span key={corner} data-nodrag="1" role="presentation" aria-label="拖动调节大小"
          className={`canvas-resize-handle absolute z-20 ${corner === "nw" ? "-left-1.5 -top-1.5 cursor-nwse-resize" : corner === "ne" ? "-right-1.5 -top-1.5 cursor-nesw-resize" : corner === "sw" ? "-bottom-1.5 -left-1.5 cursor-nesw-resize" : "-bottom-1.5 -right-1.5 cursor-nwse-resize"}`}
          onPointerDown={startResize(corner)} onPointerMove={moveResize} onPointerUp={endResize} onPointerCancel={endResize} onLostPointerCapture={endResize} />
      ))}
    </>
  );
  const [editing, setEditing] = useState(false);
  const [mediaInfo, setMediaInfo] = useState({ width: 0, height: 0, seconds: 0 });
  const readMediaInfo = (target: EventTarget | null) => {
    if (!(target instanceof Element) || target.closest("[data-composer]")) return;
    if (target instanceof HTMLImageElement) setMediaInfo({ width: target.naturalWidth, height: target.naturalHeight, seconds: 0 });
    else if (target instanceof HTMLVideoElement) setMediaInfo({ width: target.videoWidth, height: target.videoHeight, seconds: Number.isFinite(target.duration) ? target.duration : 0 });
    else if (target instanceof HTMLAudioElement) setMediaInfo({ width: 0, height: 0, seconds: Number.isFinite(target.duration) ? target.duration : 0 });
  };
  const mediaMeta = node.kind === "audio" ? (mediaInfo.seconds > 0 ? formatMediaDuration(mediaInfo.seconds) : null) : mediaDimensionsText(mediaInfo.width, mediaInfo.height);
  const handlers = {
    onLoadCapture: (e: React.SyntheticEvent) => readMediaInfo(e.target),
    onLoadedMetadataCapture: (e: React.SyntheticEvent) => readMediaInfo(e.target),
    onPointerDown: (e: ReactPointerEvent) => {
      e.stopPropagation();
      if (e.button !== 0) return;
      onSelect(node.id);
      const target = e.target as HTMLElement;
      if (target.closest("[data-composer],[data-nodrag],[data-port],[role=dialog],[role=listbox],[role=option]")) return;
      const mediaEl = target.closest("video,audio");
      if (mediaEl) {
        const rect = mediaEl.getBoundingClientRect();
        if (mediaEl.tagName === "AUDIO" || rect.bottom - e.clientY <= 44) return;
      }
      moved.current = false;
      drag.current = { x: e.clientX, y: e.clientY, d: 0, pid: e.pointerId };
    },
    onPointerMove: (e: ReactPointerEvent) => { const d = drag.current; if (!d) return; if (e.buttons === 0) { drag.current = null; return; } const dx = e.clientX - d.x, dy = e.clientY - d.y; d.d += Math.abs(dx) + Math.abs(dy); if (d.d > 4 && !moved.current) { moved.current = true; (e.currentTarget as HTMLElement).setPointerCapture(d.pid); } onMove(node.id, dx / scale, dy / scale); d.x = e.clientX; d.y = e.clientY; },
    onPointerUp: () => { drag.current = null; },
    onPointerCancel: () => { drag.current = null; },
    onLostPointerCapture: () => { drag.current = null; },
    onDragStart: (e: { preventDefault: () => void }) => e.preventDefault(),
    onClickCapture: (e: React.MouseEvent) => { if (moved.current) { e.stopPropagation(); e.preventDefault(); moved.current = false; } },
    onContextMenu: (e: React.MouseEvent) => { if ((e.target as HTMLElement).closest("input, textarea, [contenteditable='true'], .ProseMirror")) { e.stopPropagation(); return; } onContext(node.id, e); },
    onDoubleClick: (e: React.MouseEvent) => e.stopPropagation(),
  };
  const close = <button type="button" data-nodrag="1" aria-label="删除节点" className="rounded-full p-0.5 text-muted-foreground hover:text-foreground" onClick={() => onRemove(node.id)}><X className="h-3.5 w-3.5" /></button>;
  const measure = (el: HTMLDivElement | null) => { boxRef.current = el; if (!el) return; const ro = new ResizeObserver(() => onSize(node.id, el.offsetHeight)); ro.observe(el); };
  const head = (icon: React.ReactNode) => <div className={`absolute -top-7 left-0 right-0 flex items-center justify-between gap-2 text-xs text-muted-foreground transition-opacity ${node.type === "gen" || selected ? "opacity-100" : "opacity-0 group-hover:opacity-100"}`}
    onDoubleClick={(e) => { if (node.type !== "media" || !onRename) return; e.stopPropagation(); setEditing(true); }}>
    {editing ? <input data-nodrag="1" autoFocus defaultValue={label} aria-label="重命名素材" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); if (e.key === "Escape") setEditing(false); }} onBlur={(e) => { setEditing(false); const v = e.target.value.trim(); if (v && v !== label) onRename?.(node.id, v); }} className="min-w-0 flex-1 rounded border border-input bg-background px-1 py-0.5 text-xs text-foreground outline-none focus:ring-1 focus:ring-ring" />
      : <span className="flex min-w-0 flex-1 items-center gap-1 truncate" title={node.type === "media" ? "双击可重命名" : undefined}>{icon}{label}</span>}
    <span className="flex shrink-0 items-center gap-2">{mediaMeta && <span className="whitespace-nowrap text-[11px] tabular-nums text-muted-foreground" aria-label={node.kind === "audio" ? `音频时长 ${mediaMeta}` : `分辨率 ${mediaMeta}`}>{mediaMeta}</span>}<span className="opacity-0 group-hover:opacity-100">{close}</span></span></div>;
  const port = <span data-port="1" title="拖到生成节点作为参考素材" className="absolute -right-6 top-1/2 z-10 flex h-12 w-12 -translate-y-1/2 cursor-crosshair items-center justify-center opacity-0 transition-opacity group-hover:opacity-100" onPointerDown={(e) => onLinkStart(node.id, e)}><span className="canvas-port flex h-6 w-6 items-center justify-center rounded-full"><Plus className="h-3.5 w-3.5" /></span></span>;
  const topBar = (showCapture: boolean) => (
    <div data-nodrag="1" onPointerDown={(e) => e.stopPropagation()} className="canvas-media-bar absolute bottom-full left-1/2 z-30 mb-9 flex w-max -translate-x-1/2 items-center gap-0.5 rounded-full border px-1.5 py-1 shadow-xl">
      {onCrop && <button type="button" onClick={(e) => { e.stopPropagation(); onCrop(node.id); }} className="canvas-media-btn flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium"><Scissors className="h-3.5 w-3.5" />{node.kind === "audio" ? "裁切片段" : node.kind === "video" ? "裁切 / 转音频" : "裁切"}</button>}
      {showCapture && onCaptureFrame && <button type="button" onClick={(e) => { e.stopPropagation(); onCaptureFrame(node.id); }} className="canvas-media-btn flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium"><Camera className="h-3.5 w-3.5" />截取当前帧</button>}
      <span className="mx-0.5 h-4 w-px bg-border" />
      {onDownload && <button type="button" title="下载" aria-label="下载" onClick={(e) => { e.stopPropagation(); onDownload(); }} className="canvas-media-btn flex h-7 w-7 items-center justify-center rounded-full"><Download className="h-3.5 w-3.5" /></button>}
      {onPreview && <button type="button" title="放大预览" aria-label="放大预览" onClick={(e) => { e.stopPropagation(); onPreview(node.id); }} className="canvas-media-btn flex h-7 w-7 items-center justify-center rounded-full"><Maximize2 className="h-3.5 w-3.5" /></button>}
    </div>
  );
  if (node.type === "media") return (
    <div data-node="1" data-node-id={node.id} className="group absolute cursor-grab active:cursor-grabbing" style={{ left: node.x, top: node.y, width, zIndex: layer + 2 }} {...handlers}>
      {selected && topBar(node.kind === "video")}
      {head(node.kind === "image" ? <ImageIcon className="h-3.5 w-3.5 shrink-0" /> : node.kind === "video" ? <Video className="h-3.5 w-3.5 shrink-0" /> : <Music className="h-3.5 w-3.5 shrink-0" />)}
      <div ref={measure} className={`canvas-media relative overflow-hidden rounded-lg ${selected ? "canvas-selected" : ""} ${grouped ? "canvas-grouped" : ""}`}>{children}</div>
      {corners}
      {port}
    </div>
  );
  return (
    <div data-node="1" data-node-id={node.id} data-gen-id={node.id} className="group absolute cursor-grab active:cursor-grabbing" style={{ left: node.x, top: node.y, width, zIndex: layer + 2 }} {...handlers}>
      {selected && hasVideoOutput && topBar(node.kind === "video")}
      {head(node.kind === "image" ? <ImageIcon className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 fill-current" />)}
      <Button variant="ghost" data-nodrag="1" aria-label="添加上一级节点" className="canvas-port-ghost absolute -left-9 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full p-0" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); onAddUpstream(node.id, e); }}><Plus className="h-3.5 w-3.5" /></Button>
      {canLink ? <span data-port="1" title="拖到其他生成节点继续使用这个结果" className="absolute -right-12 top-1/2 z-10 flex h-12 w-12 -translate-y-1/2 cursor-crosshair items-center justify-center opacity-0 transition-opacity group-hover:opacity-100" onPointerDown={(e) => onLinkStart(node.id, e)}><span className="canvas-port flex h-6 w-6 items-center justify-center rounded-full"><Plus className="h-3.5 w-3.5" /></span></span>
        : <span className="canvas-port-ghost absolute -right-9 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full opacity-0 transition-opacity group-hover:opacity-100"><Plus className="h-3.5 w-3.5" /></span>}
      <div ref={measure} className={`canvas-gen-card relative rounded-lg ${selected ? "canvas-selected" : ""} ${grouped ? "canvas-grouped" : ""}`}>{children}</div>
      {corners}
    </div>
  );
}

function MediaBody({ node }: { node: Extract<Node, { type: "media" }> }) {
  const busy = node.checking || node.progress !== undefined;
  const source = node.localPreview ?? node.url;
  if (node.uploadError || (!source && !busy)) return <div role="alert" className="flex min-h-24 items-center justify-center whitespace-pre-wrap break-words p-4 text-center text-xs text-destructive">{node.uploadError ?? "素材地址已失效，请重新上传"}</div>;
  return <div className="relative">
    {source ? node.kind === "image" ? <img src={source} alt={node.name} draggable={false} className="block h-auto w-full" />
      : node.kind === "video" ? <video src={source} controls preload="metadata" className="block h-auto w-full" />
      : <AudioNodeBody url={source} /> : <div className="min-h-24" />}
    {busy && <div role="status" className="pointer-events-none absolute bottom-2 left-2 right-2 flex items-center justify-center gap-2 rounded-md bg-popover/90 px-2 py-1.5 text-xs text-popover-foreground"><Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" /><span>{node.checking ? "检查素材中…" : `上传中 ${node.progress ?? 0}%`}</span></div>}
  </div>;
}

function AudioNodeBody({ url }: { url: string }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const waveformRef = useRef<HTMLDivElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [current, setCurrent] = useState(0);
  const [viewportWidth, setViewportWidth] = useState(232);
  const [peaks, setPeaks] = useState<number[]>([]);
  const trackWidth = audioTrackWidth(duration, viewportWidth);
  const toggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    const a = audioRef.current;
    if (!a) return;
    if (a.paused) { void a.play().catch(() => null); } else { a.pause(); }
  };
  useEffect(() => {
    const el = waveformRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => {
      const width = el.clientWidth;
      if (width > 0) setViewportWidth((previous) => Math.abs(previous - width) < 1 ? previous : width);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    let active = true;
    const count = Math.max(24, Math.floor(trackWidth / 4));
    setPeaks(fallbackAudioWaveformPeaks(count));
    if (!url || duration <= 0) return () => { active = false; };
    const decode = async () => {
      try {
        const response = await fetch(url);
        if (!response.ok) return;
        const context = new AudioContext();
        try {
          const decoded = await context.decodeAudioData(await response.arrayBuffer());
          if (active) setPeaks(audioWaveformPeaks(decoded.getChannelData(0), count));
        } finally {
          void context.close().catch(() => null);
        }
      } catch { /* Cross-origin audio keeps the stable fallback waveform. */ }
    };
    void decode();
    return () => { active = false; };
  }, [url, duration, trackWidth]);
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const tick = () => {
      const audio = audioRef.current;
      if (audio) setCurrent(audio.currentTime || 0);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing]);
  return (
    <div className="canvas-audio">
      <div ref={waveformRef} className="canvas-audio-wave" aria-hidden="true">
        <div className="canvas-audio-track" style={{ width: trackWidth, transform: `translate3d(${audioTrackOffset(current, duration)}px, 0, 0)` }}>
          {peaks.map((peak, index) => <span key={index} style={{ height: `${Math.round(peak * 100)}%` }} />)}
        </div>
        <span className="canvas-audio-playhead" />
      </div>
      <div className="mt-1.5 flex items-center justify-between text-[10px] tabular-nums text-muted-foreground">
        <span>{formatMediaDuration(current)}</span>
        <button type="button" data-nodrag="1" aria-label={playing ? "暂停音频" : "播放音频"} onClick={toggle} className="canvas-media-btn flex h-7 w-7 shrink-0 items-center justify-center rounded-full">
          {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 fill-current" />}
        </button>
        <span>{formatMediaDuration(duration)}</span>
      </div>
      <audio ref={audioRef} src={url} preload="metadata" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => { setPlaying(false); setCurrent(0); }} onLoadedMetadata={(e) => { const value = e.currentTarget.duration; setDuration(Number.isFinite(value) ? value : 0); }} onTimeUpdate={(e) => setCurrent(e.currentTarget.currentTime || 0)} className="hidden" />
    </div>
  );
}

async function captureVideoFrameBlob(videoEl: HTMLVideoElement | null, fallbackUrl: string, time: number): Promise<Blob> {
  const draw = (v: HTMLVideoElement) => new Promise<Blob>((resolve, reject) => {
    if (!v.videoWidth || !v.videoHeight) return reject(new Error("视频画面尚未加载完成，请稍后再试"));
    const c = document.createElement("canvas");
    c.width = v.videoWidth; c.height = v.videoHeight;
    const ctx = c.getContext("2d");
    if (!ctx) return reject(new Error("浏览器不支持画布截帧"));
    try {
      ctx.drawImage(v, 0, 0, c.width, c.height);
      c.toBlob((b) => b ? resolve(b) : reject(new Error("当前帧导出失败")), "image/png");
    } catch (e) { reject(e); }
  });
  if (videoEl && videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
    try { return await draw(videoEl); } catch { /* Fall through to same-origin blob decode if tainted */ }
  }
  const res = await fetch(fallbackUrl).catch(() => { throw new Error("受浏览器跨域限制，无法读取该视频帧"); });
  if (!res.ok) throw new Error("视频读取失败，无法截取当前帧");
  const tempUrl = URL.createObjectURL(await res.blob());
  try {
    const v = document.createElement("video");
    v.muted = true; v.playsInline = true; v.preload = "auto"; v.src = tempUrl;
    await new Promise<void>((resolve, reject) => {
      v.onloadeddata = () => resolve();
      v.onerror = () => reject(new Error("视频解码失败，无法截取当前帧"));
    });
    const target = Math.min(Math.max(0, time), Number.isFinite(v.duration) && v.duration > 0 ? Math.max(0, v.duration - 0.05) : 0);
    if (target > 0.01) {
      await new Promise<void>((resolve) => {
        const done = () => { v.onseeked = null; resolve(); };
        v.onseeked = done;
        v.currentTime = target;
        setTimeout(done, 1500);
      });
    }
    return await draw(v);
  } finally {
    URL.revokeObjectURL(tempUrl);
  }
}

type MediaNode = Extract<Node, { type: "media" }>;
async function canvasNodeFile(node: MediaNode) {
  if (node.file) return node.file;
  const response = await fetch(node.url).catch(() => { throw new Error(`无法读取「${node.name}」，请检查网络或重新上传`); });
  if (!response.ok) throw new Error(`无法读取「${node.name}」，素材可能已过期，请重新上传`);
  const blob = await response.blob();
  const fallback = node.kind === "image" ? "image/png" : node.kind === "video" ? "video/mp4" : "audio/mpeg";
  return new File([blob], node.name, { type: blob.type || fallback });
}
function mentioned(prompt: string, nodes: Node[], linked: MediaNode[] = []) {
  const pool = [...nodes.filter((n): n is MediaNode => n.type === "media"), ...linked.filter((l) => !nodes.some((n) => n.id === l.id && n.type === "media"))];
  return pool.filter((n) => prompt.includes(referenceToken(n.name)) || linked.some((l) => l.id === n.id));
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1"><div className="text-xs text-muted-foreground">{label}</div>{children}</div>;
}

function Pick({ value, values, onChange, render }: { value: string; values: string[]; onChange: (v: string) => void; render?: (v: string) => string }) {
  return <Select value={value} onValueChange={onChange}><SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger><SelectContent className="canvas-pop">{values.map((v) => <SelectItem key={v} value={v}>{render ? render(v) : v}</SelectItem>)}</SelectContent></Select>;
}

function Choice({ label, value, values, onChange, render, cols = 4 }: { label: string; value: string; values: string[]; onChange: (v: string) => void; render?: (v: string) => string; cols?: number }) {
  if (!values.length) return null;
  return <div className="space-y-2"><div className="flex items-center justify-between text-xs font-semibold"><span>{label}</span></div>
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.min(cols, values.length)}, minmax(0, 1fr))` }}>{values.map((v) => <button key={v} type="button" onClick={() => onChange(v)} className={`canvas-choice rounded-lg border px-2 py-2 text-xs font-medium ${v === value ? "canvas-choice-on" : ""}`}>{render ? render(v) : v}</button>)}</div></div>;
}

function Settings({ summary, children }: { summary: string; children: React.ReactNode }) {
  return <Popover><PopoverTrigger asChild><button type="button" className="canvas-ghost flex max-w-[220px] items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold"><SlidersHorizontal className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{summary}</span></button></PopoverTrigger>
    <PopoverContent side="top" align="start" className="canvas-pop w-[340px] space-y-4 rounded-2xl p-4">{children}</PopoverContent></Popover>;
}

const ghostTrigger = "canvas-ghost h-auto min-h-8 w-auto min-w-0 max-w-full gap-1.5 whitespace-normal border-0 bg-transparent px-2 py-1.5 text-left text-xs font-semibold shadow-none focus:ring-0 [&>span]:min-w-0 [&>span]:line-clamp-none [&>span]:break-words [&>svg]:shrink-0";

function GenShell({ onUpload, onUnlink, onMention, kind, busy, result, error, linked, prompt, bar, price, disabled, onSubmit }: { onUpload: () => void; onUnlink: (id: string) => void; onMention: (id: string) => void; kind: "image" | "video"; busy: string; result: React.ReactNode; error?: string; linked: MediaNode[]; prompt: React.ReactNode; bar: React.ReactNode; price: number | null; disabled: boolean; onSubmit: () => void }) {
  const [open, setOpen] = useState(false);
  const [big, setBig] = useState(false);
  const [frameAspect, setFrameAspect] = useState(16 / 9);
  const readMediaSize = (target: EventTarget | null) => {
    if (target instanceof HTMLImageElement) setFrameAspect(canvasPreviewAspect(target.naturalWidth, target.naturalHeight));
    else if (target instanceof HTMLVideoElement) setFrameAspect(canvasPreviewAspect(target.videoWidth, target.videoHeight));
  };
  const Icon = kind === "video" ? Play : ImageIcon;
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      const t = e.target as HTMLElement | null;
      if (!t || !t.isConnected) return;
      const mine = root.current?.closest("[data-node]");
      if (mine?.contains(t) || t.closest("[role=listbox],[role=option],[role=dialog],[role=menu],[data-radix-popper-content-wrapper],#reference-options")) return;
      setOpen(false);
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }, [open]);
  return <div ref={root} className="relative">
    <div onClickCapture={(e) => {
      const target = e.target as HTMLElement;
      if (!result || busy || target.closest("button,a,input,[data-composer]")) return;
      // Inline playback keeps its bottom control bar; clicking the picture still opens editing.
      if (target instanceof HTMLVideoElement && target.controls) { const r = target.getBoundingClientRect(); if (r.bottom - e.clientY <= 48 * (r.height / Math.max(1, target.offsetHeight))) return; e.preventDefault(); target.pause(); }
      setOpen(true);
    }} onLoadCapture={(e) => readMediaSize(e.target)} onLoadedMetadataCapture={(e) => readMediaSize(e.target)} style={{ aspectRatio: result && !busy ? frameAspect : 16 / 9 }} className="canvas-node-frame relative flex w-full items-center justify-center overflow-hidden rounded-lg text-muted-foreground">
      {!result && <Button variant="ghost" aria-label="预览窗口，点击展开设置" className="absolute inset-0 h-full w-full rounded-none p-0" onClick={() => setOpen((o) => !o)} />}
      {busy ? <span className="pointer-events-none flex flex-col items-center gap-3 text-xs"><Loader2 className="h-8 w-8 animate-spin" />{busy}</span>
        : result ?? <span className="pointer-events-none flex flex-col items-center gap-4 px-6 text-xs"><Icon className={`h-12 w-12 opacity-40 ${kind === "video" ? "fill-current" : ""}`} strokeWidth={1.5} />{error ? <span className="text-destructive">{error}</span> : <span>{open ? "生成结果会显示在这里" : "点击编辑提示词并生成"}</span>}</span>}
      {result && !busy && <Button variant="secondary" aria-label="编辑生成设置" className={`absolute left-2 z-10 h-7 px-2 text-xs ${kind === "video" ? "bottom-12" : "bottom-2"}`} onClick={() => setOpen((o) => !o)}><SlidersHorizontal className="h-3 w-3" />设置</Button>}
    </div>
    {open && <div data-composer="1" className={`canvas-composer absolute left-1/2 top-full z-20 mt-4 -translate-x-1/2 cursor-default rounded-[20px] border p-2.5 shadow-2xl ${big ? "w-[860px]" : "w-[640px]"}`} style={{ zoom: "calc(1 / var(--cs, 1))" }} onWheel={(e) => e.stopPropagation()}>
      <div className="canvas-composer-inner rounded-[16px] border p-3.5">
        <div className="flex items-center gap-2">
          <Button variant="ghost" type="button" onClick={onUpload} aria-label="上传参考素材" title="上传参考素材" className="canvas-chip h-auto gap-1 rounded-lg px-2.5 py-1 text-xs font-medium"><Upload className="h-3.5 w-3.5" />参考素材 {linked.length || ""}</Button>
          {!linked.length && <span className="flex-1 text-[11px] text-muted-foreground">从素材右侧的 + 拖线连到节点，或输入 @ 引用</span>}
          {linked.length > 0 && <span className="flex-1" />}
          <button type="button" className="canvas-ghost rounded-lg p-1.5" aria-label={big ? "收起" : "展开"} onClick={() => setBig((b) => !b)}>{big ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}</button>
        </div>
        {linked.length > 0 && <div className="mt-3 flex flex-wrap gap-2 pb-1 pl-1 pt-2">{linked.map((n, i) => <div key={n.id} className="canvas-ref group/ref relative h-14 w-14 shrink-0">
          <div className="h-full w-full overflow-hidden rounded-lg border border-border/70">{!n.url ? <span role="img" aria-label={`${n.name} 待生成`} className="flex h-full items-center justify-center text-muted-foreground">{n.kind === "video" ? <Video className="h-5 w-5" /> : <ImageIcon className="h-5 w-5" />}</span> : n.kind === "image" ? <img src={n.url} alt={n.name} className="h-full w-full object-contain" /> : n.kind === "video" ? <video src={n.url} muted preload="metadata" className="h-full w-full object-contain" /> : <span className="flex h-full items-center justify-center"><Music className="h-4 w-4" /></span>}</div>
          <span className="canvas-ref-num absolute left-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold">{i + 1}</span>
          <button type="button" aria-label={`移除 ${n.name}`} onClick={() => onUnlink(n.id)} className="canvas-ref-x absolute -right-1.5 -top-1.5 hidden h-4 w-4 items-center justify-center rounded-full group-hover/ref:flex"><X className="h-3 w-3" /></button>
          <button type="button" aria-label={`@引用 ${n.name}`} disabled={!n.url} onClick={() => onMention(n.id)} className="canvas-ref-at absolute bottom-0 left-0 right-0 hidden h-5 items-center justify-center rounded-b-lg text-[11px] font-semibold group-hover/ref:flex">@</button>
          {n.url && n.kind !== "audio" && <div className="canvas-ref-zoom pointer-events-none absolute bottom-full left-1/2 z-30 mb-2 hidden -translate-x-1/2 overflow-hidden rounded-lg border shadow-2xl group-hover/ref:block">{n.kind === "image" ? <img src={n.url} alt="" className="h-auto max-h-32 w-auto max-w-32 object-contain" /> : <video src={n.url} muted autoPlay loop className="h-auto max-h-32 w-auto max-w-32 object-contain" />}</div>}
        </div>)}</div>}
        <div className={`canvas-prompt mt-2.5 ${big ? "canvas-prompt-big" : ""}`}>{prompt}</div>
        <div className="mt-4 flex items-center gap-1.5">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">{bar}</div>
          <button type="button" aria-label="生成" disabled={disabled || pendingCanvasReferences(linked)} onClick={onSubmit} className="canvas-send-pill flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors disabled:opacity-40">
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Zap className="h-3.5 w-3.5 fill-current" />}
            <span>{price ?? "—"}</span>
          </button>
        </div>
      </div>
    </div>}
  </div>;
}

function ResultImage({ url, onError, onRetry }: { url: string; onError: () => void; onRetry: () => void }) {
  const [downloading, setDownloading] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [url]);
  const download = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (downloading) return;
    setDownloading(true);
    try {
      const blob = await fetchImageBlob(url);
      saveImageBlob(blob, `生成图片-${Date.now()}.png`);
    } catch (error) { toast.error(error instanceof Error ? error.message : "图片下载失败，请稍后重试"); }
    finally { setDownloading(false); }
  };
  return <div className="group/res relative h-full w-full cursor-pointer">
      <img src={url} alt="生成结果" onLoad={() => setFailed(false)} onError={() => { setFailed(true); onError(); }} className="h-full w-full object-contain" />
      {failed && <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-background/75"><span className="text-xs">图片加载失败</span><Button size="sm" variant="secondary" onClick={(e) => { e.stopPropagation(); onRetry(); }}>重新加载</Button></div>}
      <button type="button" aria-label="下载图片" onClick={download} className="canvas-tool absolute right-2 top-2 hidden h-8 w-8 items-center justify-center rounded-lg shadow group-hover/res:flex">
        {downloading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
      </button>
     </div>;
}

function ImageGen({ onDraft, onUpload, onUnlink, materials, nodes, linked, confirm, rename, init, onOutput, saved }: { onDraft: (init: GenInit) => void; onUpload: UploadRequest; saved?: { kind: "image" | "video"; url: string; taskId?: string } | undefined;  onOutput: (o: { kind: "image" | "video"; url: string; taskId?: string }) => void; onUnlink: (id: string) => void; materials: ReferenceMention[]; nodes: Node[]; linked: MediaNode[]; confirm: () => Promise<boolean>; rename: { id: string; item: ReferenceMention } | null; init?: GenInit | undefined }) {
  const qc = useQueryClient();
  const fetchModels = useServerFn(getImageModels);
  const fetchImages = useServerFn(listMyImages);
  const submitImage = useServerFn(createImage);
  const accessImage = useServerFn(getImageAccess);
  const { data, isLoading } = useQuery({ queryKey: ["image-models"], queryFn: () => fetchModels(), staleTime: 5 * 60 * 1000 });
  const models = data?.models ?? [];
  const [modelId, setModelId] = useState(init?.modelId ?? "");
  const model = models.find((m) => m.id === modelId) ?? models.find((m) => imageKeyGroup(m.id) === "C") ?? models[0];
  const [ratio, setRatio] = useState(init?.ratio ?? "1:1");
  const [resolution, setResolution] = useState(init?.resolution ?? "1K");
  const [quality, setQuality] = useState<ChannelCImageQuality>(init?.quality ?? "auto");
  const [prompt, setPrompt] = useState(init?.prompt ?? "");
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<string[]>(saved?.kind === "image" ? [saved.url] : []);
  const [taskId, setTaskId] = useState(init?.taskId ?? saved?.taskId ?? "");
  const [pending, setPending] = useState<PendingCanvasTask | null>(init?.pending ?? null);
  const retries = useRef(0);
  const { data: imageAccess, error: imageAccessError, refetch: refreshImage } = useQuery({ queryKey: ["canvas-image-access", taskId], enabled: !!taskId,
    queryFn: () => accessImage({ data: { id: taskId } }), staleTime: 20 * 60_000, refetchInterval: 20 * 60_000 });
  useEffect(() => {
    const url = imageAccess?.images[0];
    if (url && taskId) { setResults(imageAccess.images); onOutput({ kind: "image", url, taskId }); }
  }, [imageAccess, taskId]);
  useEffect(() => {
    const resume = () => { if (taskId && document.visibilityState === "visible") { retries.current = 0; void refreshImage(); } };
    document.addEventListener("visibilitychange", resume); window.addEventListener("online", resume);
    return () => { document.removeEventListener("visibilitychange", resume); window.removeEventListener("online", resume); };
  }, [taskId, refreshImage]);
  const [error, setError] = useState("");
  // A submission whose response was lost (sleep, refresh, network) is followed by its task ID.
  const { data: pendingRow } = useQuery({ queryKey: ["canvas-pending-image", pending?.id], enabled: !!pending && !busy, refetchInterval: 5000,
    queryFn: async () => { const { data, error } = await supabase.from("image_generations").select("id,status,error").eq("id", pending!.id).maybeSingle(); if (error) throw error; return data ?? null; } });
  useEffect(() => {
    if (!pending || busy || pendingRow === undefined) return;
    const action = pendingCanvasTask("image", pendingRow, pending);
    if (action === "adopt") { setTaskId(pending.id); setPending(null); }
    else if (action === "failed") { setError(userErrorMessage(pendingRow?.error, "生成失败")); setPending(null); }
    else if (action === "drop") setPending(null);
  }, [pendingRow, pending, busy]);
  const r = model && imageKeyGroup(model.id) !== "C" && !model.ratios.includes(ratio) ? model.ratios[0] ?? "1:1" : ratio;
  const res = model && !model.resolutions.includes(resolution) ? model.resolutions[0] ?? "1K" : resolution;
  const price = model ? imagePrice(model, res, 1) : null;
  const promptRef = useRef<ReferencePromptHandle>(null);
  useEffect(() => { if (rename) promptRef.current?.replace(rename.id, rename.item); }, [rename]);
  const imageMaterials = materials.filter((m) => m.kind === "image");
  const restoredEditor = useRef(false);
  useEffect(() => { const editor = promptRef.current; if (!editor) restoredEditor.current = false; else if (!restoredEditor.current) { restoredEditor.current = true; if (init?.doc) editor.setDoc(init.doc); } });
  useEffect(() => { onDraft({ modelId: model?.id ?? modelId, prompt, doc: promptRef.current?.getDoc() ?? init?.doc ?? null, ratio: r, resolution: res, quality, taskId, pending }); }, [model?.id, modelId, prompt, r, res, quality, taskId, pending]);

  const submit = async () => {
    if (!model || price == null || busy || pending) return;
    if (!prompt.trim()) { toast.error("请填写画面描述"); return; }
    const used = mentioned(prompt, nodes, linked);
    if (pendingCanvasReferences(used)) { toast.error("请先完成上一级节点的生成，再生成当前节点"); return; }
    if (used.some((n) => n.kind !== "image")) { toast.error("图片模型只能参考图片，请断开视频或音频的连线"); return; }
    const refs = used.slice(0, IMAGE_MAX_REFERENCES);
    setBusy(true); setError("");
    let attempt: PendingCanvasTask | null = null;
    try {
      const files = new Map<string, File>();
      for (const n of refs) {
        const file = await canvasNodeFile(n);
        await validateImageFile(file, model);
        files.set(n.id, file);
      }
      if (!(await confirm())) return;
      const form = new FormData();
      form.append("model", model.id); form.append("prompt", prompt); form.append("ratio", r); form.append("resolution", res); form.append("n", "1"); form.append("expected_cost", String(price));
      if (imageKeyGroup(model.id) === "C") form.append("quality", quality);
      for (const n of refs) form.append("image", files.get(n.id)!, n.name);
      attempt = { id: newCanvasTaskId(), at: Date.now() };
      form.append("task_id", attempt.id);
      setPending(attempt);
      const out = await submitImage({ data: form });
      setTaskId(out.id); setPending(null);
      if (!gameNotice(`已生成 ${out.delivered} 张图片`)) toast.success(`已生成 ${out.delivered} 张图片`);
      const list = await fetchImages();
      qc.setQueryData(["my-images"], list);
      const created = list.find((row) => row.id === out.id);
      if (created?.images.length) { setResults(created.images); onOutput({ kind: "image", url: created.images[0]!, taskId: out.id }); }
      else { setError("图片已生成，请打开生成历史查看结果"); }
    } catch (e) {
      const msg = formatCanvasError(e);
      toast.error(msg);
      if (!attempt) setError(msg);
      else {
        // The server may have created (and even finished) the task although the response was lost.
        const { data: row, error: readError } = await supabase.from("image_generations").select("id,status,error").eq("id", attempt.id).maybeSingle();
        if (readError) setError(msg);
        else if (!row) { setPending(null); setError(msg); }
        else if (row.status === "completed") { setPending(null); setTaskId(row.id); }
        else if (row.status === "failed") { setPending(null); setError(userErrorMessage(row.error, msg)); }
      }
    }
    finally { setBusy(false); window.dispatchEvent(new Event("account-credits-updated")); }
  };

  if (isLoading) return <Loader2 className="h-5 w-5 animate-spin text-primary-accent" />;
  if (!model) return <p className="text-xs text-muted-foreground">{data?.error ?? "图片模型暂未开放"}</p>;
  const lines = [{ label: "线路1", list: models.filter((m) => imageKeyGroup(m.id) === "C") }, { label: "线路2", list: models.filter((m) => imageKeyGroup(m.id) !== "C") }].filter((l) => l.list.length);
  return <GenShell onUpload={() => onUpload(async (file) => validateImageFile(file, model))} kind="image" onUnlink={onUnlink} onMention={(id) => { const m = materials.find((x) => x.id === id); if (m) promptRef.current?.insert(m); }} busy={busy || pending ? "生成中…" : ""} error={error} linked={linked} price={price} disabled={busy || !!pending || price == null} onSubmit={submit}
    result={imageAccessError ? <span className="px-4 text-center text-xs text-destructive">{userErrorMessage(imageAccessError, "图片不可用或已过期清除")}</span> : results[0] ? <ResultImage url={results[0]} onRetry={() => { retries.current = 1; void refreshImage(); }} onError={() => { if (taskId && retries.current++ === 0) void refreshImage(); else setError("图片加载失败，请刷新或重新打开项目"); }} /> : null}
    prompt={<ReferencePrompt ref={promptRef} value={prompt} onChange={setPrompt} materials={imageMaterials} limit={8000} bare />}
    bar={<>
      <Select value={model.id} onValueChange={setModelId}><SelectTrigger className={ghostTrigger}><SelectValue /></SelectTrigger>
        <SelectContent className="canvas-pop">{lines.map((l) => <SelectGroup key={l.label}><SelectLabel>{l.label}</SelectLabel>{l.list.map((m) => <SelectItem key={m.id} value={m.id}>{m.name} · {m.site_prices?.["1K"] ?? "—"} 积分/张</SelectItem>)}</SelectGroup>)}</SelectContent></Select>
      <span className="mx-1 h-4 w-px bg-border" />
      <Settings summary={`${r} · ${res}`}>
        <ImageSettings ratios={model.ratios} resolutions={model.resolutions} ratio={r} resolution={res} quality={quality} onRatio={setRatio} onResolution={setResolution} onQuality={setQuality} channelC={imageKeyGroup(model.id) === "C"} disabled={busy} />
      </Settings>
    </>} />;
}

const CHANNELS: { key: ModelChannel; label: string }[] = [{ key: "A", label: "渠道A" }, { key: "B", label: "渠道B" }, { key: "C", label: "渠道C" }, { key: "D", label: "Muse" }];

function VideoGen({ onDraft, onUpload, onUnlink, materials, nodes, linked, confirm, rename, init, onOutput, saved }: { onDraft: (init: GenInit) => void; onUpload: UploadRequest; saved?: { kind: "image" | "video"; url: string; taskId?: string } | undefined;  onOutput: (o: { kind: "image" | "video"; url: string; taskId?: string }) => void; onUnlink: (id: string) => void; materials: ReferenceMention[]; nodes: Node[]; linked: MediaNode[]; confirm: () => Promise<boolean>; rename: { id: string; item: ReferenceMention } | null; init?: GenInit | undefined }) {
  const qc = useQueryClient();
  const fetchModels = useServerFn(getModels);
  const upload = useServerFn(uploadReference);
  const uploadMedia = useServerFn(uploadMediaReference);
  const create = useServerFn(createGeneration);
  const [channel, setChannel] = useState<ModelChannel>(init?.channel ?? "A");
  const { data, isLoading } = useQuery({ queryKey: ["models", channel], queryFn: () => fetchModels({ data: { source: channel } }), staleTime: 5 * 60 * 1000 });
  const models = useMemo(() => modelsForChannel(data?.models ?? [], channel).filter(planAvailable), [data, channel]);
  const [routeId, setRouteId] = useState(init?.routeId ?? "");
  const needVid = linked.some((n) => n.kind === "video"), needAud = linked.some((n) => n.kind === "audio");
  const fits = (m: (typeof models)[number]) => (!needVid || (m.references?.videos ?? 0) > 0) && (!needAud || (m.references?.audio ?? 0) > 0);
  const picked = models.find((m) => m.id === routeId);
  const model = picked && fits(picked) ? picked : models.find(fits) ?? picked ?? models[0];
  const unfit = !!model && !fits(model);
  const autoSwitched = useRef("");
  useEffect(() => {
    const need = `${needVid}-${needAud}`;
    if (!unfit || isLoading || autoSwitched.current === need) return;
    autoSwitched.current = need;
    void (async () => {
      for (const c of CHANNELS.map((x) => x.key).filter((k) => k !== channel)) {
        try {
          const d = await qc.fetchQuery({ queryKey: ["models", c], queryFn: () => fetchModels({ data: { source: c } }) });
          const m = modelsForChannel(d?.models ?? [], c).filter(planAvailable).find(fits);
          if (m) { setChannel(c); setRouteId(m.id); toast.success(`已自动切换到支持参考${needVid ? "视频" : "音频"}的模型：${m.name}`); return; }
        } catch { /* try next channel */ }
      }
    })();
  }, [unfit, isLoading, needVid, needAud]);
  const [resolution, setResolution] = useState(init?.resolution ?? "");
  const [duration, setDuration] = useState(init?.duration ?? 5);
  const [ratio, setRatio] = useState(init?.ratio ?? "16:9");
  const [prompt, setPrompt] = useState(init?.prompt ?? "");
  const [busy, setBusy] = useState("");
  const [taskId, setTaskId] = useState(init?.taskId ?? saved?.taskId ?? "");
  const [error, setError] = useState("");
  const [syncError, setSyncError] = useState("");
  const [pending, setPending] = useState<PendingCanvasTask | null>(init?.pending ?? null);
  const refresh = useServerFn(refreshCanvasGeneration);
  const { data: task } = useQuery({
    queryKey: ["canvas-task", taskId], enabled: !!taskId,
    queryFn: async () => { const { data, error } = await supabase.from("generations").select("id,status,progress,error,created_at").eq("id", taskId).maybeSingle(); if (error) throw error; return data; },
    refetchInterval: (q) => canvasVideoState(q.state.data?.status).needsRefresh ? 10000 : false,
  });
  const taskState = canvasVideoState(task?.status);
  const running = !!taskId && taskState.generating;
  const needsRefresh = !!taskId && taskState.needsRefresh;
  useEffect(() => {
    if (!needsRefresh) return;
    let active = true, pending = false;
    const update = async () => {
      if (pending) return;
      pending = true;
      try { await refresh({ data: { id: taskId } }); if (active) setSyncError(""); }
      catch (e) { if (active) setSyncError(userErrorMessage(e, "任务状态同步失败，请稍后重试")); }
      finally { if (active) await qc.invalidateQueries({ queryKey: ["canvas-task", taskId] }); pending = false; }
    };
    void update(); const timer = window.setInterval(() => void update(), 30000);
    return () => { active = false; window.clearInterval(timer); };
  }, [needsRefresh, taskId, qc, refresh]);
  // A submission whose response was lost (sleep, refresh, network) is followed by its task ID.
  const { data: pendingRow } = useQuery({ queryKey: ["canvas-pending-video", pending?.id], enabled: !!pending && !busy, refetchInterval: 5000,
    queryFn: async () => { const { data, error } = await supabase.from("generations").select("id,status").eq("id", pending!.id).maybeSingle(); if (error) throw error; return data ?? null; } });
  useEffect(() => {
    if (!pending || busy || pendingRow === undefined) return;
    const action = pendingCanvasTask("video", pendingRow, pending);
    if (action === "adopt") { setTaskId(pending.id); setPending(null); }
    else if (action === "drop") setPending(null);
  }, [pendingRow, pending, busy]);
  const res = model?.resolutions.includes(resolution) ? resolution : model?.resolutions[0] ?? "";
  const dur = model?.durations.includes(duration) ? duration : model?.durations.includes(5) ? 5 : model?.durations[0] ?? 5;
  const rat = model?.ratios.includes(ratio) ? ratio : model?.ratios.includes("16:9") ? "16:9" : model?.ratios[0] ?? "16:9";
  const price = model ? userPrice(model, res, dur, data?.markup ?? 1) : null;
  const promptRef = useRef<ReferencePromptHandle>(null);
  useEffect(() => { if (rename) promptRef.current?.replace(rename.id, rename.item); }, [rename]);
  const restoredEditor = useRef(false);
  useEffect(() => { const editor = promptRef.current; if (!editor) restoredEditor.current = false; else if (!restoredEditor.current) { restoredEditor.current = true; if (init?.doc) editor.setDoc(init.doc); } });
  useEffect(() => { onDraft({ channel, routeId: model?.id ?? routeId, prompt, doc: promptRef.current?.getDoc() ?? init?.doc ?? null, ratio: rat, resolution: res, duration: dur, taskId, pending }); }, [channel, model?.id, routeId, prompt, rat, res, dur, taskId, pending]);
  const allowed = materials.filter((m) => m.kind === "image" ? (model?.modes.includes("references") || model?.modes.includes("first_frame")) : m.kind === "video" ? (model?.references?.videos ?? 0) > 0 : (model?.references?.audio ?? 0) > 0);

  const submit = async () => {
    if (!model || price == null || busy || pending) return;
    if (!prompt.trim()) { toast.error("请填写画面描述"); return; }
    const used = mentioned(prompt, nodes, linked);
    if (pendingCanvasReferences(used)) { toast.error("请先完成上一级节点的生成，再生成当前节点"); return; }
    if (used.some((n) => n.kind === "video") && !((model.references?.videos ?? 0) > 0)) { toast.error("当前模型不支持参考视频，请换支持视频参考的模型"); return; }
    if (used.some((n) => n.kind === "audio") && !((model.references?.audio ?? 0) > 0)) { toast.error("当前模型不支持参考音频，请换支持音频参考的模型"); return; }
    const imgs = used.filter((n) => n.kind === "image"), vids = used.filter((n) => n.kind === "video"), auds = used.filter((n) => n.kind === "audio");
    const mode = imgs.length ? (model.modes.includes("references") ? "references" : model.modes.includes("first_frame") && imgs.length === 1 ? "first_frame" : "") : (vids.length || auds.length) && model.modes.includes("references") ? "references" : model.modes.includes("text") ? "text" : "";
    if (!mode) { toast.error("当前模型不支持这种素材组合，请换模型或调整引用"); return; }
    if (mode === "references" && imgs.length < (model.references?.min_images ?? 0)) { toast.error(`该模型至少需要 ${model.references?.min_images} 张参考图`); return; }
    setError(""); setBusy("正在检查素材");
    let attempt: PendingCanvasTask | null = null;
    try {
      const files = new Map<string, File>();
      for (const n of used) {
        const file = await canvasNodeFile(n);
        if (n.kind === "image") await validateImageFile(file, model);
        else await validateMediaFile(model, n.kind === "video" ? "video" : "audio", file);
        files.set(n.id, file);
      }
      if (!(await confirm())) return;
      setBusy("正在上传素材");
      const references: { id: string; role: "reference_image" | "first_frame" | "reference_video" | "reference_audio" }[] = [];
      for (const n of imgs) {
        const file = files.get(n.id)!;
        const { id } = await upload({ data: imageReferenceForm(channel, model.id, file) });
        references.push({ id, role: mode === "first_frame" ? "first_frame" : "reference_image" });
      }
      for (const n of [...vids, ...auds]) {
        const file = files.get(n.id)!;
        const form = mediaReferenceForm(channel, model.id, n.kind === "video" ? "video" : "audio", file);
        const { id } = await uploadMediaWithRetry(() => uploadMedia({ data: form }));
        references.push({ id, role: n.kind === "video" ? "reference_video" : "reference_audio" });
      }
      setBusy("正在提交");
      attempt = { id: newCanvasTaskId(), at: Date.now() };
      setPending(attempt);
      const out = await create({ data: { source: channel, expected_cost: price, route_id: model.id, prompt, duration: dur, resolution: res, ratio: rat, task_mode: mode as "text", references, videos: [], audios: [], client_id: attempt.id } });
      setTaskId(out.id); setPending(null);
      if (!gameNotice("视频任务已提交，完成后会显示在预览窗口")) toast.success("视频任务已提交，完成后会显示在预览窗口");
    } catch (e) {
      const msg = formatCanvasError(e);
      toast.error(msg);
      if (!attempt) setError(msg);
      else {
        // The task may exist although the response was lost; its own status then shows progress or the upstream reason.
        const { data: row, error: readError } = await supabase.from("generations").select("id").eq("id", attempt.id).maybeSingle();
        if (readError) setError(msg);
        else if (row) { setPending(null); setTaskId(row.id); }
        else { setPending(null); setError(msg); }
      }
    }
    finally { setBusy(""); void qc.invalidateQueries({ queryKey: ["generations"] }); window.dispatchEvent(new Event("account-credits-updated")); }
  };

  const access = useServerFn(getVideoAccess);
  const { data: videoUrl } = useQuery({ queryKey: ["video-access", task?.id], enabled: task?.status === "completed", queryFn: () => { if (!task) throw new Error("任务不存在"); return access({ data: { id: task.id } }); }, staleTime: 20 * 60 * 1000 });
  useEffect(() => { if (videoUrl?.url) onOutput({ kind: "video", url: videoUrl.url, taskId }); }, [videoUrl?.url]);
  const failed = unfit ? (needVid ? "该渠道没有支持参考视频的模型，请换渠道或断开视频连线" : "该渠道没有支持参考音频的模型，请换渠道或断开音频连线") : task && taskState.failed ? `${userErrorMessage(task.error, "生成失败")}${taskState.refundPending ? "\n退款确认中" : ""}` : "";
  const result = task?.status === "completed" ? <div className="relative h-full w-full" onClick={(e) => e.stopPropagation()}><TaskVideo id={task.id} previewOnly inlinePlayback />{task.created_at && retentionLeftText(task.created_at) && <span className="absolute bottom-1.5 right-1.5 pointer-events-none rounded bg-background/70 px-1.5 py-0.5 text-[10px] leading-none text-muted-foreground">{retentionLeftText(task.created_at)}后自动清除</span>}</div> : null;
  return <GenShell onUpload={() => onUpload(async (file, kind) => { if (kind === "image") await validateImageFile(file, model); else await validateMediaFile(model!, kind, file); })} kind="video" onUnlink={onUnlink} onMention={(id) => { const m = materials.find((x) => x.id === id); if (m) promptRef.current?.insert(m); }} linked={linked} error={error || failed || syncError} result={result} price={price} disabled={!!busy || !!pending || price == null || !model || unfit} onSubmit={submit}
    busy={busy ? `${busy}…` : pending ? "正在提交…" : running ? syncError ? "任务状态同步失败，正在重试…" : (task?.progress != null ? `生成中 ${task.progress}%` : "生成中…") : ""}
    prompt={model ? <ReferencePrompt ref={promptRef} value={prompt} onChange={setPrompt} materials={allowed} limit={5000} bare /> : <p className="py-6 text-center text-xs text-muted-foreground">{isLoading ? "加载模型中…" : "该渠道暂无可用模型"}</p>}
    bar={<>
      <Select value={channel} onValueChange={(v) => { setChannel(v as ModelChannel); setRouteId(""); }}><SelectTrigger className={ghostTrigger}><SelectValue /></SelectTrigger><SelectContent className="canvas-pop">{CHANNELS.map((c) => <SelectItem key={c.key} value={c.key}>{c.label}</SelectItem>)}</SelectContent></Select>
      {model && <>
        <Select value={model.id} onValueChange={setRouteId}><SelectTrigger className={ghostTrigger}><SelectValue /></SelectTrigger><SelectContent className="canvas-pop">{models.map((m) => <SelectItem key={m.id} value={m.id} disabled={!fits(m)}>{m.name}{fits(m) ? "" : needVid ? "（不支持参考视频）" : "（不支持参考音频）"}</SelectItem>)}</SelectContent></Select>
        <span className="mx-1 h-4 w-px bg-border" />
        <Settings summary={`${rat} · ${res} · ${dur}s`}>
          <Choice label="比例" value={rat} values={model.ratios} onChange={setRatio} cols={5} />
          <Choice label="清晰度" value={res} values={model.resolutions} onChange={setResolution} cols={3} />
          <VideoDuration durations={model.durations} value={dur} onChange={setDuration} disabled={!!busy} />
        </Settings>
      </>}
    </>} />;
}

function WorksDialog({ open, onOpenChange, onRestoreVideo, onRestoreImage }: { open: boolean; onOpenChange: (v: boolean) => void; onRestoreVideo: (row: { prompt: string; reuse_snapshot: unknown }) => void; onRestoreImage: (row: { id: string; prompt: string; model_id: string; ratio: string | null; resolution: string | null }) => void }) {
  const refresh = useServerFn(refreshMyGenerations);
  useEffect(() => { const el = document.documentElement; el.classList.toggle("canvas-works-open", open); return () => el.classList.remove("canvas-works-open"); }, [open]);
  const fetchImages = useServerFn(listMyImages);
  const { user } = useSession();
  const { data: gens } = useQuery({
    queryKey: ["generations", user?.id],
    queryFn: () => readMyGenerations(user?.id),
    enabled: open && !!user, staleTime: 30_000,
  });
  const qc = useQueryClient();
  useEffect(() => { if (open) void refresh().then(() => qc.invalidateQueries({ queryKey: ["generations"] })).catch(() => null); }, [open]);
  const [limit, setLimit] = useState(12);
  const [category, setCategory] = useState<"video" | "image">("video");
  const { data: imgs } = useQuery({ queryKey: ["my-images"], queryFn: () => fetchImages(), enabled: open, staleTime: 5 * 60_000, refetchInterval: (q) => q.state.data?.some((t) => t.status === "processing") ? 10_000 : false });
  const videos = (gens ?? []).filter((g) => !isPastRetention(g.status, g.created_at));
  const images = (imgs ?? []).slice(0, limit);
  const shownVideos = videos.slice(0, limit);
  const more = category === "video" ? videos.length > limit : (imgs?.length ?? 0) > limit;
  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="canvas-works max-h-[80vh] w-[min(92vw,900px)] max-w-[900px] overflow-y-auto rounded-[14px] border sm:max-w-[900px]">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 pr-7"><DialogTitle className="min-w-0 text-base">生成历史</DialogTitle><TaskRefreshButton onRefresh={async () => { try { await refresh(); } finally { await Promise.all([qc.refetchQueries({ queryKey: ["generations"] }, { throwOnError: true }), qc.refetchQueries({ queryKey: ["my-images"] }, { throwOnError: true })]); } }} /></div>
      <p className="text-xs text-muted-foreground">{RETENTION_NOTICE}</p>
      <div role="tablist" aria-label="生成历史分类" className="flex gap-2">
        {(["video", "image"] as const).map((kind) => <Button key={kind} role="tab" aria-selected={category === kind} variant={category === kind ? "secondary" : "ghost"} size="sm" onClick={() => { setCategory(kind); setLimit(12); }}>{kind === "video" ? <Video className="h-4 w-4" /> : <ImageIcon className="h-4 w-4" />}{kind === "video" ? "视频任务" : "图片任务"}</Button>)}
      </div>
      {!(category === "video" ? videos.length : images.length) ? <p className="py-12 text-center text-sm text-muted-foreground">还没有{category === "video" ? "视频" : "图片"}作品</p> : (
        <div className="mt-1 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {category === "video" && shownVideos.map((g) => <div key={g.id} className="task-card min-w-0 space-y-1.5 p-2.5">
            <div className="grid aspect-video place-items-center overflow-hidden rounded-lg bg-muted">
              {g.status === "completed" ? <LazyTaskVideo id={g.id} />
                : canvasVideoState(g.status).failed ? <span className="whitespace-pre-wrap break-words px-3 text-center text-xs text-destructive">{userErrorMessage(g.error, "生成失败")}{canvasVideoState(g.status).refundPending && <span className="block text-muted-foreground">退款确认中</span>}</span>
                : <span className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />{STATUS_LABEL[g.status] ?? g.status}{g.progress != null && ` ${g.progress}%`}</span>}
            </div>
            <p className="line-clamp-2 text-xs">{g.prompt || "（无描述）"}</p>
            <p className="truncate text-[11px] text-muted-foreground">{g.model_name} · {taskStartTime(g.created_at)}</p>
            {g.status === "completed" && retentionLeftText(g.created_at) && <p className="text-[11px] text-muted-foreground">{retentionLeftText(g.created_at)}后自动清除</p>}
            <button type="button" className="canvas-ghost flex items-center gap-1 text-xs hover:underline" onClick={() => onRestoreVideo({ prompt: g.prompt, reuse_snapshot: g.reuse_snapshot })}><Copy className="h-3.5 w-3.5" />一键复制提示词</button>
          </div>)}
          {category === "image" && images.map((t) => !t.images.length ? <div key={t.id} className="task-card min-w-0 space-y-1.5 p-2.5">
            <div className="grid aspect-square place-items-center overflow-hidden rounded-lg bg-muted">
              {t.status === "failed" ? <span className="whitespace-pre-wrap break-words px-3 text-center text-xs text-destructive">{userErrorMessage(t.error, "生成失败")}</span>
                : t.status === "completed" ? <span className="px-3 text-center text-xs text-muted-foreground">图片不可用或已过期清除</span>
                : <span className="flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />生成中</span>}
            </div>
            <p className="line-clamp-2 text-xs">{t.prompt || "（无描述）"}</p>
            <p className="truncate text-[11px] text-muted-foreground">{t.model_name ?? "图片"} · {taskStartTime(t.created_at)}</p>
            <button type="button" className="canvas-ghost flex items-center gap-1 text-xs hover:underline" onClick={() => onRestoreImage({ id: t.id, prompt: t.prompt, model_id: t.model_id, ratio: t.ratio, resolution: t.resolution })}><Copy className="h-3.5 w-3.5" />一键复制提示词</button>
          </div> : t.images.map((u, i) => <div key={`${t.id}-${i}`} className="task-card min-w-0 space-y-1.5 p-2.5">
            <img src={u} alt="生成图片" loading="lazy" decoding="async" className="aspect-square w-full rounded-lg object-contain" />
            <p className="truncate text-[11px] text-muted-foreground">{t.model_name ?? "图片"} · {taskStartTime(t.created_at)}</p>
            {retentionLeftText(t.created_at) && <p className="text-[11px] text-muted-foreground">{retentionLeftText(t.created_at)}后自动清除</p>}
            <button type="button" className="canvas-ghost flex items-center gap-1 text-xs hover:underline" onClick={() => onRestoreImage({ id: t.id, prompt: t.prompt, model_id: t.model_id, ratio: t.ratio, resolution: t.resolution })}><Copy className="h-3.5 w-3.5" />一键复制提示词</button>
          </div>))}
        </div>
      )}
      {more && <button type="button" className="canvas-ghost mx-auto mt-2 block rounded-md px-3 py-1.5 text-xs hover:underline" onClick={() => setLimit((l) => l + 12)}>加载更多</button>}
    </DialogContent>
  </Dialog>;
}

function LazyTaskVideo({ id }: { id: string }) {
  return <TaskVideo id={id} previewOnly />;
}

function CanvasCredits() {
  const { user } = useSession();
  const { credits, vip } = useProfile(user?.id);
  return <span className="ml-1 flex shrink-0 items-center gap-1.5 whitespace-nowrap">{vip && <VipBadge />}<span className="canvas-credits flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold"><Zap className="h-3.5 w-3.5 shrink-0" />{credits == null ? "…" : credits.toFixed(1)} 积分</span></span>;
}
