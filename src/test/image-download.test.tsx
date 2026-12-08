import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { fetchImageBlob, saveImageBlob } from "@/lib/image-download";
import { useResultDownload } from "@/components/ResultDownload";

const notices = vi.hoisted(() => ({ loading: vi.fn(() => "download"), error: vi.fn(), success: vi.fn(), dismiss: vi.fn() }));
const access = vi.hoisted(() => vi.fn());
vi.mock("@/lib/image-download-access.functions", () => ({ getImageDownloadAccess: access }));
vi.mock("sonner", () => ({ toast: notices }));
vi.mock("@/hooks/use-ai-label", () => ({ useAiLabel: () => ({ enabled: false }) }));

beforeEach(() => { vi.clearAllMocks(); access.mockResolvedValue({ url: "/api/public/download?ticket=test" }); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

it("requests the same-origin server proxy and saves bytes without remote browser fetch or navigation", async () => {
  vi.useFakeTimers();
  const blob = new Blob([new Uint8Array([137, 80, 78, 71])], { type: "image/png" });
  const fetcher = vi.fn().mockResolvedValue({ ok: true, blob: async () => blob });
  vi.stubGlobal("fetch", fetcher);
  const create = vi.fn(() => "blob:local-image");
  const revoke = vi.fn();
  vi.stubGlobal("URL", class extends URL { static override createObjectURL = create; static override revokeObjectURL = revoke; });
  const open = vi.spyOn(window, "open").mockImplementation(() => null);
  let downloaded = "", href = "", hidden = false, attached = false, target = "";
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (this: HTMLAnchorElement) {
    downloaded = this.download; href = this.href; hidden = Boolean(this.hidden); attached = this.isConnected; target = this.target;
  });
  const { result } = renderHook(() => useResultDownload());
  await act(async () => { await result.current.download("https://obs.example/result.png", "image", "图片名.png"); });
  expect(access).toHaveBeenCalledWith({ data: { url: "https://obs.example/result.png", name: "图片名.png" } });
  expect(fetcher).toHaveBeenCalledWith("/api/public/download?ticket=test", { credentials: "same-origin" });
  expect(fetcher).not.toHaveBeenCalledWith("https://obs.example/result.png");
  expect(create).toHaveBeenCalledWith(blob);
  expect({ downloaded, href, hidden, attached, target }).toEqual({ downloaded: "图片名.png", href: "blob:local-image", hidden: true, attached: true, target: "" });
  expect(document.querySelector('a[download]')).toBeNull();
  expect(open).not.toHaveBeenCalled();
  expect(notices.success).not.toHaveBeenCalled();
  expect(result.current.busy).toBe(false);
  vi.advanceTimersByTime(60_000);
  expect(revoke).toHaveBeenCalledWith("blob:local-image");
});

it("reports a blocked fetch without opening a page, saving a file or claiming success", async () => {
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
  const open = vi.spyOn(window, "open").mockImplementation(() => null);
  const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
  const { result } = renderHook(() => useResultDownload());
  await act(async () => { await result.current.download("https://obs.example/result.png", "image", "图片名.png"); });
  expect(notices.error).toHaveBeenCalledWith("图片下载中断，请稍后重试", { id: "download" });
  expect(notices.success).not.toHaveBeenCalled();
  expect(open).not.toHaveBeenCalled();
  expect(click).not.toHaveBeenCalled();
  expect(result.current.busy).toBe(false);
});

it("rejects HTTP errors rather than downloading an error document", async () => {
  const read = vi.fn();
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 403, blob: read }));
  await expect(fetchImageBlob("https://obs.example/result.png")).rejects.toThrow("HTTP 403");
  expect(read).not.toHaveBeenCalled();
});

it("rejects empty files", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, blob: async () => new Blob([]) }));
  await expect(fetchImageBlob("https://obs.example/result.png")).rejects.toThrow("图片文件为空");
});

it("keeps local canvas image blobs local without issuing a server ticket", async () => {
  const blob = new Blob(["local"], { type: "image/png" });
  const fetcher = vi.fn().mockResolvedValue({ ok: true, blob: async () => blob }); vi.stubGlobal("fetch", fetcher);
  expect(await fetchImageBlob("blob:http://localhost/local")).toBe(blob);
  expect(access).not.toHaveBeenCalled();
  expect(fetcher).toHaveBeenCalledWith("blob:http://localhost/local", { credentials: "same-origin" });
});

it("does not fetch any image if download authorization fails", async () => {
  access.mockRejectedValue(new Error("图片暂不可下载")); const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
  await expect(fetchImageBlob("https://obs.example/result.png")).rejects.toThrow("图片暂不可下载"); expect(fetcher).not.toHaveBeenCalled();
});

it("removes the temporary anchor and releases its URL even if clicking fails", () => {
  vi.useFakeTimers();
  const revoke = vi.fn();
  vi.stubGlobal("URL", class extends URL { static override createObjectURL = () => "blob:failed-click"; static override revokeObjectURL = revoke; });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => { throw new Error("click failed"); });
  expect(() => saveImageBlob(new Blob(["image"]), "图片名.png")).toThrow("click failed");
  expect(document.querySelector('a[download]')).toBeNull();
  vi.advanceTimersByTime(60_000);
  expect(revoke).toHaveBeenCalledWith("blob:failed-click");
});