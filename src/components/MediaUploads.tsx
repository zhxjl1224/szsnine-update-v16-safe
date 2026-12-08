import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Film, Music2, Play, X, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { uploadMediaReference } from "@/lib/app.functions";
import { mediaRule, validateMediaFile, type MediaKind } from "@/lib/media-rules";
import type { QoraModel } from "@/lib/pricing";
import { prepareVideoPreview } from "@/lib/video-preview";
import { VideoClipDialog } from "@/components/VideoClipDialog";
import { ReferencePreview } from "@/components/ReferencePreview";
import { mediaReferenceForm, uploadMediaWithRetry } from "@/lib/media-upload";
import { replaceUploadedMedia, uploadProgressFetch } from "@/lib/upload-progress";
import { UploadStatus } from "@/components/UploadStatus";
import { useUploadProgress } from "@/lib/use-upload-progress";
import { ReferenceRail } from "@/components/ReferenceRail";
import { useMediaUploads } from "@/lib/use-media-uploads";
import { Progress } from "@/components/ui/progress";
import { userErrorMessage } from "@/lib/user-error";

// Uniform preview frame for reference images and videos: any aspect ratio fits fully inside.
export const MEDIA_FRAME = "h-24 w-24";

export type UploadedMedia = { id: string; name: string; kind: MediaKind; preview: string; thumbnail?: string | undefined; original?: File | undefined; storagePath?: string | undefined; previewPath?: string | undefined; mime?: string | undefined; progress?: number | undefined; error?: string | undefined };

