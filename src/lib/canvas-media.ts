export const AUDIO_WAVE_PX_PER_SECOND = 32;
export const AUDIO_WAVE_PLAYHEAD_X = 12;

export function formatMediaDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return "0:00";
  const whole = Math.floor(seconds);
  const hours = Math.floor(whole / 3600);
  const minutes = Math.floor((whole % 3600) / 60);
  const rest = String(whole % 60).padStart(2, "0");
  return hours > 0
    ? `${hours}:${String(minutes).padStart(2, "0")}:${rest}`
    : `${Math.floor(whole / 60)}:${rest}`;
}

export function mediaDimensionsText(width: number, height: number): string | null {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return null;
  return `${Math.round(width)}×${Math.round(height)}`;
}

export function audioTrackWidth(duration: number, viewportWidth: number): number {
  const viewport = Math.max(1, viewportWidth);
  if (!Number.isFinite(duration) || duration <= 0) return viewport;
  return Math.max(viewport, Math.ceil(duration * AUDIO_WAVE_PX_PER_SECOND));
}

export function audioTrackOffset(current: number, duration: number): number {
  const safeDuration = Number.isFinite(duration) && duration > 0 ? duration : 0;
  const safeCurrent = Number.isFinite(current) ? Math.min(Math.max(0, current), safeDuration) : 0;
  return AUDIO_WAVE_PLAYHEAD_X - safeCurrent * AUDIO_WAVE_PX_PER_SECOND;
}

export function audioWaveformPeaks(samples: Float32Array, count: number): number[] {
  const bars = Math.max(1, Math.floor(count));
  if (!samples.length) return Array<number>(bars).fill(0.12);
  const blockSize = samples.length / bars;
  return Array.from({ length: bars }, (_, index) => {
    const start = Math.floor(index * blockSize);
    const end = Math.min(samples.length, Math.max(start + 1, Math.floor((index + 1) * blockSize)));
    let peak = 0;
    for (let i = start; i < end; i += 1) peak = Math.max(peak, Math.abs(samples[i] ?? 0));
    return Math.max(0.12, Math.min(1, peak));
  });
}

export function fallbackAudioWaveformPeaks(count: number): number[] {
  return Array.from({ length: Math.max(1, Math.floor(count)) }, (_, index) => (
    0.18 + ((Math.sin(index * 1.73) + 1) / 2) * 0.42 + ((Math.sin(index * 0.37) + 1) / 2) * 0.22
  ));
}
