import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useUploadProgress } from "@/lib/use-upload-progress";

afterEach(() => vi.useRealTimers());

describe.each(["image", "video", "audio"])("%s upload lifecycle", (kind) => {
  function completedUpload() {
    const files = [{ id: "first" }, { id: "second" }];
    const hook = renderHook(({ files, scope }) => useUploadProgress(files, scope), {
      initialProps: { files: [] as { id: string }[], scope: `${kind}:references` },
    });
    act(() => { hook.result.current.setBusy(true); hook.result.current.setProgress(42); });
    hook.rerender({ files, scope: `${kind}:references` });
    expect(hook.result.current.progress).toBe(42);
    act(() => { hook.result.current.setProgress(100); hook.result.current.setBusy(false); });
    expect(hook.result.current.progress).toBe(100);
    return { hook, files };
  }

  it("clears completion when a reference is deleted, even with another remaining", () => {
    const { hook, files } = completedUpload();
    hook.rerender({ files: files.slice(1), scope: `${kind}:references` });
    expect(hook.result.current.progress).toBeNull();
    hook.rerender({ files: [], scope: `${kind}:references` });
    expect(hook.result.current.progress).toBeNull();
  });

  it("automatically hides successful completion without deleting the uploaded files", () => {
    vi.useFakeTimers();
    const { hook, files } = completedUpload();
    act(() => vi.advanceTimersByTime(600));
    expect(hook.result.current.progress).toBeNull();
    expect(files).toHaveLength(2);
  });

  it("does not let the previous completion timer clear a new upload", () => {
    vi.useFakeTimers();
    const { hook } = completedUpload();
    act(() => vi.advanceTimersByTime(300));
    act(() => { hook.result.current.setBusy(true); hook.result.current.setProgress(25); });
    act(() => vi.advanceTimersByTime(600));
    expect(hook.result.current.progress).toBe(25);
  });

  it("does not restore 100% after switching to text and back", () => {
    const { hook } = completedUpload();
    hook.rerender({ files: [], scope: `${kind}:text` });
    expect(hook.result.current.progress).toBeNull();
    hook.rerender({ files: [], scope: `${kind}:references` });
    expect(hook.result.current.progress).toBeNull();
  });

  it("clears completion when switching model or channel", () => {
    const { hook, files } = completedUpload();
    hook.rerender({ files, scope: `${kind}:other-model-channel` });
    expect(hook.result.current.progress).toBeNull();
  });
});