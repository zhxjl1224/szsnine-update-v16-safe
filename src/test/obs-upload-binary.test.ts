import { describe, it, expect, vi, beforeEach } from "vitest";
import { obsUpload, obsContentType } from "@/lib/obs-storage.server";
import { sniffImageType } from "@/lib/image.server";

beforeEach(() => {
  Object.assign(process.env, { OBS_ACCESS_KEY_ID: "AK", OBS_SECRET_ACCESS_KEY: "SK", OBS_ENDPOINT: "obs.ap-southeast-1.myhuaweicloud.com", OBS_BUCKET: "b", OBS_PUBLIC_BASE_URL: "https://x" });
});

describe("OBS upload keeps media intact", () => {
  it("sends exact binary bytes with real type, inline, no gzip", async () => {
    const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x00, 0xff, 0x80, 0xfe]);
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("", { status: 200 }));
    expect(await obsUpload("image-results/u/1.png", bytes, "application/json")).toBe(true);
    const [url, init] = spy.mock.calls[0] as [string, RequestInit];
    const h = init.headers as Record<string, string>;
    expect(url).toContain("/image-results/u/1.png");
    expect(init.method).toBe("PUT");
    expect(h["Content-Type"]).toBe("image/png");
    expect(h["Content-Disposition"]).toBe("inline");
    expect(Object.keys(h).some((k) => k.toLowerCase() === "content-encoding")).toBe(false);
    expect(Array.from(init.body as Uint8Array)).toEqual(Array.from(bytes));
    spy.mockRestore();
  });
  it("streams videos with a known size", async () => {
    const spy = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("", { status: 200 }));
    const stream = new ReadableStream<Uint8Array>({ start(c) { c.enqueue(new Uint8Array(10)); c.close(); } });
    expect(await obsUpload("video-cache/a.mp4", stream, "video/mp4", 10)).toBe(true);
    const init = spy.mock.calls[0]![1] as RequestInit & { duplex?: string };
    expect((init.headers as Record<string, string>)["Content-Type"]).toBe("video/mp4");
    expect(init.body).toBeInstanceOf(ReadableStream);
    expect(init.duplex).toBe("half");
    spy.mockRestore();
  });
  it("types by extension and sniffs jpeg", () => {
    expect(obsContentType("x/a.jpg")).toBe("image/jpeg");
    expect(obsContentType("x/a.mp4", "application/json")).toBe("video/mp4");
    expect(sniffImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
  });
});
