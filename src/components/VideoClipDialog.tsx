import { useEffect, useRef, useState } from "react";
import * as RangeSlider from "@radix-ui/react-slider";
import { Download, Loader2, Play, Scissors, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { createVideoClip } from "@/lib/video-preview";
import { UploadStatus } from "@/components/UploadStatus";

type ClipSource = { name: string; preview: string; thumbnail?: string | undefined; original?: File | undefined };
const time = (value: number) => `${Math.floor(value / 60).toString().padStart(2, "0")}:${(value % 60).toFixed(1).padStart(4, "0")}`;

export function VideoClipDialog({ file, onClose, onUse, canUse, onBusy, uploadProgress }: { file: ClipSource; onClose: () => void; onUse: (clip: File) => Promise<void>; canUse: boolean; onBusy: (busy: boolean) => void; uploadProgress?: number | null }) {
  const player = useRef<HTMLVideoElement>(null);
  const [duration, setDuration] = useState(0);
  const [range, setRange] = useState([0, 0]);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ file: File; url: string } | null>(null);
  useEffect(() => () => { if (result) URL.revokeObjectURL(result.url); }, [result]);
  const seekRange = (values: number[]) => {
    const start = Math.max(0, Math.min(values[0] ?? 0, duration - 0.1));
    const end = Math.max(start + 0.1, Math.min(values[1] ?? duration, duration));
    const changed = start !== range[0] ? start : end;
    setRange([start, end]);
    if (player.current) { player.current.pause(); player.current.currentTime = changed; }
  };
  const generate = async () => {
    if (!file.original || busy || duration <= 0) return;
    player.current?.pause();
    setBusy(true); onBusy(true);
    try {
      const clip = await createVideoClip(file.original, range[0] ?? 0, range[1] ?? duration);
      setResult({ file: clip, url: URL.createObjectURL(clip) });
      toast.success("新片段已生成");
    } catch (error) { toast.error(error instanceof Error ? error.message : "截取失败，请重试"); }
    finally { setBusy(false); onBusy(false); }
  };
  const useClip = async () => {
    if (!result || busy) return;
    setBusy(true); onBusy(true);
    try { await onUse(result.file); onClose(); }
    catch (error) { toast.error(error instanceof Error ? error.message : "片段上传失败"); }
    finally { setBusy(false); onBusy(false); }
  };
  return <Dialog open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
    <DialogContent aria-describedby={undefined} className="max-h-[92dvh] w-[calc(100%-2rem)] max-w-2xl overflow-y-auto rounded-lg p-4 sm:p-6" onEscapeKeyDown={(e) => { if (busy) e.preventDefault(); }} onPointerDownOutside={(e) => { if (busy) e.preventDefault(); }}>
      <DialogHeader><DialogTitle className="truncate pr-6">{result ? "新视频片段" : file.name}</DialogTitle></DialogHeader>
      <div className="flex h-[min(42dvh,360px)] w-full items-center justify-center overflow-hidden rounded-md bg-foreground">
        <video key={result?.url ?? file.preview} ref={player} aria-label={result ? "新片段播放" : "视频播放"} src={result?.url ?? file.preview} poster={result ? undefined : file.thumbnail} controls autoPlay playsInline className="h-full w-full object-contain" onLoadedMetadata={(e) => { if (!result) { const d = e.currentTarget.duration; if (Number.isFinite(d) && d > 0) { setDuration(d); setRange([0, d]); } } }} onTimeUpdate={(e) => { if (editing && !result && e.currentTarget.currentTime >= (range[1] ?? duration)) e.currentTarget.pause(); }} onError={() => toast.error("无法播放此视频，请换用 MP4 文件")} />
      </div>
      {!result && !editing && <Button variant="outline" disabled={!duration || !file.original} onClick={() => { player.current?.pause(); setEditing(true); }}><Scissors className="h-4 w-4" />截取片段</Button>}
      {editing && !result && <div className="space-y-4">
        <div className="flex justify-between text-xs tabular-nums text-muted-foreground"><span>{time(0)}</span><span>{time(duration / 2)}</span><span>{time(duration)}</span></div>
        <RangeSlider.Root aria-label="片段时间标尺" className="relative flex h-6 w-full touch-none select-none items-center" min={0} max={duration} step={0.1} minStepsBetweenThumbs={1} value={range} disabled={busy} onValueChange={seekRange}>
          <RangeSlider.Track className="relative h-2 w-full grow rounded-full bg-muted"><RangeSlider.Range className="absolute h-full rounded-full bg-primary" /></RangeSlider.Track>
          {["起点", "终点"].map((label) => <RangeSlider.Thumb key={label} aria-label={label} className="block h-6 w-3 rounded-sm border border-primary bg-background shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" />)}
        </RangeSlider.Root>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1"><Label htmlFor="clip-start">起点（秒）</Label><Input id="clip-start" type="number" min={0} max={Math.max(0, (range[1] ?? duration) - 0.1)} step="0.1" value={Number((range[0] ?? 0).toFixed(1))} disabled={busy} onChange={(e) => seekRange([Math.min(Number(e.target.value), (range[1] ?? duration) - 0.1), range[1] ?? duration])} /></div>
          <div className="space-y-1"><Label htmlFor="clip-end">终点（秒）</Label><Input id="clip-end" type="number" min={(range[0] ?? 0) + 0.1} max={duration} step="0.1" value={Number((range[1] ?? 0).toFixed(1))} disabled={busy} onChange={(e) => seekRange([range[0] ?? 0, Number(e.target.value)])} /></div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-sm text-muted-foreground">片段时长 {((range[1] ?? 0) - (range[0] ?? 0)).toFixed(1)} 秒</span><Button variant="outline" disabled={busy} onClick={() => { if (player.current) { player.current.currentTime = range[0] ?? 0; void player.current.play(); } }}><Play className="h-4 w-4" />预览片段</Button></div>
        <Button className="w-full" disabled={busy} onClick={() => void generate()}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Scissors className="h-4 w-4" />}{busy ? "正在生成新片段…" : "确认截取"}</Button>
      </div>}
      {result && <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline"><a href={result.url} download={result.file.name}><Download className="h-4 w-4" />下载片段</a></Button>
        <Button disabled={busy || !canUse} onClick={() => void useClip()}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}{busy ? "上传中" : "作为参考视频"}</Button>
        <Button disabled={busy} variant="ghost" onClick={() => { setResult(null); setEditing(true); }}>重新截取</Button>
      </div>}
      {result && busy && uploadProgress != null && <UploadStatus progress={uploadProgress} />}
    </DialogContent>
  </Dialog>;
}