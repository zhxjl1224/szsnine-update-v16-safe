import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Download, Loader2, Play, RefreshCw } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getVideoAccess } from "@/lib/video-access.functions";
import { useResultDownload } from "@/components/ResultDownload";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

// Keep the decoded paused frame in the video element: no cross-origin canvas
// reads, no extra storage objects, and no change to the original video bytes.
function VideoSurface({ source, inlinePlayback, autoPlay, previewOnly, failed, recovering, onFailure, onReady, onPreview, onRetry, onNoPicture }: {
  onNoPicture?: () => void; source: string; inlinePlayback: boolean; autoPlay: boolean; previewOnly: boolean;
  failed: boolean; recovering: boolean; onFailure: (unsupported?: boolean) => void; onReady: () => void;
  onPreview: () => void; onRetry: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(autoPlay);
  const position = useRef(0);
  const activity = useRef(Date.now());
  useEffect(() => { setReady(false); activity.current = Date.now(); }, [source]);
  // Only a load that has stalled (no bytes for 45s) counts as failed; a large clip that is
  // still arriving keeps its spinner instead of being cut off at a fixed time.
  useEffect(() => {
    if (previewOnly || ready || failed || recovering) return;
    activity.current = Date.now();
    const timer = window.setInterval(() => { if (Date.now() - activity.current > 45000) onFailure(); }, 5000);
    return () => window.clearInterval(timer);
  }, [source, ready, failed, recovering, onFailure, previewOnly]);
  const decoded = (video: HTMLVideoElement) => {
    if (video.readyState < 2 || video.seeking) return;
    // Picture track the browser cannot decode (e.g. H.265): build a playable local copy.
    if (!video.videoWidth && !source.startsWith("blob:")) { onNoPicture?.(); return; }
    // Audio decoded but no picture (e.g. H.265 in this browser): ask for a playable copy.
    setReady(true);
    onReady();
  };
  const start = () => {
    if (!inlinePlayback) { onPreview(); return; }
    const video = videoRef.current;
    if (!video) return;
    setPlaying(true);
    video.muted = false;
    video.currentTime = 0;
    position.current = 0;
    void video.play().catch(() => { setPlaying(false); });
  };
  return <div className="relative h-full w-full" onClick={(e) => e.stopPropagation()}>
    <video ref={videoRef} src={previewOnly ? `${source}#t=0.1` : source} controls={!previewOnly || playing} autoPlay={playing} muted={previewOnly && !playing} preload="metadata" playsInline
      onLoadedMetadata={(e) => {
        const video = e.currentTarget;
        if (playing && position.current > 0) video.currentTime = position.current;
      }}
      onLoadedData={(e) => decoded(e.currentTarget)} onSeeked={(e) => decoded(e.currentTarget)} onCanPlay={(e) => decoded(e.currentTarget)}
      onProgress={() => { activity.current = Date.now(); }} onLoadStart={() => { activity.current = Date.now(); }}
      onTimeUpdate={(e) => { if (playing) position.current = e.currentTarget.currentTime; }}
      onError={(e) => { const code = e.currentTarget.error?.code; onFailure(!source.startsWith("blob:") && (code === 3 || code === 4)); }}
      className={previewOnly ? "h-full w-full object-contain" : "mx-auto block h-auto max-h-[70dvh] w-auto max-w-full bg-background object-contain"} />
    {(failed || recovering) ? <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-background/75 text-foreground">
      {recovering ? <Loader2 aria-label="重新加载视频" className="h-5 w-5 animate-spin" /> : <><span className="px-3 text-center text-xs">视频加载失败，请重试</span><Button size="sm" variant="secondary" onClick={onRetry}><RefreshCw className="h-4 w-4" />重新加载</Button></>}
    </div> : previewOnly && !playing && <div className="pointer-events-none absolute inset-0 grid place-items-center">
      {<Button variant="ghost" aria-label={inlinePlayback ? "播放生成视频" : "预览生成视频"} className="pointer-events-auto h-10 w-10 rounded-full bg-background/75 p-0 text-foreground" onClick={start}><Play className="h-5 w-5" /></Button>}
    </div>}
  </div>;
}

export function TaskVideo({ id, autoPlay = false, downloadOnly = false, previewOnly = false, inlinePlayback = false }: { id: string; autoPlay?: boolean; downloadOnly?: boolean; previewOnly?: boolean; inlinePlayback?: boolean }) {
  const access = useServerFn(getVideoAccess);
  const { download, busy } = useResultDownload();
  const [getting, setGetting] = useState(false);
  const [open, setOpen] = useState(false);
  const [mediaError, setMediaError] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [reload, setReload] = useState(0);
  const [compat, setCompat] = useState<{ url?: string; progress: number; error?: "read" | "convert" } | null>(null);
  const attempts = useRef(0);
  // Download buttons are rendered once per finished task, so the signed address is
  // requested only when the owner actually presses download.
  const { data, error, refetch, dataUpdatedAt } = useQuery({ queryKey: ["video-access", id], queryFn: () => access({ data: { id } }), enabled: !downloadOnly, staleTime: 20 * 60 * 1000, refetchInterval: 20 * 60 * 1000 });
  const recoveringRef = useRef(false);
  const retry = async () => {
    if (recoveringRef.current) return;
    recoveringRef.current = true;
    setRecovering(true);
    const result = await refetch();
    setMediaError(!!result.error);
    setReload((n) => n + 1);
    recoveringRef.current = false;
    setRecovering(false);
  };
  const retryRef = useRef(retry);
  retryRef.current = retry;
  useEffect(() => {
    if (downloadOnly) return;
    const resume = () => {
      if (document.visibilityState !== "visible") return;
      if (mediaError || Date.now() - dataUpdatedAt >= 20 * 60 * 1000) {
        attempts.current = 0;
        void retryRef.current();
      }
    };
    document.addEventListener("visibilitychange", resume);
    window.addEventListener("pageshow", resume);
    window.addEventListener("online", resume);
    return () => {
      document.removeEventListener("visibilitychange", resume);
      window.removeEventListener("pageshow", resume);
      window.removeEventListener("online", resume);
    };
  }, [downloadOnly, dataUpdatedAt, mediaError]);
  // Browser cannot draw this clip (no picture, or the format is rejected outright): build a
  // playable H.264 copy locally. The original file and downloads are unchanged.
  const startCompat = () => {
    if (compat || !data) return;
    setCompat({ progress: 0 });
    const base = data.url;
    void import("@/lib/task-video-compat").then(({ compatiblePreview }) => compatiblePreview(id, base, (p) => setCompat((c) => c && !c.url ? { progress: p } : c)))
      .then((url) => { setMediaError(false); setCompat({ url, progress: 1 }); })
      .catch((e: unknown) => setCompat({ progress: 0, error: e instanceof Error && e.message === "视频读取失败" ? "read" : "convert" }));
  };
  // A failed/expired address gets one automatic renewal, never a paid request. If the renewed
  // address is still rejected as an unsupported format, fall back to the local playable copy.
  const onFailure = (unsupported?: boolean) => {
    if (recoveringRef.current) return;
    if (unsupported && attempts.current > 0) { startCompat(); return; }
    setMediaError(true);
    if (attempts.current === 0) {
      attempts.current = 1;
      void retryRef.current();
    }
  };
  const failureRef = useRef(onFailure);
  failureRef.current = onFailure;
  const handleFailure = useRef((unsupported?: boolean) => failureRef.current(unsupported)).current;

  if (downloadOnly) {
    const run = async () => {
      if (getting || busy) return;
      setGetting(true);
      try {
        const accessData = await access({ data: { id } });
        await download(`${accessData.url}&download=1`, "video", `szsnine-${id.slice(0, 8)}.mp4`);
      } catch {
        toast.error("视频暂不可用");
      } finally {
        setGetting(false);
      }
    };
    return <Button size="sm" variant="outline" className="task-card-btn h-7 w-full text-xs" disabled={busy || getting} onClick={run}>{busy || getting ? <Loader2 className="h-3 w-3 animate-spin" /> : <Download className="h-3 w-3" />}{busy || getting ? "处理中" : "下载"}</Button>;
  }

  if (error && !data) return <div className="flex flex-col items-center gap-2"><span className="text-xs text-destructive">视频暂不可用</span><Button size="sm" variant="secondary" disabled={recovering} onClick={() => { void retry(); }}><RefreshCw className="h-4 w-4" />重新加载</Button></div>;
  if (!data) return <Loader2 aria-label="加载视频" className="h-4 w-4 animate-spin" />;
  if (compat && !compat.url) return compat.error
    ? <div className="flex flex-col items-center gap-2 px-3 text-center"><span className="text-xs text-destructive">{compat.error === "read" ? "视频暂时读取不到，请稍后重试" : "此视频格式浏览器无法显示画面，可下载后观看"}</span><Button size="sm" variant="secondary" onClick={() => setCompat(null)}><RefreshCw className="h-4 w-4" />重试</Button></div>
    : <div className="flex flex-col items-center gap-2 px-3 text-center text-xs text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" />正在生成可播放预览 {Math.round(compat.progress * 100)}%</div>;
  const source = compat?.url ?? `${data.url}${data.url.includes("?") ? "&" : "?"}previewReload=${reload}`;
  return <>
    <VideoSurface key={id} source={source} inlinePlayback={inlinePlayback} autoPlay={autoPlay} previewOnly={previewOnly} failed={mediaError} recovering={recovering}
      onFailure={handleFailure} onReady={() => { attempts.current = 0; setMediaError(false); }} onPreview={() => setOpen(true)}
      onRetry={() => { attempts.current = 1; void retry(); }}
      onNoPicture={startCompat} />
    {previewOnly && !inlinePlayback && <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-w-4xl" aria-describedby={undefined}><DialogTitle>视频预览</DialogTitle>{open && <TaskVideo id={id} autoPlay />}</DialogContent></Dialog>}
  </>;
}
