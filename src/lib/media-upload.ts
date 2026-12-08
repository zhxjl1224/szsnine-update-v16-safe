import type { ModelChannel } from "./model-catalog";
import type { MediaKind, ReferenceKind } from "./media-rules";
import type { QoraModel } from "./pricing";

export function imageReferenceForm(source: ModelChannel, routeId: string, file: File) {
  const form = new FormData();
  form.set("source", source);
  form.set("route_id", routeId);
  form.set("file", file);
  return form;
}

export function canvasReferenceForm(kind: ReferenceKind, file: File) {
  const form = new FormData();
  form.set("kind", kind);
  form.set("file", file);
  return form;
}

export function mediaReferenceForm(source: NonNullable<QoraModel["source"]>, routeId: string, kind: MediaKind, file: File) {
  const form = new FormData();
  const type = file.type === "audio/x-wav" ? "audio/wav" : file.type;
  form.set("source", source);
  form.set("route_id", routeId);
  form.set("kind", kind);
  form.set("file", type === file.type ? file : new File([file], file.name, { type }));
  return form;
}

// Retry only interrupted reference uploads, never paid generation submissions.
export async function uploadMediaWithRetry<T>(upload: () => Promise<T>): Promise<T> {
  try {
    return await upload();
  } catch (error) {
    if (!(error instanceof TypeError) || !/failed to fetch|networkerror|load failed/i.test(error.message)) throw error;
    await new Promise((resolve) => setTimeout(resolve, 800));
    try {
      return await upload();
    } catch (retryError) {
      if (retryError instanceof TypeError && /failed to fetch|networkerror|load failed/i.test(retryError.message)) {
        throw new Error("上传连接中断，请稍后重试；已生成的片段仍保留在窗口中，可先下载");
      }
      throw retryError;
    }
  }
}