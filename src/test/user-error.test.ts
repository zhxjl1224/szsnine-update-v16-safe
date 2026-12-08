import { expect, it } from "vitest";
import { userErrorMessage } from "@/lib/user-error";

it("turns the reported base64 Zod error into a readable reason without code", () => {
  const raw = JSON.stringify([{ code: "too_big", maximum: 14000000, path: ["base64"] }]);
  const message = userErrorMessage(new Error(raw));
  expect(message).toBe("参考素材超过上传限制，请压缩文件后重试");
  expect(message).not.toContain("too_big");
  expect(message).not.toContain("14000000");
});

it("preserves a concrete upstream failure reason from nested JSON", () => {
  const raw = JSON.stringify({ error: { message: "参考视频不能超过 8 秒" } });
  expect(userErrorMessage(new Error(raw))).toBe("参考视频不能超过 8 秒");
});

it("explains an English upstream duration limit and preserves the exact seconds", () => {
  const message = userErrorMessage(new Error("Reference video duration must not exceed 8 seconds"));
  expect(message).toContain("时长不符合当前模型限制");
  expect(message).toContain("8 seconds");
});

it("explains an English image-width limit and preserves the exact pixels", () => {
  const message = userErrorMessage(new Error("Image width must not exceed 2048 pixels"));
  expect(message).toContain("图片分辨率不符合当前模型限制");
  expect(message).toContain("2048");
});

it("redacts credentials from an upstream reason", () => {
  const message = userErrorMessage(new Error("上传失败 Bearer abc.def-123"));
  expect(message).toBe("上传失败 Bearer [已隐藏]");
  expect(message).not.toContain("abc.def-123");
});

it("uses a useful network explanation instead of a browser exception", () => {
  expect(userErrorMessage(new TypeError("Failed to fetch"))).toContain("网络连接中断");
});