export function MediaUploads({ model, kind, files, usedUrls = 0, disabled, onChange, onBusy, onReference, onReplace }: { model: QoraModel; kind: MediaKind; files: UploadedMedia[]; usedUrls?: number; disabled: boolean; onChange: (files: UploadedMedia[]) => void; onBusy: (busy: boolean) => void; onReference?: (file: UploadedMedia, index: number) => void; onReplace?: (oldId: string, file: UploadedMedia) => void }) {
  const upload = useServerFn(uploadMediaReference);
  const input = useRef<HTMLInputElement>(null);
  const { busy, setBusy, progress, setProgress } = useUploadProgress(files, `${model.source}:${model.id}:${kind}`);
  const originals = useRef(new Map<string, File>());
  const [playing, setPlaying] = useState<UploadedMedia | null>(null);
  const rule = mediaRule(model, kind);
  const label = kind === "video" ? "参考视频" : "参考音频";
  const uploads = useMediaUploads({ files, onChange, scope: `${model.source}:${model.id}:${kind}`, upload: async (item, progress, updatePreview) => {
    const file = item.original;
    if (!file) throw new Error("素材文件不存在");
    const form = mediaReferenceForm(model.source ?? "A", model.id, kind, file);
    const prepared = kind === "video" ? await prepareVideoPreview(file) : { preview: item.preview, thumbnail: undefined };
    updatePreview(prepared);
    const { id } = await uploadMediaWithRetry(() => upload({ data: form, fetch: uploadProgressFetch(progress) }));
    originals.current.set(id, file);
    return { id, ...prepared };
  } });
  useEffect(() => { onBusy(uploads.busy || busy); }, [uploads.busy, busy]);
  useEffect(() => () => onBusy(false), []);
  const onFiles = async (selected: FileList | null) => {
    if (!selected || disabled) return;
    const available = rule.max - files.length - usedUrls;
    if (selected.length > available) { toast.error(`最多 ${rule.max} 个${label}`); return; }
    const accepted: UploadedMedia[] = [];
    for (const file of Array.from(selected)) {
      try {
        await validateMediaFile(model, kind, file);
        accepted.push({ id: crypto.randomUUID(), name: file.name, kind, preview: URL.createObjectURL(file), original: file, progress: 0 });
      } catch (error) { toast.error(userErrorMessage(error, "上传失败，请重试")); }
    }
    uploads.add(accepted);
  };
  const status = (file: UploadedMedia) => file.progress !== undefined ? <div role="status" className="mt-1 space-y-1"><div className="flex justify-between text-xs text-muted-foreground"><span>上传中</span><span>{file.progress}%</span></div><Progress aria-label={`${file.name}上传进度`} value={file.progress} /></div> : file.error ? <p role="alert" className="mt-1 break-words text-xs text-destructive">{file.error}</p> : null;
  if (!rule.max) return null;
  return <div className="min-w-0 space-y-2">
    <Label>{label}（最多 {rule.max} 个）</Label>
    <div className="flex items-start gap-2">
    {files.length > 0 && <div className="min-w-0 flex-1"><ReferenceRail label={`${label}列表`}>
      {files.map((file, index) => kind === "video" ? <div key={file.id} className="w-24 shrink-0">
        <div className={`relative ${MEDIA_FRAME} overflow-hidden rounded-lg border bg-muted`}>
          <ReferencePreview kind="video" name={file.name} preview={file.preview} thumbnail={file.thumbnail} className="h-full w-full object-contain" />
          <Button size="icon" variant="secondary" className="absolute left-1/2 top-1/2 h-10 w-10 -translate-x-1/2 -translate-y-1/2 rounded-full" disabled={disabled || busy || file.progress !== undefined || !!file.error} aria-label={`播放${file.name}`} onClick={() => setPlaying(file)}><Play className="h-5 w-5" /></Button>
          <Button size="icon" variant="secondary" disabled={disabled || busy} className="absolute right-1 top-1 h-5 w-5" aria-label={`移除${file.name}`} onClick={() => { originals.current.delete(file.id); URL.revokeObjectURL(file.preview); onChange(files.filter((f) => f.id !== file.id)); }}><X className="h-3 w-3" /></Button>
        </div>
        <div className="mt-1 flex min-w-0 items-center gap-1 text-xs text-muted-foreground"><Film className="h-3 w-3 shrink-0" /><span className="truncate">{file.name}</span></div>
        {status(file)}
        {onReference && file.progress === undefined && !file.error && <Button size="sm" variant="ghost" className="h-7 w-full px-1 text-primary-accent" onClick={() => onReference(file, index)}>@引用</Button>}
      </div> : <div key={file.id} className="w-48 shrink-0 rounded-lg border p-2">
        <div className="mb-2 flex items-center gap-2">
          <Music2 className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate text-sm">{file.name}</span>
          <Button size="icon" variant="ghost" disabled={disabled} className="h-7 w-7 shrink-0" aria-label={`移除${file.name}`} onClick={() => { URL.revokeObjectURL(file.preview); onChange(files.filter((f) => f.id !== file.id)); }}><X className="h-4 w-4" /></Button>
        </div>
        <audio src={file.preview} controls className="h-10 w-full min-w-0" />
        {status(file)}
        {onReference && file.progress === undefined && !file.error && <Button size="sm" variant="ghost" className="mt-2 h-7 px-1 text-primary-accent" onClick={() => onReference(file, index)}>@引用</Button>}
      </div>)}
    </ReferenceRail></div>}
      <Button variant="outline" aria-label={`添加${label}`} disabled={disabled || files.length + usedUrls >= rule.max} className={`${files.length ? "h-24 w-20 flex-col" : "h-16 w-full flex-row"} shrink-0 gap-2 border-dashed text-muted-foreground`} onClick={() => input.current?.click()}>
        <Upload className="h-5 w-5" />
        <span className="text-xs">{files.length + usedUrls >= rule.max ? "已达数量上限" : files.length ? "继续上传" : "上传"}</span>
      </Button>
    </div>
    {progress !== null && <UploadStatus progress={progress} />}
    <input ref={input} type="file" aria-label={`上传${label}文件`} accept={rule.formats.join(",")} multiple className="hidden" disabled={disabled} onChange={(e) => { void onFiles(e.target.files); e.target.value = ""; }} />
    <p className="text-xs text-muted-foreground">{rule.formats.map((f) => f.split("/")[1]?.toUpperCase()).join(" / ")}{rule.bytes !== undefined ? ` · 单个文件不超过 ${Math.floor(rule.bytes / 1024 / 1024)}MB` : ""}{rule.maxSeconds !== undefined ? ` · 时长不超过 ${rule.maxSeconds} 秒` : ""}</p>
    {playing && <VideoClipDialog file={{ ...playing, original: playing.original ?? originals.current.get(playing.id) }} onClose={() => setPlaying(null)} canUse={files.some((file) => file.id === playing.id)} uploadProgress={progress} onBusy={(value) => { setBusy(value); onBusy(value); }} onUse={async (clip) => {
      await validateMediaFile(model, "video", clip);
      const form = mediaReferenceForm(model.source ?? "A", model.id, "video", clip);
      setProgress(0);
      const { preview, thumbnail } = await prepareVideoPreview(clip);
      try {
        const { id } = await uploadMediaWithRetry(() => upload({ data: form, fetch: uploadProgressFetch(setProgress) }));
        const replacement: UploadedMedia = { id, name: clip.name, kind: "video", preview, thumbnail, original: clip };
        originals.current.set(id, clip);
        onChange(replaceUploadedMedia(files, playing.id, replacement));
        onReplace?.(playing.id, replacement);
        originals.current.delete(playing.id);
        URL.revokeObjectURL(playing.preview);
        setProgress(100);
        toast.success("已用新片段替换原参考视频");
      } catch (error) { URL.revokeObjectURL(preview); setProgress(null); throw error; }
    }} />}
  </div>;
}