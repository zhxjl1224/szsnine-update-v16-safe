import type { PromptNode } from "@/lib/reference-mentions";

export type DraftKind = "video" | "image";
export type DraftMedia = { id: string; name: string; kind: "image" | "video" | "audio"; role?: string; original?: File | undefined; preview: string; thumbnail?: string | undefined; pending?: boolean; error?: string | undefined };
export type CreationDraft<T> = { fields: T; media: DraftMedia[] };
type StoredMedia = Omit<DraftMedia, "original" | "preview">;
const DB = "szsnine-creation-drafts", STORE = "files";
const keyFor = (userId: string, kind: DraftKind) => `szsnine.draft.${userId}.${kind}`;
const savedFiles = new Map<string, File>();
let writes: Promise<unknown> = Promise.resolve();

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Remove session-only preview addresses from atomic reference nodes. */
export function draftPrompt(node: PromptNode | null): PromptNode | null {
  if (!node) return null;
  if (node.type === "reference") return { ...node, attrs: { ...node.attrs, preview: "", thumbnail: "" } };
  return node.content ? { ...node, content: node.content.map((child) => draftPrompt(child) ?? child) } : node;
}

/** Metadata is synchronous; original binary files are committed in an ordered local transaction. */
export function saveCreationDraft<T>(userId: string, kind: DraftKind, draft: CreationDraft<T>): Promise<void> {
  const key = keyFor(userId, kind);
  const media: StoredMedia[] = draft.media.map(({ original: _file, preview: _url, ...item }) => item);
  localStorage.setItem(key, JSON.stringify({ fields: draft.fields, media }));
  const run = async () => {
    const db = await open();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE, "readwrite");
        const store = tx.objectStore(STORE);
        const retained = new Set(draft.media.map((item) => `${key}.${item.id}`));
        const keys = store.getAllKeys();
        keys.onsuccess = () => {
          for (const old of keys.result) if (typeof old === "string" && old.startsWith(`${key}.`) && !retained.has(old)) { store.delete(old); savedFiles.delete(old); }
        };
        for (const item of draft.media) {
          const fileKey = `${key}.${item.id}`;
          if (item.original && savedFiles.get(fileKey) !== item.original) store.put(item.original, fileKey);
        }
        tx.oncomplete = () => {
          for (const item of draft.media) if (item.original) savedFiles.set(`${key}.${item.id}`, item.original);
          resolve();
        };
        tx.onabort = () => reject(tx.error ?? new Error("素材草稿保存失败"));
        tx.onerror = () => { /* transaction abort handles the failure */ };
      });
    } finally { db.close(); }
  };
  const result = writes.then(run, run);
  writes = result.catch(() => undefined);
  return result;
}

export async function loadCreationDraft<T>(userId: string, kind: DraftKind): Promise<CreationDraft<T> | null> {
  const key = keyFor(userId, kind);
  const raw = localStorage.getItem(key);
  if (!raw) return null;
  const stored = JSON.parse(raw) as { fields: T; media: StoredMedia[] };
  await writes;
  const db = await open();
  try {
    const files = await new Promise<(Blob | undefined)[]>((resolve, reject) => {
      const tx = db.transaction(STORE, "readonly");
      const found: (Blob | undefined)[] = [];
      stored.media.forEach((item, index) => {
        const request = tx.objectStore(STORE).get(`${key}.${item.id}`);
        request.onsuccess = () => { found[index] = request.result as Blob | undefined; };
      });
      tx.oncomplete = () => resolve(found);
      tx.onabort = () => reject(tx.error);
    });
    const media = stored.media.map((item, index): DraftMedia => {
      const blob = files[index];
      if (!blob) return { ...item, preview: "", error: `本地素材“${item.name}”未保存完整，请重新选择` };
      const original = new File([blob], item.name, { type: blob.type });
      return { ...item, original, preview: URL.createObjectURL(original) };
    });
    return { fields: stored.fields, media };
  } finally { db.close(); }
}