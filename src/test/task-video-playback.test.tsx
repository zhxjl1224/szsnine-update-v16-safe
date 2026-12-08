import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { TaskVideo } from "@/components/TaskVideo";

const access = vi.hoisted(() => vi.fn());
vi.mock("@tanstack/react-start", () => ({ useServerFn: () => access }));
vi.mock("@/lib/video-access.functions", () => ({ getVideoAccess: {} }));
vi.mock("@/components/ResultDownload", () => ({ useResultDownload: () => ({ download: vi.fn(), busy: false }) }));

function renderVideo(props: { previewOnly: boolean; inlinePlayback?: boolean }, updatedAt?: number) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  if (updatedAt !== undefined) client.setQueryData(["video-access", "task-1"], { url: "https://media.example/old.mp4" }, { updatedAt });
  return render(<QueryClientProvider client={client}><TaskVideo id="task-1" {...props} /></QueryClientProvider>);
}

beforeEach(() => {
  access.mockResolvedValue({ url: "https://media.example/video.mp4" });
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue();
  vi.spyOn(HTMLVideoElement.prototype, "videoWidth", "get").mockReturnValue(1280);
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.clearAllMocks(); });

function decodedVideo(container: HTMLElement) {
  const video = container.querySelector("video");
  if (!video) throw new Error("Expected a video element");
  Object.defineProperty(video, "readyState", { configurable: true, value: 2 });
  fireEvent.loadedData(video);
  return video;
}

it("shows a decoded preview with no timeline until the canvas play button is pressed", async () => {
  const { container } = renderVideo({ previewOnly: true, inlinePlayback: true });
  await waitFor(() => expect(container.querySelector("video")).not.toBeNull());
  const video = decodedVideo(container);
  expect(video.controls).toBe(false);
  expect(video.autoplay).toBe(false);
  expect(video.playsInline).toBe(true);
  expect(screen.queryByRole("button", { name: "预览生成视频" })).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: "播放生成视频" }));
  expect(video.controls).toBe(true);
  expect(HTMLMediaElement.prototype.play).toHaveBeenCalledOnce();
  expect(video.currentTime).toBe(0);
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("keeps the existing click-to-preview behavior outside inline canvas playback", async () => {
  const { container } = renderVideo({ previewOnly: true });
  await waitFor(() => expect(container.querySelector("video")).not.toBeNull());
  decodedVideo(container);
  fireEvent.click(screen.getByRole("button", { name: "预览生成视频" }));
  expect(await screen.findByRole("dialog")).toBeTruthy();
});

it("renews a failed video address once and offers a manual retry if media remains unavailable", async () => {
  const { container } = renderVideo({ previewOnly: true, inlinePlayback: true });
  await waitFor(() => expect(container.querySelector("video")).not.toBeNull());
  const video = container.querySelector("video");
  if (!video) throw new Error("Expected video");
  const original = video.src;
  fireEvent.error(video);
  await waitFor(() => expect(access).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(video.src).not.toBe(original));
  fireEvent.error(video);
  expect(await screen.findByRole("button", { name: "重新加载" })).toBeTruthy();
  expect(access).toHaveBeenCalledTimes(2);
  fireEvent.click(screen.getByRole("button", { name: "重新加载" }));
  await waitFor(() => expect(access).toHaveBeenCalledTimes(3));
  await waitFor(() => expect(video.src).toContain("previewReload=2"));
  decodedVideo(container);
  expect(screen.getByRole("button", { name: "播放生成视频" })).toBeTruthy();
});

it("renews access on return from sleep after 20 minutes without automatically playing", async () => {
  const now = Date.now();
  const { container } = renderVideo({ previewOnly: true, inlinePlayback: true }, now);
  await waitFor(() => expect(container.querySelector("video")).not.toBeNull());
  decodedVideo(container);
  vi.spyOn(Date, "now").mockReturnValue(now + 31 * 60 * 1000);
  fireEvent(document, new Event("visibilitychange"));
  await waitFor(() => expect(access).toHaveBeenCalledOnce());
  await waitFor(() => expect(container.querySelector("video")?.src).toContain("video.mp4"));
  const video = decodedVideo(container);
  expect(video.controls).toBe(false);
  expect(video.autoplay).toBe(false);
});

const compat = vi.hoisted(() => vi.fn());
vi.mock("@/lib/task-video-compat", () => ({ compatiblePreview: compat }));
it("shows the play button immediately in the canvas instead of waiting for a decoded frame", async () => {
  const { container } = renderVideo({ previewOnly: true, inlinePlayback: true });
  await waitFor(() => expect(container.querySelector("video")).not.toBeNull());
  expect(screen.getByRole("button", { name: "播放生成视频" })).toBeTruthy();
  expect(screen.queryByText("视频加载失败，请重试")).toBeNull();
});

it("builds a playable copy when the renewed address is still rejected as an unsupported format", async () => {
  compat.mockResolvedValue("blob:converted");
  const { container } = renderVideo({ previewOnly: true, inlinePlayback: true });
  await waitFor(() => expect(container.querySelector("video")).not.toBeNull());
  const fail = () => { const v = container.querySelector("video")!; Object.defineProperty(v, "error", { configurable: true, value: { code: 4 } }); fireEvent.error(v); };
  fail();
  await waitFor(() => expect(access).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(container.querySelector("video")?.getAttribute("src")).toContain("previewReload=1"));
  fail();
  await waitFor(() => expect(compat).toHaveBeenCalledWith("task-1", "https://media.example/video.mp4", expect.any(Function)));
  await waitFor(() => expect(container.querySelector("video")?.getAttribute("src")).toContain("blob:converted"));
});

it("keeps the same video source when the canvas play button is pressed so playback is not aborted", async () => {
  const { container } = renderVideo({ previewOnly: true, inlinePlayback: true });
  await waitFor(() => expect(container.querySelector("video")).not.toBeNull());
  const video = decodedVideo(container);
  const before = video.getAttribute("src");
  fireEvent.click(screen.getByRole("button", { name: "播放生成视频" }));
  expect(video.getAttribute("src")).toBe(before);
  expect(video.controls).toBe(true);
});
