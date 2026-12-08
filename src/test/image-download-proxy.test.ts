// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ task: vi.fn(), guard: vi.fn(), signed: vi.fn(), config: vi.fn() }));
vi.mock("@/lib/obs-storage.server", () => ({ obsConfig: mocks.config, obsKey: (folder: string, path: string) => `${folder}/${path}`, obsPublicUrl: (key: string) => `https://obs.example/${key}` }));
vi.mock("@/lib/admin-guard.server", () => ({ assertAdminGuarded: mocks.guard }));
const query = () => ({ select: () => ({ eq: () => ({ maybeSingle: mocks.task }) }) });
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: mocks.task }) }) }), storage: { from: () => ({ createSignedUrl: mocks.signed }) } } }));
import { createImageDownloadTicket, imageDownloadName, parseDownloadTarget, serveImageDownload, streamImageAttachment } from "@/lib/image-download.server";
const user = "00000000-0000-4000-8000-000000000001";
const taskId = "00000000-0000-4000-8000-000000000002";
const path = `${user}/${taskId}/1.png`;
const url = `https://obs.example/image-results/${path}`;
const context = { userId: user, supabase: { from: query } };
const png = new Uint8Array([137,80,78,71,13,10,26,10,0,255,128,42]);
beforeEach(() => {
  vi.clearAllMocks(); vi.stubEnv("VIDEO_ACCESS_SECRET", "test-image-download-secret"); vi.stubEnv("SUPABASE_URL", "https://cloud.example");
  mocks.config.mockReturnValue({ publicBase: "https://obs.example" });
  mocks.task.mockResolvedValue({ data: { id: taskId, user_id: user, images: [path], status: "completed", created_at: new Date().toISOString() }, error: null });
  mocks.guard.mockResolvedValue(undefined); mocks.signed.mockResolvedValue({ data: { signedUrl: `https://cloud.example/storage/v1/object/sign/image-results/${path}?token=temporary` } });
});
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
describe("secure same-origin image proxy", () => {
  it("accepts only configured OBS generated-image paths", () => {
    expect(parseDownloadTarget(url, "https://obs.example", "https://cloud.example")).toEqual({ path, store: "obs" });
    for (const bad of ["http://127.0.0.1/private.png", "http://169.254.169.254/latest/meta-data", url.replace("obs.example", "obs.example.evil.test"), url.replace("image-results", "video-cache"), "https://user:pass@obs.example/image-results/" + path]) {
      expect(() => parseDownloadTarget(bad, "https://obs.example", "https://cloud.example")).toThrow();
    }
  });
  it("recognizes cloud storage and an OBS domain with a base path", () => {
    expect(parseDownloadTarget(`https://cloud.example/storage/v1/object/sign/image-results/${path}?token=old`, null, "https://cloud.example")).toEqual({ path, store: "cloud" });
    expect(parseDownloadTarget(`https://obs.example/media/image-results/${path}`, "https://obs.example/media", "https://cloud.example")).toEqual({ path, store: "obs" });
  });
  it("returns exact original binary bytes with attachment and correct image type", async () => {
    const fetcher = vi.fn().mockResolvedValue(new Response(png, { headers: { "content-type": "image/png", "content-encoding": "gzip", "content-length": "999" } }));
    const response = await streamImageAttachment(url, "生成图片.png", path, undefined, fetcher);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(png);
    expect(response.headers.get("content-type")).toBe("image/png");
    expect(response.headers.get("content-disposition")).toContain("attachment;");
    expect(response.headers.get("content-disposition")).toContain(encodeURIComponent("生成图片.png"));
    expect(response.headers.has("content-encoding")).toBe(false); expect(response.headers.has("content-length")).toBe(false);
    expect(fetcher).toHaveBeenCalledWith(url, expect.objectContaining({ redirect: "error" }));
  });
  it("streams multiple chunks without collecting the image into a server buffer", async () => {
    const stream = new ReadableStream<Uint8Array>({ start(c) { c.enqueue(png.slice(0,8)); c.enqueue(png.slice(8)); c.close(); } });
    const response = await streamImageAttachment(url, "image.png", path, undefined, vi.fn().mockResolvedValue(new Response(stream, { headers: { "content-type": "application/octet-stream" } })));
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(png); expect(response.headers.get("content-type")).toBe("image/png");
  });
  it("rejects error responses, empty files and JSON instead of saving them as PNG", async () => {
    for (const upstream of [new Response("error", { status: 403 }), new Response(new Uint8Array()), Response.json({ error: "bad" })]) {
      const response = await streamImageAttachment(url, "image.png", path, undefined, vi.fn().mockResolvedValue(upstream)); expect(response.status).toBe(502);
    }
  });
  it("rejects a oversized image before delivering an attachment", async () => {
    const response = await streamImageAttachment(url, "image.png", path, undefined, vi.fn().mockResolvedValue(new Response(png, { headers: { "content-length": String(129 * 1024 * 1024) } })));
    expect(response.status).toBe(413); expect(response.headers.has("content-disposition")).toBe(false);
  });
  it("rejects unsigned arbitrary-URL requests without fetching any target", async () => {
    const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
    expect((await serveImageDownload(new Request("http://localhost/api/public/download?url=http://127.0.0.1"))).status).toBe(403);
    expect(fetcher).not.toHaveBeenCalled(); expect(mocks.task).not.toHaveBeenCalled();
  });
  it("issues a ticket only for an owned completed task and proxies it without redirection", async () => {
    const ticket = await createImageDownloadTicket(context, { url, name: "图片.png" });
    expect(ticket.url.startsWith("/api/public/download?")).toBe(true);
    const fetcher = vi.fn().mockResolvedValue(new Response(png, { headers: { "content-type": "image/png" } })); vi.stubGlobal("fetch", fetcher);
    const response = await serveImageDownload(new Request(`http://localhost${ticket.url}`)); expect(response.status).toBe(200);
    expect(response.headers.has("location")).toBe(false); expect(new Uint8Array(await response.arrayBuffer())).toEqual(png);
    expect(fetcher).toHaveBeenCalledWith(url, expect.anything());
  });
  it("rejects altered filenames, paths, backend or expiration on signed downloads", async () => {
    const ticket = await createImageDownloadTicket(context, { url, name: "图片.png" });
    const fetcher = vi.fn(); vi.stubGlobal("fetch", fetcher);
    for (const [key,value] of [["name","different.png"],["path",path.replace("1.png","2.png")],["store","cloud"],["expires","0"]]) {
      const requestUrl = new URL(ticket.url,"http://localhost"); if (key && value) requestUrl.searchParams.set(key,value);
      expect((await serveImageDownload(new Request(requestUrl))).status).toBe(403);
    }
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("rechecks task retention when a previously valid ticket is used", async () => {
    const ticket = await createImageDownloadTicket(context, { url, name: "image.png" });
    mocks.task.mockResolvedValue({ data: { images: [path], status: "completed", created_at: new Date(Date.now() - 49 * 3600_000).toISOString() } });
    expect((await serveImageDownload(new Request(`http://localhost${ticket.url}`))).status).toBe(404);
  });
  it("refuses another user's task unless the existing admin guard permits it", async () => {
    const other = { userId: "other", supabase: { from: query } }; mocks.guard.mockRejectedValue(new Error("无权限"));
    await expect(createImageDownloadTicket(other, { url, name: "image.png" })).rejects.toThrow("无权限");
    mocks.guard.mockResolvedValue(undefined); expect((await createImageDownloadTicket(other, { url, name: "image.png" })).url).toContain("signature=");
  });
  it("refuses a URL not present in the saved task's image list", async () => {
    mocks.task.mockResolvedValue({ data: { id: taskId, user_id: user, images: [], status: "completed", created_at: new Date().toISOString() } });
    await expect(createImageDownloadTicket(context, { url, name: "image.png" })).rejects.toThrow("图片暂不可下载");
  });
  it("refreshes cloud storage URLs server-side without using the browser's expired token", async () => {
    const ticket = await createImageDownloadTicket(context, { url: `https://cloud.example/storage/v1/object/sign/image-results/${path}?token=expired`, name: "image.png" });
    const fetcher = vi.fn().mockResolvedValue(new Response(png, { headers: { "content-type": "image/png" } })); vi.stubGlobal("fetch", fetcher);
    expect((await serveImageDownload(new Request(`http://localhost${ticket.url}`))).status).toBe(200);
    expect(mocks.signed).toHaveBeenCalledWith(path,60); expect(fetcher.mock.calls[0]?.[0]).not.toContain("expired");
  });
  it("sanitizes response filenames without changing the image extension", () => {
    expect(imageDownloadName('bad\r\n"/name.exe',path)).toBe("bad____name.png");
  });
});