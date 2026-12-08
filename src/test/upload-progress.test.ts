import { afterEach, expect, it, vi } from "vitest";
import { replaceUploadedMedia, uploadProgressFetch } from "@/lib/upload-progress";

afterEach(() => vi.unstubAllGlobals());

it("replaces only the selected video without increasing the reference count", () => {
  const files = [{ id: "old", name: "原视频.mp4" }, { id: "other", name: "另一个.mp4" }];
  const result = replaceUploadedMedia(files, "old", { id: "new", name: "新片段.mp4" });
  expect(result).toEqual([{ id: "new", name: "新片段.mp4" }, files[1]]);
  expect(files[0]?.id).toBe("old");
});

it("reports measured byte progress, preserves auth headers, and waits below 100 until acceptance", async () => {
  const progress = vi.fn();
  const headers: Record<string, string> = {};
  let xhr: FakeXHR | undefined;
  class FakeXHR {
    upload: { onprogress?: (event: { loaded: number; total: number; lengthComputable: boolean }) => void } = {};
    response = new TextEncoder().encode('{"id":"new"}').buffer;
    status = 200;
    statusText = "OK";
    onload?: () => void;
    open = vi.fn();
    setRequestHeader(key: string, value: string) { headers[key] = value; }
    getAllResponseHeaders() { return "content-type: application/json\r\nx-tss-serialized: true"; }
    send() { xhr = this; }
  }
  vi.stubGlobal("XMLHttpRequest", FakeXHR);
  const result = uploadProgressFetch(progress)("/upload", { method: "POST", headers: { Authorization: "Bearer test-token" }, body: new FormData() });
  xhr?.upload.onprogress?.({ loaded: 25, total: 100, lengthComputable: true });
  expect(progress).toHaveBeenLastCalledWith(25);
  xhr?.upload.onprogress?.({ loaded: 100, total: 100, lengthComputable: true });
  expect(progress).toHaveBeenLastCalledWith(99);
  expect(headers["authorization"]).toBe("Bearer test-token");
  xhr?.onload?.();
  const response = await result;
  expect(await response.json()).toEqual({ id: "new" });
  expect(response.headers.get("x-tss-serialized")).toBe("true");
});