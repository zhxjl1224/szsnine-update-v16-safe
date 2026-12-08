import { getImageDownloadAccess } from "./image-download-access.functions";

/** Remote generated images always travel through our authenticated same-origin proxy. */
export async function fetchImageBlob(url: string, name = "Szsnine-image.png"): Promise<Blob> {
  const target = new URL(url, window.location.href);
  const local = target.protocol === "blob:" || target.origin === window.location.origin;
  const downloadUrl = local ? url : (await getImageDownloadAccess({ data: { url, name } })).url;
  let response: Response;
  try {
    response = await fetch(downloadUrl, { credentials: "same-origin" });
  } catch {
    throw new Error("图片下载中断，请稍后重试");
  }
  if (!response.ok) throw new Error(`图片下载失败（HTTP ${response.status}），请稍后重试`);
  const blob = await response.blob();
  if (!blob.size) throw new Error("图片文件为空，请稍后重试");
  return blob;
}

export function saveImageBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.hidden = true;
  try {
    document.body.appendChild(anchor);
    anchor.click();
  } finally {
    anchor.remove();
    // Allow the browser to consume the blob before releasing it.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}