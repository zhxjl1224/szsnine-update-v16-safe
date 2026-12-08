import { cleanup, render } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useMobileNavSwipe } from "@/hooks/use-mobile-nav-swipe";

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });
function gesture(target: Element, type: string, x: number, y: number) {
  const event = new Event(type, { bubbles: true });
  Object.defineProperty(event, "touches", { value: { length: type === "touchend" ? 0 : 1, item: () => ({ clientX: x, clientY: y }) } });
  target.dispatchEvent(event);
}
function Fixture({ open }: { open: () => void }) {
  useMobileNavSwipe(false, open);
  return <div data-testid="surface"><input aria-label="input" /><button type="button">control</button></div>;
}
it("opens only on release and never during the touch that would dismiss the sheet", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  const open = vi.fn(); const view = render(<Fixture open={open} />);
  const surface = view.getByTestId("surface");
  gesture(surface, "touchstart", 250, 300); gesture(surface, "touchmove", 120, 310);
  expect(open).not.toHaveBeenCalled();
  gesture(surface, "touchend", 120, 310);
  expect(open).toHaveBeenCalledOnce();
});
it("ignores swipes on controls and vertical scrolling", () => {
  vi.stubGlobal("matchMedia", () => ({ matches: true }));
  const open = vi.fn(); const view = render(<Fixture open={open} />);
  for (const target of [view.getByRole("button"), view.getByRole("textbox")]) {
    gesture(target, "touchstart", 250, 300); gesture(target, "touchmove", 120, 310); gesture(target, "touchend", 120, 310);
  }
  const surface = view.getByTestId("surface");
  gesture(surface, "touchstart", 250, 300); gesture(surface, "touchmove", 230, 380); gesture(surface, "touchmove", 120, 380); gesture(surface, "touchend", 120, 380);
  expect(open).not.toHaveBeenCalled();
});