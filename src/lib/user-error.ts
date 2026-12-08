function cleanMessage(message: string) {
  return message
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, "Bearer [已隐藏]")
    .replace(/\b(?:sk-|sb_secret_)[A-Za-z0-9_-]+/g, "[已隐藏]")
    .replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, "[已隐藏]")
    .trim();
}

function readableReason(message: string) {
  const cleaned = cleanMessage(message);
  if (!cleaned || /[\u4e00-\u9fff]/.test(cleaned)) return cleaned;
  if (/(?:duration|seconds?|seconds?)\b.*(?:exceed|maximum|max|limit|must)/i.test(cleaned) || /(?:exceed|maximum|max|limit).*\b(?:duration|seconds?)/i.test(cleaned)) return `参考视频或音频时长不符合当前模型限制（上游原文：${cleaned}）`;
  if (/(?:width|height|resolution|dimensions?|pixels?)\b/i.test(cleaned) && /(?:exceed|maximum|max|min|limit|must|unsupported|invalid)/i.test(cleaned)) return `图片分辨率不符合当前模型限制（上游原文：${cleaned}）`;
  if (/(?:file|image|video|audio|size)\b/i.test(cleaned) && /(?:too\s*big|too\s*large|exceed|maximum|max|limit)/i.test(cleaned)) return `参考文件大小超过当前模型限制（上游原文：${cleaned}）`;
  if (/(?:format|mime|media\s*type|unsupported\s*type)/i.test(cleaned)) return `参考素材格式不符合当前模型要求（上游原文：${cleaned}）`;
  return cleaned;
}

function issueMessage(issue: { code?: string; path?: (string | number)[]; message?: string }) {
  const path = issue.path ?? [];
  if (issue.code === "too_big") {
    if (path.includes("base64")) return "参考素材超过上传限制，请压缩文件后重试";
    return "文件超过当前模型或上传服务允许的大小，请压缩后重试";
  }
  if (issue.code === "invalid_enum_value" && path.includes("type")) return "参考图仅支持 PNG、JPG、WEBP 格式";
  if (issue.code === "invalid_type") return `素材字段 ${path.join(".") || "文件"} 的类型不符合要求，请重新选择文件`;
  if (issue.message && /[\u4e00-\u9fff]/.test(issue.message)) return issue.message;
  return "素材格式或提交内容不符合当前模型要求，请检查文件后重试";
}

function jsonMessage(value: unknown): string | null {
  if (Array.isArray(value)) return value.length ? issueMessage(value[0] as { code?: string; path?: (string | number)[]; message?: string }) : null;
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  if (record["error"]) {
    const nested = jsonMessage(record["error"]);
    if (nested) return nested;
    if (typeof record["error"] === "string") return cleanMessage(record["error"]);
  }
  if (Array.isArray(record["issues"])) return jsonMessage(record["issues"]);
  if (typeof record["message"] === "string") return cleanMessage(record["message"]);
  if (typeof record["detail"] === "string") return cleanMessage(record["detail"]);
  if (typeof record["code"] === "string") return issueMessage(record as { code: string; path?: (string | number)[]; message?: string });
  return null;
}

/** One human-readable error boundary for web creation, canvas nodes and upload cards. */
export function userErrorMessage(error: unknown, fallback = "操作失败，请稍后重试") {
  const raw = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  const trimmed = raw.trim();
  if (!trimmed || trimmed === "[object Object]") return fallback;
  if (/failed to fetch|networkerror|load failed/i.test(trimmed)) return "网络连接中断，请检查网络后重试；提交任务前请先确认任务队列，避免重复生成";
  if (/^<!doctype html|^<html/i.test(trimmed)) return "服务暂时不可用，请稍后重试";
  if (/^[\[{]/.test(trimmed)) {
    try {
      const message = jsonMessage(JSON.parse(trimmed));
      if (message) return readableReason(message);
    } catch { /* use the readable provider text below */ }
  }
  if (/unexpected token|unexpected end of json/i.test(trimmed)) return "服务返回了无法识别的结果，请稍后重试";
  return readableReason(trimmed) || fallback;
}
