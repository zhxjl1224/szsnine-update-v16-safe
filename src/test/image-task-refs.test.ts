import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const { getUser, list, download } = vi.hoisted(() => ({
  getUser: vi.fn(),
  list: vi.fn(),
  download: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    auth: { getUser },
    storage: { from: () => ({ list, download }) },
  },
}));

import { imageRefDir, imageRefExt, loadImageTaskRefs, saveImageTaskRefs } from "@/lib/image-task-refs";

beforeAll(() => {
  Object.defineProperty(File.prototype, "arrayBuffer", { configurable: true, value(this: File) {
    return new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = reject;
      reader.readAsArrayBuffer(this);
    });
  } });
});

describe("image task reference restore", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getUser.mockResolvedValue({ data: { user: { id: "user-1" } } });
  });

  it("returns empty list for text-only tasks", async () => {
    list.mockResolvedValue({ data: [], error: null });
    await expect(loadImageTaskRefs("task-text")).resolves.toEqual([]);
    expect(list).toHaveBeenCalledWith(imageRefDir("user-1", "task-text"), { sortBy: { column: "name", order: "asc" } });
  });

  it("downloads and restores historical reference images in order", async () => {
    list.mockResolvedValue({ data: [{ name: "01.png" }, { name: "02.jpg" }], error: null });
    download
      .mockResolvedValueOnce({ data: new Blob(["a"], { type: "image/png" }), error: null })
      .mockResolvedValueOnce({ data: new Blob(["b"], { type: "image/jpeg" }), error: null });
    const files = await loadImageTaskRefs("task-img");
    expect(files.map((f) => [f.name, f.type])).toEqual([
      ["01.png", "image/png"],
      ["02.jpg", "image/jpeg"],
    ]);
    expect(imageRefExt("image/webp")).toBe("webp");
  });

  it("saves every historical reference before generation continues", async () => {
    const upload = vi.fn().mockResolvedValue({ error: null });
    const remove = vi.fn();
    await saveImageTaskRefs({ upload, remove }, "user-1", "task-img", [
      new File(["a"], "a.png", { type: "image/png" }),
      new File(["b"], "b.jpg", { type: "image/jpeg" }),
    ]);
    expect(upload.mock.calls.map((call) => call[0])).toEqual([
      "user-1/image-refs/task-img/01.png",
      "user-1/image-refs/task-img/02.jpg",
    ]);
    expect(remove).not.toHaveBeenCalled();
  });

  it("rejects partial saves and removes uploaded leftovers", async () => {
    const upload = vi.fn()
      .mockResolvedValueOnce({ error: null })
      .mockResolvedValueOnce({ error: new Error("storage unavailable") });
    const remove = vi.fn().mockResolvedValue({ error: null });
    await expect(saveImageTaskRefs({ upload, remove }, "user-1", "task-img", [
      new File(["a"], "a.png", { type: "image/png" }),
      new File(["b"], "b.jpg", { type: "image/jpeg" }),
    ])).rejects.toThrow("参考图保存失败");
    expect(remove).toHaveBeenCalledWith(["user-1/image-refs/task-img/01.png"]);
  });
});