import type { PromptNode } from "@/lib/reference-mentions";
import { supabase } from "@/integrations/supabase/client";
import { videoThumbnail } from "@/lib/video-thumbnail";

export type SnapshotMedia = { id: string; name: string; kind: "image" | "video" | "audio"; role: string; thumbnail?: string | undefined; storagePath?: string | undefined; previewPath?: string | undefined; mime?: string | undefined };
export type TaskSnapshot = {
  channel: "A" | "B" | "C" | "D"; routeId: string; mode: string; resolution: string; duration: number; ratio: string;
  prompt: string; doc: PromptNode | null; media: SnapshotMedia[];
};

const KEY = "szsnine.task-snapshots";
const LIMIT = 30;
// Playable copies of local files live only for this browser session.
const sessionPreviews = new Map<string, string>();

function readAll(): Record<string, TaskSnapshot> {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, TaskSnapshot>; } catch { return {}; }
}

export function loadSnapshot(taskId: string): TaskSnapshot | null {
  return readAll()[taskId] ?? null;
}

export function sessionPreview(mediaId: string) {
  return sessionPreviews.get(mediaId);
}

export async function prepareDurableSnapshot(snapshot: Omit<TaskSnapshot, "media">, media: (SnapshotMedia & { preview: string; original?: File | undefined })[]): Promise<TaskSnapshot> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("请先登录");
  const stored = await Promise.all(media.map(async (item): Promise<SnapshotMedia> => {
    if (item.storagePath && item.previewPath && item.mime) return item;
    const original = item.original ?? await (await fetch(item.preview)).blob();
    const path = `${user.id}/${crypto.randomUUID()}`;
    const bucket = supabase.storage.from("task-references");
    const { error } = await bucket.upload(path, original, { contentType: original.type || "application/octet-stream" });
    if (error) throw new Error("参考素材保存失败，尚未提交或扣费，请重试");
    let previewPath = path;
    if (item.kind === "video") {
      const preview = await (await fetch(item.preview)).blob();
      previewPath = `${user.id}/${crypto.randomUUID()}`;
      const { error: previewError } = await bucket.upload(previewPath, preview, { contentType: preview.type || "video/mp4" });
      if (previewError) throw new Error("视频预览保存失败，尚未提交或扣费，请重试");
    }
    return { id: item.id, name: item.name, kind: item.kind, role: item.role, thumbnail: item.thumbnail, storagePath: path, previewPath, mime: original.type };
  }));
  return { ...snapshot, doc: snapshot.doc ? clearPreviewUrls(snapshot.doc) : null, media: stored };
}

function clearPreviewUrls(node: PromptNode): PromptNode {
  if (node.type === "reference") return { ...node, attrs: { ...node.attrs, preview: "", thumbnail: "" } };
  return node.content ? { ...node, content: node.content.map(clearPreviewUrls) } : node;
}

export async function restoreDurableMedia(snapshot: TaskSnapshot) {
  const created: string[] = [];
  try {
    // Download all files in parallel; one slow file no longer blocks the rest.
    return await Promise.all(snapshot.media.map(async (item) => {
      if (!item.storagePath || !item.previewPath) throw new Error("此任务未保存完整素材");
      const bucket = supabase.storage.from("task-references");
      const [original, previewResult] = await Promise.all([
        bucket.download(item.storagePath),
        item.previewPath !== item.storagePath ? bucket.download(item.previewPath) : Promise.resolve(null),
      ]);
      if (original.error || !original.data) throw new Error(`无法恢复素材：${item.name}`);
      if (previewResult && (previewResult.error || !previewResult.data)) throw new Error(`无法恢复预览：${item.name}`);
      const url = URL.createObjectURL(previewResult?.data ?? original.data);
      created.push(url);
      const entry = { ...item, original: new File([original.data], item.name, { type: item.mime || original.data.type }), preview: url };
      if (item.kind === "video" && !item.thumbnail) entry.thumbnail = await videoThumbnail(url);
      return entry;
    }));
  } catch (error) {
    created.forEach((url) => URL.revokeObjectURL(url));
    throw error;
  }
}

async function smallImage(src: string) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const scale = Math.min(1, 480 / Math.max(img.naturalWidth, img.naturalHeight));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
  canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.8);
}

/** Copies previews so later removal of the original files cannot break a saved task. */
export async function saveSnapshot(taskId: string, snapshot: Omit<TaskSnapshot, "media">, media: (SnapshotMedia & { preview: string })[]) {
  const stored: SnapshotMedia[] = [];
  for (const item of media) {
    try {
      const blob = await (await fetch(item.preview)).blob();
      sessionPreviews.set(item.id, URL.createObjectURL(blob));
    } catch { /* preview unavailable; thumbnail still restores */ }
    let thumbnail = item.thumbnail;
    if (item.kind === "image") thumbnail = await smallImage(item.preview).catch(() => undefined);
    stored.push({ id: item.id, name: item.name, kind: item.kind, role: item.role, thumbnail });
  }
  const all = readAll();
  all[taskId] = { ...snapshot, media: stored };
  const ids = Object.keys(all);
  for (const old of ids.slice(0, Math.max(0, ids.length - LIMIT))) delete all[old];
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch {
    try { localStorage.setItem(KEY, JSON.stringify({ [taskId]: all[taskId] })); } catch { /* storage full */ }
  }
}

/** Points restored prompt chips at the restored previews. */
export function remapDoc(node: PromptNode, previews: Map<string, { id?: string; preview: string; thumbnail?: string | undefined }>): PromptNode {
  if (node.type === "reference") {
    const hit = previews.get(String(node.attrs?.["id"] ?? ""));
    return hit ? { ...node, attrs: { ...node.attrs, id: hit.id ?? node.attrs?.["id"], preview: hit.preview, thumbnail: hit.thumbnail ?? "" } } : node;
  }
  return node.content ? { ...node, content: node.content.map((c) => remapDoc(c, previews)) } : node;
}
