import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { ChannelCImageSettings } from "@/components/ChannelCImageSettings";
import { type ChannelCImageQuality } from "@/lib/channel-c";

export function ImageSettings({ ratios, resolutions, ratio, resolution, quality, onRatio, onResolution, onQuality, channelC, disabled = false }: {
  ratios: string[]; resolutions: string[]; ratio: string; resolution: string; quality: ChannelCImageQuality;
  onRatio: (value: string) => void; onResolution: (value: string) => void; onQuality: (value: ChannelCImageQuality) => void;
  channelC: boolean; disabled?: boolean;
}) {
  return <div className="min-w-0 space-y-4">
    <div className="space-y-2"><Label>清晰度</Label><div className="flex flex-wrap gap-2" role="group" aria-label="清晰度">
      {resolutions.map((value) => <Button key={value} size="sm" variant="outline" className={`h-9 min-w-[88px] px-4 ${value === resolution ? "studio-selected" : ""}`} aria-pressed={value === resolution} disabled={disabled} onClick={() => onResolution(value)}>{value}</Button>)}
    </div></div>
    <div className="space-y-2"><Label>画面比例</Label><div className="flex flex-wrap gap-2" role="group" aria-label="画面比例">
      {ratios.map((value) => <Button key={value} size="sm" variant="outline" className={`h-9 min-w-[76px] px-3 ${value === ratio ? "studio-selected" : ""}`} aria-pressed={value === ratio} disabled={disabled} onClick={() => onRatio(value)}>{value}</Button>)}
    </div></div>
    {channelC && <ChannelCImageSettings ratio={ratio} resolution={resolution} quality={quality} onRatio={onRatio} onResolution={onResolution} onQuality={onQuality} disabled={disabled} />}
  </div>;
}