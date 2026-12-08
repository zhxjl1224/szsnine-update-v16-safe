import { useEffect, useRef, useState } from "react";
import * as SliderPrimitive from "@radix-ui/react-slider";
import { Loader2, Music } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { editLocalMedia, type CropRect } from "@/lib/video-preview";

export type CropKind = "image" | "video" | "audio";
type Ratio = { label: string; value?: number; free?: boolean };
const RATIOS: Ratio[] = [
  { label: "原比例" }, { label: "自由", free: true }, { label: "1:1", value: 1 }, { label: "16:9", value: 16 / 9 }, { label: "9:16", value: 9 / 16 },
  { label: "4:3", value: 4 / 3 }, { label: "3:4", value: 3 / 4 }, { label: "21:9", value: 21 / 9 },
];
const fmt = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;
const FULL: CropRect = { x: 0.1, y: 0.1, w: 0.8, h: 0.8 };
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

async function cropImage(file: File, ratio: number | undefined, rect?: CropRect): Promise<File> {
  const bmp = await createImageBitmap(file);
  let sx: number, sy: number, w: number, h: number;
  if (rect) { sx = rect.x * bmp.width; sy = rect.y * bmp.height; w = rect.w * bmp.width; h = rect.h * bmp.height; }
  else { const r = ratio!; w = Math.min(bmp.width, bmp.height * r); h = w / r; sx = (bmp.width - w) / 2; sy = (bmp.height - h) / 2; }
  const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h));
  c.getContext("2d")!.drawImage(bmp, sx, sy, w, h, 0, 0, c.width, c.height);
  const type = file.type === "image/jpeg" ? "image/jpeg" : "image/png";
  const blob = await new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("裁切失败"))), type, 0.95));
  return new File([blob], `${file.name.replace(/\.[^.]+$/, "")}-裁切.${type === "image/jpeg" ? "jpg" : "png"}`, { type });
}

