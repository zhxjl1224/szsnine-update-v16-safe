import { describe, expect, it } from "vitest";
import { navSwipeIntent } from "@/lib/mobile-nav-swipe";

const start = { x: 250, y: 400 };
describe("mobile navigation swipe", () => {
  it("opens on a deliberate left swipe", () => {
    expect(navSwipeIntent(start, { x: 150, y: 410 })).toBe("open");
  });
  it("ignores a short accidental swipe", () => {
    expect(navSwipeIntent(start, { x: 180, y: 410 })).toBe("pending");
  });
  it("does not open after a diagonal page scroll", () => {
    expect(navSwipeIntent(start, { x: 130, y: 430 })).toBe("cancel");
  });
  it("does not open for normal vertical scrolling", () => {
    expect(navSwipeIntent(start, { x: 240, y: 440 })).toBe("cancel");
  });
  it("does not open for right swipes or taps", () => {
    expect(navSwipeIntent(start, { x: 280, y: 400 })).toBe("cancel");
    expect(navSwipeIntent(start, { x: 247, y: 402 })).toBe("pending");
  });
});