import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { useImageUploads } from "@/lib/use-image-uploads";

afterEach(() => vi.restoreAllMocks());
it("previews all three images before completion, uploads them concurrently and keeps selection order", async () => {
  vi.spyOn(URL, "createObjectURL").mockImplementation((file) => `blob:${(file as File).name}`);
  const finish = new Map<string, (id: string) => void>();
  const progress = new Map<string, (n: number) => void>();
  const upload = vi.fn((f: File, tick: (n: number) => void) => { progress.set(f.name, tick); return new Promise<string>((resolve) => finish.set(f.name, resolve)); });
  const { result } = renderHook(() => useImageUploads({ scope: "A:references", max: 9, mode: "references", upload }));
  act(() => result.current.add([1, 2, 3].map((n) => new File(["image"], `${n}.png`))));
  expect(result.current.refs.map((r) => r.preview)).toEqual(["blob:1.png", "blob:2.png", "blob:3.png"]);
  expect(upload).toHaveBeenCalledTimes(3);
  act(() => progress.get("2.png")?.(45));
  expect(result.current.refs.map((r) => r.progress)).toEqual([0, 45, 0]);
  await act(async () => { finish.get("3.png")?.("third"); finish.get("1.png")?.("first"); finish.get("2.png")?.("second"); });
  expect(result.current.refs.map((r) => r.id)).toEqual(["first", "second", "third"]);
  expect(result.current.busy).toBe(false);
  expect(result.current.refs.every((r) => r.progress === undefined)).toBe(true);
});

it("reserves max slots and never restores a removed uploading image", async () => {
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:image");
  let resolve: (id: string) => void = () => {};
  const upload = vi.fn(() => new Promise<string>((done) => { resolve = done; }));
  const { result } = renderHook(() => useImageUploads({ scope: "first", max: 1, mode: "first_frame", upload }));
  act(() => result.current.add([new File(["1"], "1.png"), new File(["2"], "2.png")]));
  expect(result.current.refs).toHaveLength(1);
  expect(upload).toHaveBeenCalledTimes(1);
  act(() => result.current.setRefs([]));
  await act(async () => resolve("uploaded"));
  await waitFor(() => expect(result.current.refs).toHaveLength(0));
});

it("keeps restored originals after the target generation mode has settled", () => {
  const { result, rerender } = renderHook(({ scope }) => useImageUploads({ scope, max: 9, mode: "references", upload: vi.fn() }), { initialProps: { scope: "A:model:text" } });
  rerender({ scope: "A:model:references" });
  const original = new File(["original"], "reference.png");
  act(() => result.current.setRefs([{ id: "restored", name: original.name, preview: "blob:restored", role: "reference_image", original }]));
  rerender({ scope: "A:model:references" });
  expect(result.current.ready[0]?.original).toBe(original);
  expect(result.current.ready[0]?.preview).toBe("blob:restored");
});