import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useTaskClock } from "@/hooks/use-task-clock";
import { taskDurationSeconds } from "@/lib/task-retention";
afterEach(() => { cleanup(); vi.useRealTimers(); });
it("ticks a processing image every second and freezes completed duration", () => {
  vi.useFakeTimers(); vi.setSystemTime(new Date("2026-11-22T12:00:00Z"));
  const start = "2026-11-22T11:59:30Z", finish = "2026-11-22T12:00:00Z";
  const { result } = renderHook(() => useTaskClock(true));
  expect(taskDurationSeconds(start, finish, "processing", result.current)).toBe(30);
  act(() => vi.advanceTimersByTime(1000));
  expect(taskDurationSeconds(start, finish, "processing", result.current)).toBe(31);
  expect(taskDurationSeconds(start, finish, "completed", result.current)).toBe(30);
});