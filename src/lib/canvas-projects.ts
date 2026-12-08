// Canvas projects are kept only in this browser (IndexedDB) and can be exported/imported as a file.
export type SavedMedia = { id: string; x: number; y: number; w?: number; type: "media"; kind: "image" | "video" | "audio"; name: string; url?: string; blob?: Blob; mime?: string };
export type SavedGen = { id: string; x: number; y: number; w?: number; type: "gen"; kind: "image" | "video"; init?: unknown };
export type CanvasHistoryEntry = { nodes: (SavedMedia | SavedGen)[]; edges: { from: string; to: string }[] };
export type CanvasProject = {
  id: string; name: string; updatedAt: number; cover?: string;
  nodes: (SavedMedia | SavedGen)[]; edges: { from: string; to: string }[];
  outputs: Record<string, { kind: "image" | "video"; url: string; taskId?: string }>; view: { x: number; y: number; scale: number };
  history?: CanvasHistoryEntry[];
};

const DB = "szsnine-canvas", STORE = "projects";
export function projectPreviewSource(p: CanvasProject): Blob | string | undefined {
  const first = p.nodes.find((n) => n.type === "media" && n.kind === "image");
  return first?.type === "media" ? first.blob ?? first.url : undefined;
}

function open() {
  return new Promise<IDBDatabase>((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: "id" });
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) {
  const db = await open();
  return new Promise<T>((res, rej) => {
    const transaction = db.transaction(STORE, mode);
    let result: T;
    const q = fn(transaction.objectStore(STORE));
    q.onsuccess = () => { result = q.result; };
    transaction.oncomplete = () => { db.close(); res(result); };
    transaction.onabort = () => { db.close(); rej(transaction.error ?? q.error ?? new Error("画布保存失败")); };
    transaction.onerror = () => { /* onabort reports failure */ };
  });
}
export const listProjects = async () => ((await tx<CanvasProject[]>("readonly", (s) => s.getAll())) ?? []).sort((a, b) => b.updatedAt - a.updatedAt);
export const getProject = (id: string) => tx<CanvasProject | undefined>("readonly", (s) => s.get(id));
export const saveProject = (p: CanvasProject) => tx("readwrite", (s) => s.put(p));
export const deleteProject = (id: string) => tx("readwrite", (s) => s.delete(id));

const toDataUrl = (b: Blob) => new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(b); });

export async function exportProject(p: CanvasProject) {
  const nodes = await Promise.all(p.nodes.map(async (n) => n.type === "media" && n.blob ? { ...n, blob: undefined, data: await toDataUrl(n.blob) } : n));
  return new Blob([JSON.stringify({ format: "szsnine-canvas", version: 1, project: { ...p, nodes } })], { type: "application/json" });
}

export async function importProject(file: File): Promise<CanvasProject> {
  const json = JSON.parse(await file.text());
  if (json?.format !== "szsnine-canvas" || !json.project) throw new Error("不是有效的画布项目文件");
  const p = json.project as Omit<CanvasProject, "nodes"> & { nodes: ((SavedMedia & { data?: string }) | SavedGen)[] };
  const nodes = await Promise.all(p.nodes.map(async (n) => {
    if (n.type !== "media" || !n.data) return n;
    const blob = await (await fetch(n.data)).blob();
    const { data: _d, ...rest } = n; return { ...rest, blob, mime: blob.type };
  }));
  return { ...p, id: crypto.randomUUID(), updatedAt: Date.now(), nodes: nodes as CanvasProject["nodes"], edges: p.edges ?? [], outputs: p.outputs ?? {}, view: p.view ?? { x: 0, y: 0, scale: 1 } };
}
