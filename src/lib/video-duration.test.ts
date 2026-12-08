import { describe, expect, it } from "vitest";
import { videoDurationAt, videoDurationIndex, videoDurationOptions } from "./video-duration";

describe("model-driven video duration", () => {
  it("respects a model's minimum rather than allowing shorter durations", () => {
    const options = videoDurationOptions([4, 5, 6]);
    expect(videoDurationAt(options, -1)).toBe(4);
  });
  it("uses a model maximum above 30 seconds without a fixed cap", () => {
    const options = videoDurationOptions([5, 15, 45]);
    expect(videoDurationAt(options, 99)).toBe(45);
  });
  it("never introduces intermediate unsupported seconds", () => {
    const options = videoDurationOptions([15, 5, 10, 10]);
    expect(options).toEqual([5, 10, 15]);
    expect(videoDurationAt(options, 1)).toBe(10);
  });
  it("keeps fixed-duration models fixed", () => {
    expect(videoDurationAt(videoDurationOptions([8]), 20)).toBe(8);
  });
  it("resolves a stale selection to an allowed default on model switch", () => {
    expect(videoDurationIndex([4, 5, 6], 45)).toBe(1);
    expect(videoDurationIndex([8, 12], 5)).toBe(0);
    expect(videoDurationIndex([8, 12], 12)).toBe(1);
  });
  it("leaves missing capabilities empty instead of inventing a duration", () => {
    expect(videoDurationOptions([])).toEqual([]);
    expect(videoDurationAt([], 0)).toBeUndefined();
  });
});