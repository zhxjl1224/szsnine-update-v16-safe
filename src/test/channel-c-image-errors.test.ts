import { afterEach, expect, it, vi } from "vitest";
import { channelC } from "@/lib/channel-c.server";

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it("preserves upstream custom-size errors and redacts credentials", async () => {
  vi.stubEnv("YINGMAN_API_KEY", "test-only-key");
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: { message: "yingman: size 5000x3000 invalid; api_key=private-value" } }), { status: 400 })));
  await expect(channelC("/v1/images/generations")).rejects.toThrow("yingman: size 5000x3000 invalid; api_key=[已隐藏]");
});