import { Slider } from "@/components/ui/slider";
import { videoDurationAt, videoDurationIndex, videoDurationOptions } from "@/lib/video-duration";

export function VideoDuration({ durations, value, onChange, disabled = false }: {
  durations: readonly number[];
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
}) {
  const options = videoDurationOptions(durations);
  const index = videoDurationIndex(options, value);
  const selected = options[index];
  const first = options[0];
  const last = options[options.length - 1];
  return <div className="video-duration min-w-0 space-y-2">
    <div className="flex items-center justify-between gap-3 text-sm font-medium">
      <span>视频时长</span>
      <output className="tabular-nums">{selected === undefined ? "—" : `${selected} 秒`}</output>
    </div>
    <Slider
      className="video-duration-slider h-10 px-2"
      min={0} max={Math.max(1, options.length - 1)} step={1} value={[index]}
      disabled={disabled || options.length < 2}
      aria-label="视频时长" aria-valuetext={selected === undefined ? "时长待公布" : `${selected} 秒`}
      onValueChange={(values) => {
        const nextIndex = values[0];
        if (nextIndex === undefined) return;
        const next = videoDurationAt(options, nextIndex);
        if (next !== undefined) onChange(next);
      }}
    />
    <div className="flex justify-between gap-2 text-xs opacity-60 tabular-nums">
      {first === undefined ? <span>时长待公布</span> : first === last ? <span>固定 {first} 秒</span> : <><span>{first} 秒</span><span>{last} 秒</span></>}
    </div>
  </div>;
}