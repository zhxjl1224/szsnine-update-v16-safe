import { createRef, useState } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { expect, it } from "vitest";
import { ReferencePrompt, type ReferencePromptHandle } from "@/components/ReferencePrompt";

it("restores all filename references when the editor initializes after the task is copied", async () => {
  const ref = createRef<ReferencePromptHandle>();
  let actual = "";
  const doc = { type: "doc", content: [{ type: "paragraph", content: [
    { type: "reference", attrs: { id: "image", name: "参考图片.png", kind: "image", preview: "" } },
    { type: "reference", attrs: { id: "video", name: "参考视频.mp4", kind: "video", preview: "", thumbnail: "" } },
    { type: "reference", attrs: { id: "audio", name: "参考音频.wav", kind: "audio", preview: "" } },
  ] }] };
  function Harness() {
    const [value, setValue] = useState("");
    return <ReferencePrompt ref={ref} value={value} onChange={(next) => { actual = next; setValue(next); }} materials={[]} limit={1000} />;
  }
  render(<Harness />);
  act(() => ref.current?.setDoc(doc));
  await waitFor(() => expect(ref.current?.getDoc()?.content?.[0]?.content?.filter((node) => node.type === "reference")).toHaveLength(3));
  expect(actual).toBe("@参考图片.png@参考视频.mp4@参考音频.wav");
});

it("inserts filenames and removes only the selected prompt reference", async () => {
  Range.prototype.getClientRects = () => [] as unknown as DOMRectList;
  Range.prototype.getBoundingClientRect = () => ({ x: 0, y: 0, width: 0, height: 0, top: 0, right: 0, bottom: 0, left: 0, toJSON: () => ({}) });
  const ref = createRef<ReferencePromptHandle>();
  const materials = [{ id: "audio-1", kind: "audio" as const, name: "背景 音乐.wav", token: "@背景 音乐.wav", preview: "" }];
  let actual = "原始描述";
  function Harness() {
    const [value, setValue] = useState(actual);
    return <ReferencePrompt ref={ref} value={value} onChange={(next) => { actual = next; setValue(next); }} materials={materials} limit={100} />;
  }
  render(<Harness />);
  await waitFor(() => expect(ref.current).toBeTruthy());
  await act(async () => { const item = materials[0]; if (item) ref.current?.insert(item); await new Promise((resolve) => setTimeout(resolve, 50)); });
  expect(actual).toContain("@背景 音乐.wav");
  await act(async () => { ref.current?.replace("audio-1", { id: "audio-2", kind: "audio", name: "新片段.wav", token: "@新片段.wav", preview: "" }); });
  expect(actual).toContain("@新片段.wav");
  expect(actual).not.toContain("@背景 音乐.wav");
  fireEvent.click(await screen.findByRole("button", { name: "删除引用 新片段.wav" }));
  expect(actual).not.toContain("@新片段.wav");
  expect(actual).toContain("原始描述");
  expect(materials).toHaveLength(1);
});