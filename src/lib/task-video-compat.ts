// Browser-only. Finished videos the browser cannot draw (e.g. H.265) get a playable H.264
// copy, converted once per task and kept in IndexedDB so refresh or sleep does not redo it.
// Downloads always keep using the original video.
const DB = "szsnine-video-compat", STORE = "previews", KEEP_MS = 48 * 3600_000;
type Entry = { id: string; blob: Blob; at: number };

function db() {
  return new Promise<IDBDatabase>((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "id" });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function read(id: string) {
  const d = await db();
  return new Promise<Entry | undefined>((res) => { const q = d.transaction(STORE).objectStore(STORE).get(id); q.onsuccess = () => { d.close(); res(q.result as Entry | undefined); }; q.onerror = () => { d.close(); res(undefined); }; });
}
async function write(entry: Entry) {
  const d = await db();
  await new Promise<void>((res) => { const t = d.transaction(STORE, "readwrite"); const s = t.objectStore(STORE); s.put(entry);
    const all = s.getAll(); all.onsuccess = () => { for (const e of all.result as Entry[]) if (Date.now() - e.at > KEEP_MS) s.delete(e.id); };
    t.oncomplete = () => { d.close(); res(); }; t.onerror = () => { d.close(); res(); }; });
}

const pending = new Map<string, Promise<string>>();
export function compatiblePreview(id: string, url: string, onProgress: (p: number) => void): Promise<string> {
  let job = pending.get(id);
  if (!job) {
    job = (async () => {
      const cached = await read(id).catch(() => undefined);
      if (cached?.blob.size && Date.now() - cached.at < KEEP_MS) return URL.createObjectURL(cached.blob);
      const res = await fetch(`${url}${url.includes("?") ? "&" : "?"}stream=1`);
      if (!res.ok) throw new Error("视频读取失败");
      const { convertBlobPreview } = await import("@/lib/video-preview");
      const blob = await convertBlobPreview(await res.blob(), onProgress);
      await write({ id, blob, at: Date.now() }).catch(() => undefined);
      return URL.createObjectURL(blob);
    })();
    job.catch(() => pending.delete(id));
    pending.set(id, job);
  }
  return job;
}
