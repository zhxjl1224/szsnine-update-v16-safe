import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { loadCreationDraft, saveCreationDraft, type CreationDraft, type DraftKind } from "@/lib/creation-drafts";

export function useCreationDraft<T>({ userId, kind, value, restore, canSave = true }: { userId: string | undefined; kind: DraftKind; value: CreationDraft<T>; restore: (draft: CreationDraft<T>) => void; canSave?: boolean }) {
  const latest = useRef({ value, restore }); latest.current = { value, restore };
  const [loaded, setLoaded] = useState("");
  const failed = useRef(false);
  const report = (error: unknown) => { if (!failed.current) { failed.current = true; toast.error(error instanceof Error ? error.message : "创作草稿保存失败，请检查浏览器存储空间"); } };
  useEffect(() => {
    if (!userId) return;
    let active = true;
    const key = `${userId}:${kind}`;
    void loadCreationDraft<T>(userId, kind).then((draft) => {
      if (!active) { draft?.media.forEach((item) => URL.revokeObjectURL(item.preview)); return; }
      if (draft) {
        latest.current.restore(draft);
        const missing = draft.media.find((item) => !item.original);
        if (missing) report(new Error(missing.error ?? "部分本地素材无法恢复，请重新选择；画面描述已保留"));
      }
      setLoaded(key);
    }).catch((error) => { if (active) report(error); });
    return () => { active = false; };
  }, [userId, kind]);
  useEffect(() => {
    if (!userId || !canSave || loaded !== `${userId}:${kind}`) return;
    const save = () => {
      try { void saveCreationDraft(userId, kind, latest.current.value).catch(report); }
      catch (error) { report(error); }
    };
    save();
    window.addEventListener("pagehide", save);
    return () => window.removeEventListener("pagehide", save);
  }, [userId, kind, loaded, value, canSave]);
  return loaded === `${userId}:${kind}`;
}