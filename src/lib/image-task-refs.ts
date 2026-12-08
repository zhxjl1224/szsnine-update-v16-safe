import { supabase } from "@/integrations/supabase/client";

const BUCKET = "task-references";

export function imageRefDir(userId: string, taskId: string) {
  return `${userId}/image-refs/${taskId}`;
}

export function imageRefExt(mime: string) {
  return mime.includes("jpeg") ? "jpg" : mime.includes("webp") ? "webp" : "png";
}

type ImageRefStorage = {
  upload: (path: string, bytes: Uint8Array, options: { contentType: string; upsert: boolean }) => Promise<{ error: unknown }>;
  remove: (paths: string[]) => Promise<unknown>;
};

/** Save every reference or fail visibly; partial history must never look text-only. */
export async function saveImageTaskRefs(storage: ImageRefStorage, userId: string, taskId: string, files: File[]) {
  const dir = imageRefDir(userId, taskId);
  const results = await Promise.allSettled(files.map(async (f, i) => {
    const path = `${dir}/${String(i + 1).padStart(2, "0")}.${imageRefExt(f.type)}`;
    const { error } = await storage.upload(path, new Uint8Array(await f.arrayBuffer()), { contentType: f.type || "image/png", upsert: true });
    if (error) throw error;
    return path;
  }));
  const saved = results.flatMap((r) => r.status === "fulfilled" ? [r.value] : []);
  if (results.some((r) => r.status === "rejected")) {
    if (saved.length) await storage.remove(saved).catch(() => undefined);
    throw new Error("参考图保存失败，请重试");
  }
}

function mimeFromName(name: string) {
  const lower = name.toLowerCase();
  if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
  if (lower.endsWith(".webp")) return "image/webp";
  return "image/png";
}

/** Loads the reference images saved for a historical image task, or [] for text-only tasks. */
export async function loadImageTaskRefs(taskId: string): Promise<File[]> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("请先登录");
  const dir = imageRefDir(user.id, taskId);
  const bucket = supabase.storage.from(BUCKET);
  const { data: entries, error } = await bucket.list(dir, { sortBy: { column: "name", order: "asc" } });
  if (error) throw new Error("读取历史参考图失败，请重试");
  const files = (entries ?? []).filter((e) => e.name && !e.name.endsWith("/"));
  if (!files.length) return [];
  return Promise.all(files.map(async (entry) => {
    const { data, error: dlError } = await bucket.download(`${dir}/${entry.name}`);
    if (dlError || !data) throw new Error("恢复历史参考图失败，请重试");
    return new File([data], entry.name, { type: data.type || mimeFromName(entry.name) });
  }));
}