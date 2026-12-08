import { useEffect, useRef, useState } from "react";
import { userErrorMessage } from "./user-error";

export type ReferenceImage = { id: string; name: string; preview: string; role: "reference_image" | "first_frame" | "last_frame"; original?: File | undefined; storagePath?: string | undefined; previewPath?: string | undefined; mime?: string | undefined; progress?: number | undefined; error?: string | undefined };

export function useImageUploads({ scope, max, mode, upload }: { scope: string; max: number; mode: string; upload: (file: File, progress: (n: number) => void) => Promise<string> }) {
  const [refs, setState] = useState<ReferenceImage[]>([]);
  const current = useRef(refs);
  const epoch = useRef(0);
  const queue = useRef<{ item: ReferenceImage; file: File; epoch: number }[]>([]);
  const running = useRef(0);
  const uploadRef = useRef(upload); uploadRef.current = upload;
  const setRefs = (next: ReferenceImage[] | ((items: ReferenceImage[]) => ReferenceImage[])) => {
    current.current = typeof next === "function" ? next(current.current) : next;
    setState(current.current);
  };
  useEffect(() => { epoch.current++; queue.current = []; setRefs([]); }, [scope]);
  useEffect(() => () => { epoch.current++; queue.current = []; }, []);
  const patch = (id: string, version: number, update: Partial<ReferenceImage>) => {
    if (version !== epoch.current) return;
    setRefs((items) => items.map((item) => item.id === id ? { ...item, ...update } : item));
  };
  const drain = () => {
    while (running.current < 3 && queue.current.length) {
      const job = queue.current.shift();
      if (!job || job.epoch !== epoch.current || !current.current.some((r) => r.id === job.item.id)) continue;
      running.current++;
      const send = uploadRef.current;
      void send(job.file, (n) => patch(job.item.id, job.epoch, { progress: n }))
        .then((id) => patch(job.item.id, job.epoch, { id, progress: undefined }))
        .catch((e: unknown) => patch(job.item.id, job.epoch, { progress: undefined, error: userErrorMessage(e, "上传失败，请重试") }))
        .finally(() => { running.current--; drain(); });
    }
  };
  const add = (files: File[]) => {
    const accepted = files.slice(0, Math.max(0, max - current.current.length));
    const jobs = accepted.map((file, i) => ({ file, epoch: epoch.current, item: { id: crypto.randomUUID(), name: file.name, preview: URL.createObjectURL(file), original: file, progress: 0, role: mode === "references" ? "reference_image" as const : current.current.length + i === 0 ? "first_frame" as const : "last_frame" as const } }));
    setRefs((items) => [...items, ...jobs.map((j) => j.item)]);
    queue.current.push(...jobs); drain();
  };
  return { refs, setRefs, add, busy: refs.some((r) => r.progress !== undefined), ready: refs.filter((r) => r.progress === undefined && !r.error) };
}