function FreeCrop({ rect, onChange }: { rect: CropRect; onChange: (r: CropRect) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const start = (mode: string) => (e: React.PointerEvent) => {
    e.preventDefault(); e.stopPropagation();
    const b = box.current!.getBoundingClientRect(); const o = { ...rect }; const sx = e.clientX, sy = e.clientY;
    const mv = (ev: PointerEvent) => {
      const dx = (ev.clientX - sx) / b.width, dy = (ev.clientY - sy) / b.height; const m = 0.05;
      let { x, y, w, h } = o;
      if (mode === "move") { x = clamp(o.x + dx, 0, 1 - o.w); y = clamp(o.y + dy, 0, 1 - o.h); }
      else {
        if (mode.includes("l")) { x = clamp(o.x + dx, 0, o.x + o.w - m); w = o.x + o.w - x; }
        if (mode.includes("r")) w = clamp(o.w + dx, m, 1 - o.x);
        if (mode.includes("t")) { y = clamp(o.y + dy, 0, o.y + o.h - m); h = o.y + o.h - y; }
        if (mode.includes("b")) h = clamp(o.h + dy, m, 1 - o.y);
      }
      onChange({ x, y, w, h });
    };
    const up = () => { window.removeEventListener("pointermove", mv); window.removeEventListener("pointerup", up); };
    window.addEventListener("pointermove", mv); window.addEventListener("pointerup", up);
  };
  const pct = (n: number) => `${n * 100}%`;
  return (
    <div ref={box} className="absolute inset-0 select-none">
      <div className="absolute cursor-move border border-dashed border-white/90" style={{ left: pct(rect.x), top: pct(rect.y), width: pct(rect.w), height: pct(rect.h), boxShadow: "0 0 0 9999px rgba(0,0,0,0.55)" }} onPointerDown={start("move")}>
        <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">{Array.from({ length: 9 }).map((_, i) => <div key={i} className="border border-dashed border-white/20" />)}</div>
        {["tl", "tr", "bl", "br", "t", "b", "l", "r"].map((m) => (
          <span key={m} onPointerDown={start(m)} className="absolute h-2.5 w-2.5 rounded-[2px] border border-neutral-900 bg-white"
            style={{ left: m.includes("l") ? -5 : m.includes("r") ? "calc(100% - 5px)" : "calc(50% - 5px)", top: m.includes("t") ? -5 : m.includes("b") ? "calc(100% - 5px)" : "calc(50% - 5px)", cursor: m.length === 2 ? (m === "tl" || m === "br" ? "nwse-resize" : "nesw-resize") : (m === "t" || m === "b" ? "ns-resize" : "ew-resize") }} />
        ))}
      </div>
    </div>
  );
}

const chip = (on: boolean) => `h-7 rounded-md border px-2.5 text-xs transition-colors ${on ? "border-white bg-white text-neutral-900" : "border-white/15 bg-white/5 text-neutral-300 hover:bg-white/10 hover:text-white"}`;

export function MediaCropDialog({ open, kind, name, url, getFile, onClose, onDone }: { open: boolean; kind: CropKind; name: string; url: string; getFile: () => Promise<File>; onClose: () => void; onDone: (file: File) => void }) {
  const [sel, setSel] = useState<Ratio>(RATIOS[0]!);
  const [rect, setRect] = useState<CropRect>(FULL);
  const [range, setRange] = useState<[number, number]>([0, 0]);
  const [duration, setDuration] = useState(0);
  const [busy, setBusy] = useState<"" | "crop" | "audio">("");
  const [stage, setStage] = useState("");
  const cachedFile = useRef<Promise<File> | null>(null);
  const media = useRef<HTMLVideoElement & HTMLAudioElement>(null);
  useEffect(() => {
    cachedFile.current = null;
    if (open) {
      setSel(kind === "image" ? RATIOS[1] ?? { label: "自由", free: true } : RATIOS[0] ?? { label: "原比例" });
      setRect(FULL); setRange([0, 0]); setDuration(0); setStage("");
      // Prepare the original while the user chooses the range; reuse it on retries.
      const file = getFile(); cachedFile.current = file;
      void file.catch(() => { if (cachedFile.current === file) cachedFile.current = null; });
    }
  }, [open, url, kind]);
  const timed = kind !== "image";
  const free = !!sel.free && kind !== "audio";

  const run = async (mode: "crop" | "audio") => {
    if (busy || (timed && !(range[1] > range[0]))) return;
    media.current?.pause();
    setBusy(mode);
    setStage("正在读取原素材…");
    try {
      const file = await (cachedFile.current ?? getFile());
      setStage(mode === "audio" ? "正在提取音轨…" : "正在截取片段…");
      let out: File;
      if (mode === "audio") out = await editLocalMedia(file, "audio", range[0], range[1] || duration, undefined, undefined, "音频");
      else if (kind === "image") { if (!free && !sel.value) { toast.error("请选择裁切比例"); return; } out = await cropImage(file, sel.value, free ? rect : undefined); }
      else {
        const full = range[0] <= 0.05 && range[1] >= duration - 0.05;
        if (full && !sel.value && !free) { toast.error("请拖动滑竿选择片段或选择比例"); return; }
        out = await editLocalMedia(file, kind, range[0], range[1], kind === "video" ? sel.value : undefined, kind === "video" && free ? rect : undefined);
      }
      onDone(out); onClose(); toast.success(mode === "audio" ? "已转为音频副本" : "已生成裁切副本");
    } catch (e) { toast.error(e instanceof Error ? e.message : "处理失败"); }
    finally { setBusy(""); setStage(""); }
  };

  const preview = sel.value && kind !== "audio" ? { aspectRatio: String(sel.value), objectFit: "cover" as const } : { objectFit: "contain" as const };
  const meta = (e: React.SyntheticEvent<HTMLMediaElement>) => { const d = e.currentTarget.duration || 0; setDuration(d); setRange([0, d]); };

  return (
    <Dialog open={open} onOpenChange={(v) => !v && !busy && onClose()}>
      <DialogContent className="max-w-xl gap-4 rounded-xl border-white/10 bg-neutral-950 text-neutral-100 shadow-2xl [&>button]:text-neutral-400" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()}>
        <DialogTitle className="truncate text-base text-white">裁切 · {name}</DialogTitle>
        <div className="flex max-h-[50vh] justify-center overflow-hidden rounded-lg bg-neutral-900">
          <div className="relative inline-flex max-h-[50vh] max-w-full">
            {kind === "image" && <img src={url} alt={name} draggable={false} className="block max-h-[50vh] max-w-full" style={preview} />}
            {kind === "video" && <video ref={media} src={url} controls={!free} className="block max-h-[50vh] max-w-full" style={preview} onLoadedMetadata={meta} />}
            {free && <FreeCrop rect={rect} onChange={setRect} />}
          </div>
          {kind === "audio" && <audio ref={media} src={url} controls className="w-full p-4" onLoadedMetadata={meta} />}
        </div>
        {timed && duration > 0 && <div className="space-y-2">
          <SliderPrimitive.Root min={0} max={duration} step={0.1} minStepsBetweenThumbs={1} value={range}
            onValueChange={(v) => { const next: [number, number] = [v[0]!, v[1]!]; if (media.current) media.current.currentTime = next[0] !== range[0] ? next[0] : next[1]; setRange(next); }}
            className="relative flex h-5 w-full touch-none select-none items-center">
            <SliderPrimitive.Track className="relative h-1 w-full grow overflow-hidden rounded-full bg-white/15"><SliderPrimitive.Range className="absolute h-full bg-white" /></SliderPrimitive.Track>
            {[0, 1].map((i) => <SliderPrimitive.Thumb key={i} aria-label={i ? "结束" : "开始"} className="block h-4 w-4 cursor-ew-resize rounded-full border border-white bg-neutral-900 shadow focus-visible:outline-none" />)}
          </SliderPrimitive.Root>
          <div className="flex justify-between text-xs text-neutral-400"><span>开始 {fmt(range[0])}</span><span>时长 {fmt(range[1] - range[0])}</span><span>结束 {fmt(range[1])}</span></div>
        </div>}
        {kind !== "audio" && <div className="flex flex-wrap gap-1.5">
          {RATIOS.filter((r) => kind === "video" || r.value || r.free).map((r) => <button key={r.label} type="button" className={chip(sel === r)} onClick={() => setSel(r)}>{r.label}</button>)}
        </div>}
        <div className="flex items-center justify-end gap-2">
          {kind === "video" && <button type="button" disabled={!!busy} onClick={() => void run("audio")} className="mr-auto flex h-8 items-center gap-1.5 rounded-md border border-white/15 bg-white/5 px-3 text-xs text-neutral-200 hover:bg-white/10 disabled:opacity-50">{busy === "audio" ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Music className="h-3.5 w-3.5" />}转为音频</button>}
          <button type="button" disabled={!!busy} onClick={onClose} className="h-8 rounded-md px-3 text-xs text-neutral-300 hover:bg-white/10 disabled:opacity-50">取消</button>
          <button type="button" disabled={!!busy} onClick={() => void run("crop")} className="flex h-8 items-center gap-1.5 rounded-md bg-white px-3.5 text-xs font-medium text-neutral-900 hover:bg-neutral-200 disabled:opacity-50">{busy === "crop" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}生成裁切副本</button>
        </div>
        {busy && <p role="status" className="text-xs text-muted-foreground">{stage}</p>}
        <p className="text-[11px] text-neutral-500">原素材保留不变，裁切或转出的音频会作为新素材出现在旁边，可继续裁切。</p>
      </DialogContent>
    </Dialog>
  );
}
