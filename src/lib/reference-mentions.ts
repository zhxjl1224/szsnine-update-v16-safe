export type ReferenceMention = { id: string; kind: "image" | "video" | "audio"; name: string; preview: string; thumbnail?: string | undefined; token: string };

export function referenceToken(name: string) {
  return `@${name}`;
}

export type PromptNode = { type?: string | undefined; text?: string | undefined; attrs?: Record<string, unknown> | undefined; content?: PromptNode[] | undefined };

// Keep thumbnail/delete UI out of the provider's plain-text prompt.
export function promptText(node: PromptNode): string {
  if (node.type === "text") return node.text ?? "";
  if (node.type === "reference") return referenceToken(String(node.attrs?.['name'] ?? ""));
  if (node.type === "hardBreak") return "\n";
  return (node.content ?? []).map(promptText).join(node.type === "doc" ? "\n" : "");
}

export function mentionQuery(text: string, caret: number) {
  const before = text.slice(0, caret);
  const match = /@([^@\s]*)$/u.exec(before);
  return match ? { start: caret - match[0].length, query: match[1] ?? "" } : null;
}

export function insertMention(text: string, start: number, end: number, token: string, limit: number) {
  const inserted = `${token} `;
  const value = text.slice(0, start) + inserted + text.slice(end);
  return value.length > limit ? null : { value, caret: start + inserted.length };
}

/** Only atomic references are translated; visible filenames and saved prompts stay intact. */
export function qoraPrompt(doc: PromptNode, references: { id: string; role: string }[]): string {
  const counts = { image: 0, video: 0, audio: 0 };
  const tokens = new Map<string, string>();
  for (const ref of references) {
    const kind = ref.role === "reference_video" ? "video" : ref.role === "reference_audio" ? "audio" : "image";
    counts[kind]++;
    tokens.set(ref.id, `@${kind === "image" ? "图" : kind === "video" ? "视频" : "音频"}${counts[kind]}`);
  }
  const serialize = (node: PromptNode): string => {
    if (node.type === "reference") {
      const token = tokens.get(String(node.attrs?.["id"] ?? ""));
      if (!token) throw new Error("画面描述引用了已移除的素材，请删除该引用或重新上传");
      return token;
    }
    if (node.type === "text") return node.text ?? "";
    if (node.type === "hardBreak") return "\n";
    return (node.content ?? []).map(serialize).join(node.type === "doc" ? "\n" : "");
  };
  return serialize(doc);
}