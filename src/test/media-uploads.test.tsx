import { act, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { useState } from "react";
import { useMediaUploads, type PendingMedia } from "@/lib/use-media-uploads";

it.each(["video", "audio"])("%s reserves three visible slots, accepts more while busy and keeps individual progress and order", async (kind) => {
  const finish = new Map<string, (value: Partial<PendingMedia>) => void>();
  const tick = new Map<string, (n: number) => void>();
  const upload = vi.fn((item: PendingMedia, progress: (n: number) => void) => { tick.set(item.id, progress); return new Promise<Partial<PendingMedia>>((resolve) => finish.set(item.id, resolve)); });
  const { result } = renderHook(() => { const [files, onChange] = useState<PendingMedia[]>([]); return { files, ...useMediaUploads({ files, onChange, scope: kind, upload }) }; });
  const items = [1, 2, 3, 4].map((n) => ({ id: String(n), name: `${kind}${n}`, preview: `blob:${n}`, progress: 0 }));
  act(() => result.current.add(items.slice(0, 3)));
  expect(result.current.files.map((f) => f.preview)).toEqual(["blob:1", "blob:2", "blob:3"]);
  expect(upload).toHaveBeenCalledTimes(3);
  act(() => { tick.get("2")?.(47); result.current.add(items.slice(3)); });
  expect(result.current.files.map((f) => f.progress)).toEqual([0, 47, 0, 0]);
  expect(upload).toHaveBeenCalledTimes(3);
  await act(async () => finish.get("3")?.({ id: "accepted3" }));
  expect(upload).toHaveBeenCalledTimes(4);
  await act(async () => { finish.get("2")?.({ id: "accepted2" }); finish.get("1")?.({ id: "accepted1" }); finish.get("4")?.({ id: "accepted4" }); });
  expect(result.current.files.map((f) => f.id)).toEqual(["accepted1", "accepted2", "accepted3", "accepted4"]);
  expect(result.current.busy).toBe(false);
  expect(result.current.files.every((f) => f.progress === undefined)).toBe(true);
});