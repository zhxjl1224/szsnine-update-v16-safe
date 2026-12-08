/** Preserve the model's exact supported durations, including nonconsecutive tiers. */
export function videoDurationOptions(durations: readonly number[]) {
  return [...new Set(durations.filter((value) => Number.isFinite(value) && value > 0))].sort((a, b) => a - b);
}

export function videoDurationAt(options: readonly number[], index: number) {
  return options[Math.max(0, Math.min(options.length - 1, Math.round(index)))];
}

export function videoDurationIndex(options: readonly number[], value: number) {
  const current = options.indexOf(value);
  if (current >= 0) return current;
  const defaultIndex = options.indexOf(5);
  return defaultIndex >= 0 ? defaultIndex : 0;
}