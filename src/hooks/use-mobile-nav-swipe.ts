import { useEffect } from "react";
import { navSwipeIntent, type SwipePoint } from "@/lib/mobile-nav-swipe";

export function useMobileNavSwipe(open: boolean, onOpen: () => void) {
  useEffect(() => {
    let start: SwipePoint | null = null;
    let last: SwipePoint | null = null;
    const reset = () => { start = null; last = null; };
    const begin = (event: TouchEvent) => {
      reset();
      if (open || !window.matchMedia("(max-width: 639px)").matches || event.touches.length !== 1) return;
      const touch = event.touches.item(0);
      const target = event.target;
      if (!touch || !(target instanceof Element)) return;
      // Preserve browser edge navigation, canvas gestures and media controls.
      if (touch.clientX < 24 || touch.clientX > window.innerWidth - 24 || target.closest('.canvas-stage, [role="dialog"], [role="listbox"], input, textarea, select, button, a, [contenteditable="true"], video, audio, [data-swipe-ignore]')) return;
      for (let element: Element | null = target; element && element !== document.body; element = element.parentElement) {
        const style = window.getComputedStyle(element);
        if (/auto|scroll/.test(style.overflowX) && element.scrollWidth > element.clientWidth) return;
      }
      start = { x: touch.clientX, y: touch.clientY };
      last = start;
    };
    const move = (event: TouchEvent) => {
      if (!start) return;
      const touch = event.touches.item(0);
      if (event.touches.length !== 1 || !touch) { reset(); return; }
      last = { x: touch.clientX, y: touch.clientY };
      const intent = navSwipeIntent(start, last);
      if (intent === "cancel") reset();
    };
    const finish = () => {
      const shouldOpen = start && last && navSwipeIntent(start, last) === "open";
      reset();
      // Open only after release, so the initiating touch cannot dismiss the sheet.
      if (shouldOpen) onOpen();
    };
    document.addEventListener("touchstart", begin, { passive: true });
    document.addEventListener("touchmove", move, { passive: true });
    document.addEventListener("touchend", finish, { passive: true });
    document.addEventListener("touchcancel", reset, { passive: true });
    return () => {
      document.removeEventListener("touchstart", begin);
      document.removeEventListener("touchmove", move);
      document.removeEventListener("touchend", finish);
      document.removeEventListener("touchcancel", reset);
    };
  }, [open, onOpen]);
}