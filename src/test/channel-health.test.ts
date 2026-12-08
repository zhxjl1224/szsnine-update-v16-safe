import { describe, expect, it, vi } from "vitest";
import { probeChannel, requireChannelHealthAdmin, isChannelABalance } from "../lib/channel-health";

const valid = (body: any) => typeof body?.balance === "number";
const redact = (value: string) => value.replace(/sensitive-value/g, "[已隐藏]");
describe("channel health", () => {
  it("denies ordinary users", () => { expect(() => requireChannelHealthAdmin(false, null)).toThrow("无权限"); });
  it("denies failed role reads", () => { expect(() => requireChannelHealthAdmin(true, new Error())).toThrow("无权限"); });
  it("permits verified administrators", () => { expect(() => requireChannelHealthAdmin(true, null)).not.toThrow(); });
  it("verifies a successful read without submitting tasks", async () => {
    const request = vi.fn(async () => Response.json({ balance: 97 }));
    const result = await probeChannel("D", "Muse", request, valid, redact);
    expect(result.connected).toBe(true); expect(result.httpStatus).toBe(200); expect(request).toHaveBeenCalledTimes(1);
  });
  it("reports independent provider failures and redacts sensitive content", async () => {
    const result = await probeChannel("B", "渠道B", async () => Response.json({ error: { message: "无效密钥 sensitive-value" } }, { status: 401 }), valid, redact);
    expect(result.connected).toBe(false); expect(result.httpStatus).toBe(401); expect(result.reason).toBe("无效密钥 [已隐藏]");
  });
  it("rejects failure inside a successful HTTP response", async () => {
    expect((await probeChannel("C", "渠道C", async () => Response.json({ success: false, message: "余额不足" }), valid, redact)).reason).toBe("余额不足");
  });
  it("does not confirm malformed or unexpected responses", async () => {
    expect((await probeChannel("D", "Muse", async () => new Response("<html>"), valid, redact)).connected).toBe(false);
  });
  it("handles timeouts", async () => {
    expect((await probeChannel("D", "Muse", async () => { throw new DOMException("timeout", "TimeoutError"); }, valid, redact)).reason).toBe("连接超时，请稍后重新检测");
  });
  it("accepts only the documented channel A balance shape", () => {
    expect(isChannelABalance({ data: { balance_credits: 120 } })).toBe(true);
    expect(isChannelABalance({ data: { balance_credits: "88.5" } })).toBe(true);
    expect(isChannelABalance({ data: {} })).toBe(false);
    expect(isChannelABalance({ data: { balance_credits: "abc" } })).toBe(false);
    expect(isChannelABalance(null)).toBe(false);
  });
  it("confirms channel A when upstream returns a balance", async () => {
    const result = await probeChannel("A", "渠道A", async () => Response.json({ data: { balance_credits: 120 } }), isChannelABalance, redact);
    expect(result.channel).toBe("A"); expect(result.connected).toBe(true); expect(result.httpStatus).toBe(200);
  });
  it("reports channel A failure without exposing the key", async () => {
    const result = await probeChannel("A", "渠道A", async () => Response.json({ error: { message: "无效密钥 sensitive-value" } }, { status: 401 }), isChannelABalance, redact);
    expect(result.connected).toBe(false); expect(result.httpStatus).toBe(401); expect(result.reason).toBe("无效密钥 [已隐藏]");
  });
});