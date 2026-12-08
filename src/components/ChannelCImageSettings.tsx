import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CHANNEL_C_IMAGE_QUALITIES, channelCImageParams, type ChannelCImageQuality } from "@/lib/channel-c";

export function ChannelCImageSettings({ ratio, resolution, quality, onRatio, onResolution, onQuality, disabled = false }: {
  ratio: string; resolution: string; quality: ChannelCImageQuality;
  onRatio: (v: string) => void; onResolution: (v: string) => void; onQuality: (v: ChannelCImageQuality) => void; disabled?: boolean;
}) {
  const [custom, setCustom] = useState("");
  const [customOpen, setCustomOpen] = useState(false);
  const labels = { auto: "自动", low: "低", medium: "中", high: "高" };
  const apply = () => {
    try {
      channelCImageParams(custom, resolution, quality);
      onRatio(custom.trim().replace(/×/g, "x").replace(/：/g, ":").replace(/\s/g, "").toLowerCase());
    } catch (e) { toast.error((e as Error).message); }
  };
  return <div className="min-w-0 space-y-3">
    <div className="space-y-2"><Button variant="ghost" size="sm" className="h-7 gap-1 px-0" disabled={disabled} aria-expanded={customOpen} onClick={() => setCustomOpen((v) => !v)}><ChevronDown className={`h-4 w-4 transition-transform ${customOpen ? "rotate-180" : ""}`} />自定义比例或尺寸</Button>{customOpen && <div className="flex min-w-0 gap-2">
      <Input aria-label="自定义比例或尺寸" className="min-w-0" value={custom} maxLength={40} placeholder="16:9 或 1824x1024" disabled={disabled} onChange={(e) => setCustom(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); apply(); } }} />
      <Button variant="outline" className="shrink-0" disabled={disabled || !custom.trim()} onClick={apply}>应用</Button>
    </div>}</div>
    <div className="space-y-2"><Label>图片质量</Label><div className="flex flex-wrap gap-2" role="group" aria-label="图片质量">
      {CHANNEL_C_IMAGE_QUALITIES.map((v) => <Button key={v} size="sm" variant="outline" aria-pressed={v === quality} className={`h-9 min-w-[84px] px-4 ${v === quality ? "studio-selected" : ""}`} disabled={disabled} onClick={() => onQuality(v)}>{labels[v]}</Button>)}
    </div></div>
  </div>;
}