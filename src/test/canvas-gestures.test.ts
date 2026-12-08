import { expect, it } from "vitest";
import { pinchView } from "@/lib/canvas-gestures";

it("two fingers zoom around their midpoint without moving the world point", () => {
  expect(pinchView({ x: 0, y: 0, scale: 1 }, [{ x: 50, y: 100 }, { x: 150, y: 100 }], [{ x: 0, y: 100 }, { x: 200, y: 100 }])).toEqual({ x: -100, y: -100, scale: 2 });
});
it("two fingers can pan at the same scale", () => {
  expect(pinchView({ x: 10, y: 20, scale: 1 }, [{ x: 0, y: 0 }, { x: 100, y: 0 }], [{ x: 30, y: 40 }, { x: 130, y: 40 }])).toEqual({ x: 40, y: 60, scale: 1 });
});
it("pinch in shrinks the canvas", () => {
  expect(pinchView({ x: 0, y: 0, scale: 1 }, [{ x: 0, y: 0 }, { x: 100, y: 0 }], [{ x: 25, y: 0 }, { x: 75, y: 0 }]).scale).toBe(0.5);
});