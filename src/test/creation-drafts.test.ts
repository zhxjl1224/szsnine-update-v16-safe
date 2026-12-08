// @vitest-environment node
import "fake-indexeddb/auto";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { draftPrompt, loadCreationDraft, saveCreationDraft } from "@/lib/creation-drafts";

beforeEach(() => {
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) });
});
afterEach(() => vi.unstubAllGlobals());

it.each(["image", "video", "audio"] as const)("restores original %s bytes and the prompt after a local reload", async (kind) => {
  const file = new File([new Uint8Array([0, 7, 19, 255])], `original-${kind}`, { type: `${kind}/test` });
  await saveCreationDraft("owner", "video", { fields: { prompt: "画面微调", mode: "references" }, media: [{ id: kind, name: file.name, kind, original: file, preview: "blob:old-session" }] });
  const restored = await loadCreationDraft<{ prompt: string; mode: string }>("owner", "video");
  expect(restored?.fields).toEqual({ prompt: "画面微调", mode: "references" });
  const item = restored?.media[0];
  expect(item?.preview).not.toBe("blob:old-session");
  expect(item?.original?.name).toBe(`original-${kind}`);
  if (!item?.original) throw new Error("Missing restored original");
  expect(Array.from(new Uint8Array(await item.original.arrayBuffer()))).toEqual([0, 7, 19, 255]);
  if (item?.preview) URL.revokeObjectURL(item.preview);
});

it("isolates drafts by user and by creation page", async () => {
  await saveCreationDraft("user-a", "image", { fields: { prompt: "仅用户A" }, media: [] });
  expect(await loadCreationDraft("user-b", "image")).toBeNull();
  expect(await loadCreationDraft("user-a", "video")).toBeNull();
  expect((await loadCreationDraft<{ prompt: string }>("user-a", "image"))?.fields.prompt).toBe("仅用户A");
});

it("keeps prompt content and reference IDs without persisting stale preview URLs", () => {
  const doc = draftPrompt({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "细微调整" }, { type: "reference", attrs: { id: "image-1", name: "参考.png", preview: "blob:expired", thumbnail: "blob:expired" } }] }] });
  expect(doc?.content?.[0]?.content?.[1]?.attrs).toEqual({ id: "image-1", name: "参考.png", preview: "", thumbnail: "" });
  expect(doc?.content?.[0]?.content?.[0]?.text).toBe("细微调整");
});