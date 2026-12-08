import { Film, Music2 } from "lucide-react";

export function ReferencePreview({ kind, name, preview, thumbnail, className }: { kind: string; name: string; preview: string; thumbnail?: string | undefined; className: string }) {
  if (kind === "audio") return <Music2 aria-label="音频" className={className} />;
  if (kind === "video" && !thumbnail) return <Film aria-label={`${name}视频预览不可用`} className={className} />;
  return <img src={kind === "video" ? thumbnail : preview} alt={`${name}预览`} className={className} />;
}