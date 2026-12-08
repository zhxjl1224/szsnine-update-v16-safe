import { expect, it } from "vitest";
import { promptText, qoraPrompt } from "@/lib/reference-mentions";

it("maps filename chips to the actual ordered upstream assets while retaining visible names", () => {
  const doc = { type: "doc", content: [{ type: "paragraph", content: [
    { type: "text", text: "按 @普通文字 " },
    { type: "reference", attrs: { id: "second", name: "同名.png" } },
    { type: "reference", attrs: { id: "first", name: "同名.png" } },
    { type: "reference", attrs: { id: "video", name: "片段.mp4" } },
    { type: "reference", attrs: { id: "audio", name: "声音.wav" } },
  ] }] };
  expect(qoraPrompt(doc, [{ id: "first", role: "reference_image" }, { id: "second", role: "reference_image" }, { id: "video", role: "reference_video" }, { id: "audio", role: "reference_audio" }])).toBe("按 @普通文字 @图2@图1@视频1@音频1");
  expect(promptText(doc)).toBe("按 @普通文字 @同名.png@同名.png@片段.mp4@声音.wav");
});
it("rejects removed references rather than sending an unresolved filename", () => {
  expect(() => qoraPrompt({ type: "reference", attrs: { id: "removed", name: "照片.png" } }, [])).toThrow("已移除");
});