export function clipName(name: string, start: number, end: number): string {
  return `${name.replace(/\.[^.]+$/, "")}-片段-${start.toFixed(1)}-${end.toFixed(1)}.mp4`;
}

export function clipArguments(input: string, output: string, start: number, end: number): string[] {
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start) throw new Error("请选择有效的起止时间");
  return ["-ss", String(start), "-i", input, "-t", String(end - start), "-map", "0:v:0", "-map", "0:a:0?", "-map_metadata", "-1", "-map_chapters", "-1", "-sn", "-dn", "-vf", "scale=trunc(iw/2)*2:trunc(ih/2)*2,setsar=1", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "23", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "128k", "-movflags", "+faststart", output];
}