import { describe, expect, it, vi } from "vitest";
import { uploadMediaWithRetry } from "../lib/media-upload";

describe("reference upload recovery", () => {
  it("retries a disconnected upload once and returns its reference ID", async () => {
    vi.useFakeTimers();
    try {
      const upload = vi.fn().mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValueOnce({ id: "clip-reference" });
      const result = uploadMediaWithRetry(upload);
      await vi.runAllTimersAsync();
      await expect(result).resolves.toEqual({ id: "clip-reference" });
      expect(upload).toHaveBeenCalledTimes(2);
    } finally { vi.useRealTimers(); }
  });

  it("does not retry provider rejections", async () => {
    const upload = vi.fn().mockRejectedValue(new Error("素材格式不支持"));
    await expect(uploadMediaWithRetry(upload)).rejects.toThrow("素材格式不支持");
    expect(upload).toHaveBeenCalledTimes(1);
  });

  it("stops after two disconnected attempts", async () => {
    vi.useFakeTimers();
    try {
      const upload = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
      const result = expect(uploadMediaWithRetry(upload)).rejects.toThrow("上传连接中断");
      await vi.runAllTimersAsync();
      await result;
      expect(upload).toHaveBeenCalledTimes(2);
    } finally { vi.useRealTimers(); }
  });
});