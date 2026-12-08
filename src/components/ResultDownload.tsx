import { useState } from "react";
import { toast } from "sonner";
import { useAiLabel } from "@/hooks/use-ai-label";
import { fetchImageBlob, saveImageBlob } from "@/lib/image-download";

/** Cross-origin files (e.g. Huawei OBS images) cannot be fetched without CORS, so hand them to the browser natively. */
export function isCrossOrigin(url: string) {
  try { return new URL(url, window.location.href).origin !== window.location.origin; } catch { return false; }
}
export function nativeDownload(url: string, name: string) {
  const a = document.createElement("a");
  a.href = url; a.download = name; a.target = "_blank"; a.rel = "noopener";
  document.body.appendChild(a); a.click(); a.remove();
}

/** Downloads a result, burning the "AI生成" label in first when the user's label switch is on. */
export function useResultDownload() {
  const pref = useAiLabel();
  const [busy, setBusy] = useState(false);
  const download = async (url: string, kind: "image" | "video", name: string) => {
    if (busy) return;
    if (kind === "video" && isCrossOrigin(url)) { nativeDownload(url, name); toast.success("已开始下载"); return; }
    setBusy(true);
    const id = toast.loading(pref?.enabled === false ? "正在下载…" : "正在添加 AI 标识并下载…");
    try {
      let blob: Blob;
      if (kind === "image") blob = await fetchImageBlob(url, name);
      else {
        const res = await fetch(url);
        if (!res.ok) throw new Error("下载失败");
        blob = await res.blob();
      }
      const { saveBlob, watermarkImage, labelBadge } = await import("@/lib/ai-watermark");
      if (pref?.enabled !== false) {
        if (kind === "image") blob = await watermarkImage(blob);
        else { const { overlayVideo } = await import("@/lib/video-preview"); blob = await overlayVideo(blob, await labelBadge()); }
      }
      if (kind === "image") {
        saveImageBlob(blob, name);
        toast.dismiss(id);
      } else {
        saveBlob(blob, name);
        toast.success("已开始下载", { id });
      }
    } catch (e) {
      toast.error((e as Error).message || "下载失败", { id });
    } finally { setBusy(false); }
  };
  return { download, busy };
}
