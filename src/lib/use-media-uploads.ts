import { useEffect, useRef } from "react";
import { userErrorMessage } from "./user-error";

export type PendingMedia = { id: string; name: string; preview: string; progress?: number | undefined; error?: string | undefined };

// Reserve slots before any asynchronous preparation, so capacity and order stay stable.
export function useMediaUploads<T extends PendingMedia>({ files, onChange, scope, upload }: {
  files: T[]; onChange: (files: T[]) => void; scope: string;
  upload: (item: T, progress: (n: number) => void, preview: (update: Partial<T>) => void) => Promise<Partial<T>>;
}) {
  const latest = useRef(files); latest.current = files;
  const version = useRef(0);
  const queue = useRef<{ item: T; version: number }[]>([]);
  const running = useRef(0);
  const callbacks = useRef({ onChange, upload }); callbacks.current = { onChange, upload };
  useEffect(() => { version.current++; queue.current = []; }, [scope]);
  useEffect(() => () => { version.current++; queue.current = []; }, []);
  const change = (next: T[]) => { latest.current = next; callbacks.current.onChange(next); };
  const patch = (id: string, epoch: number, update: Partial<T>) => {
    if (epoch !== version.current) return;
    change(latest.current.map((item) => item.id === id ? { ...item, ...update } : item));
  };
  const drain = () => {
    while (running.current < 3 && queue.current.length) {
      const job = queue.current.shift();
      if (!job || job.version !== version.current || !latest.current.some((f) => f.id === job.item.id)) continue;
      running.current++;
      void callbacks.current.upload(job.item, (progress) => patch(job.item.id, job.version, { progress } as Partial<T>), (update) => patch(job.item.id, job.version, update))
        .then((update) => patch(job.item.id, job.version, { ...update, progress: undefined } as Partial<T>))
        .catch((error: unknown) => patch(job.item.id, job.version, { progress: undefined, error: userErrorMessage(error, "上传失败，请重试") } as Partial<T>))
        .finally(() => { running.current--; drain(); });
    }
  };
  const add = (items: T[]) => {
    change([...latest.current, ...items]);
    queue.current.push(...items.map((item) => ({ item, version: version.current })));
    drain();
  };
  return { add, busy: files.some((file) => file.progress !== undefined) };
}