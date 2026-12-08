import { describe, expect, it } from "vitest";
import { sanitizeUpstream } from "@/lib/qora.server";

describe("sanitizeUpstream", () => {
  it("removes upstream URLs and brand names from error messages", () => {
    expect(sanitizeUpstream("Qora balance insufficient, see https://qorastudio.cn/topup")).toBe("服务 balance insufficient, see");
    expect(sanitizeUpstream("qorastudio error")).toBe("服务 error");
  });
  it("falls back to a generic message when nothing remains", () => {
    expect(sanitizeUpstream("qorastudio.cn")).toBe("服务返回错误");
  });
  it("keeps ordinary messages intact", () => {
    expect(sanitizeUpstream("生成失败，请重试")).toBe("生成失败，请重试");
  });
  it("filters channel B provider names and URLs", () => {
    expect(sanitizeUpstream("onioncreate error https://ai.onioncreate.xyz/v1/videos")).toBe("服务 error");
  });
});
