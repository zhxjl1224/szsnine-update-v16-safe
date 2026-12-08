import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { getVideoAccess } from "@/lib/video-access.functions";

export function AdminTaskDownload({ id }: { id: string }) {
  const access = useServerFn(getVideoAccess);
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      const { url } = await access({ data: { id } });
      const a = document.createElement("a");
      a.href = url; a.download = `szsnine-${id.slice(0, 8)}.mp4`; a.target = "_blank"; a.rel = "noreferrer";
      document.body.appendChild(a); a.click(); a.remove();
    } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };
  return <Button size="sm" variant="outline" onClick={go} disabled={busy} aria-label="下载视频">{busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Download className="h-3 w-3" />}</Button>;
}
