import { expect, it } from "vitest";
import { insertMention, mentionQuery, referenceToken, promptText } from "@/lib/reference-mentions";

it("uses the original filename for each media reference", () => {
  expect(referenceToken("湖面.jpg")).toBe("@湖面.jpg");
  expect(referenceToken("镜头 01.mp4")).toBe("@镜头 01.mp4");
  expect(referenceToken("背景音乐.wav")).toBe("@背景音乐.wav");
});
it("serializes inline chips as filename references without previews or removal controls", () => {
  expect(promptText({ type: "doc", content: [{ type: "paragraph", content: [
    { type: "text", text: "使用" },
    { type: "reference", attrs: { id: "image-1", name: "湖面.jpg", preview: "blob:private", kind: "image" } },
    { type: "text", text: "和" },
    { type: "reference", attrs: { id: "audio-1", name: "音乐.wav", kind: "audio" } },
  ] }, { type: "paragraph", content: [{ type: "text", text: "镜头推进" }] }] })).toBe("使用@湖面.jpg和@音乐.wav\n镜头推进");
});
it("detects @ at the caret including in the middle of Chinese text", () => {
  expect(mentionQuery("使用@移动", 3)).toEqual({ start: 2, query: "" });
  expect(mentionQuery("使用@图片", 5)).toEqual({ start: 2, query: "图片" });
  expect(mentionQuery("没有引用", 4)).toBeNull();
});
it("replaces the typed @ query without losing surrounding description", () => {
  expect(insertMention("前景@图后景", 2, 4, "@图片1", 100)).toEqual({ value: "前景@图片1 后景", caret: 7 });
});
it("inserts a clicked reference at the selected cursor position", () => {
  expect(insertMention("前景后景", 2, 2, "@音频1", 100)?.value).toBe("前景@音频1 后景");
});
it("does not exceed the model prompt length limit", () => {
  expect(insertMention("前景", 2, 2, "@视频1", 6)).toBeNull();
});