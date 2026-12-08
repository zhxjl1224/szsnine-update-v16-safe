import { describe, expect, it } from "vitest";
import { directedCanvasEdge, pendingCanvasReferences, upstreamPosition } from "./canvas-graph";

const left = { id: "left", x: 40, y: 100, type: "gen" as const };
const right = { id: "right", x: 600, y: 100, type: "gen" as const };
describe("canvas dependency order", () => {
  it("places a new upstream node to the left of the original", () => {
    expect(upstreamPosition(right)).toEqual({ x: 140, y: 100 });
    expect(directedCanvasEdge({ ...left, ...upstreamPosition(right) }, right)).toEqual({ from: "left", to: "right" });
  });
  it("uses left to right regardless of drag order", () => {
    expect(directedCanvasEdge(left, right)).toEqual({ from: "left", to: "right" });
    expect(directedCanvasEdge(right, left)).toEqual({ from: "left", to: "right" });
  });
  it("allows one upstream node to supply multiple downstream nodes", () => {
    expect(directedCanvasEdge(left, right)?.from).toBe("left");
    expect(directedCanvasEdge(left, { ...right, id: "other" })?.from).toBe("left");
  });
  it("holds generation until every connected result has a URL", () => {
    expect(pendingCanvasReferences([{ url: "" }, { url: "ready.png" }])).toBe(true);
    expect(pendingCanvasReferences([{ url: "ready.png" }])).toBe(false);
  });
});