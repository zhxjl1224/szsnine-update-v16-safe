import { describe, expect, it } from "vitest";
import { clipArguments, clipName } from "@/lib/video-clip";

describe("video clip export", () => {
  it("cuts the selected time range into a new file", () => {
    const args = clipArguments("original", "new.mp4", 2, 5);
    expect(args.slice(0, 6)).toEqual(["-ss", "2", "-i", "original", "-t", "3"]);
    expect(args.at(-1)).toBe("new.mp4");
    expect(clipName("original.mov", 2, 5)).toBe("original-片段-2.0-5.0.mp4");
  });
  it("discards source metadata and chapters instead of preserving parameters", () => {
    const args = clipArguments("source", "clip.mp4", 0, 4);
    expect(args[args.indexOf("-map_metadata") + 1]).toBe("-1");
    expect(args[args.indexOf("-map_chapters") + 1]).toBe("-1");
    expect(args).toContain("-sn");
    expect(args).toContain("-dn");
    expect(args[args.indexOf("-c:v") + 1]).toBe("libx264");
  });
  it("rejects empty reversed and invalid ranges", () => {
    for (const [start, end] of [[2, 2], [5, 2], [-1, 3], [0, Infinity], [NaN, 3]]) {
      expect(() => clipArguments("in", "out", start ?? 0, end ?? 0)).toThrow();
    }
  });
});