import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useSession } from "@/hooks/use-session";

type Pref = { enabled: boolean; confirmed: boolean };
const cache = new Map<string, Pref>();
const listeners = new Set<(id: string, p: Pref) => void>();

async function loadPref(userId: string): Promise<Pref> {
  const saved = cache.get(userId);
  if (saved) return saved;
  const { data, error } = await supabase.from("profiles").select("ai_label, ai_label_confirmed_at").eq("id", userId).maybeSingle();
  if (error) throw error;
  const pref = { enabled: data?.ai_label ?? true, confirmed: !!data?.ai_label_confirmed_at };
  cache.set(userId, pref);
  return pref;
}

export async function saveAiLabel(enabled: boolean) {
  const { data } = await supabase.auth.getSession();
  const id = data.session?.user.id;
  if (!id) throw new Error("请先登录");
  const { error } = await supabase.rpc("set_ai_label", { _enabled: enabled });
  if (error) throw error;
  const pref = { enabled, confirmed: true };
  cache.set(id, pref);
  listeners.forEach((l) => l(id, pref));
}

export function useAiLabel() {
  const { user } = useSession();
  const userId = user?.id;
  const [state, setState] = useState<{ id: string; pref: Pref } | null>(null);
  useEffect(() => {
    if (!userId) return;
    let active = true;
    const receive = (id: string, pref: Pref) => { if (active && id === userId) setState({ id, pref }); };
    void loadPref(userId).then((p) => receive(userId, p)).catch(() => receive(userId, { enabled: true, confirmed: false }));
    listeners.add(receive);
    return () => { active = false; listeners.delete(receive); };
  }, [userId]);
  return state && state.id === userId ? state.pref : null;
}

/** Shown once after first entering the studio; closing it keeps the current choice (default on). Changeable later in Settings. */
export function AiLabelWelcome() {
  const pref = useAiLabel();
  const [open, setOpen] = useState(false);
  const [enabled, setEnabled] = useState(true);
  const [saving, setSaving] = useState(false);
  useEffect(() => { setOpen(!!pref && !pref.confirmed); if (pref) setEnabled(pref.enabled); }, [pref]);
  const close = async () => {
    setSaving(true);
    try { await saveAiLabel(enabled); } catch { /* retry next visit */ } finally { setSaving(false); setOpen(false); }
  };
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o && !saving) void close(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>AI 生成内容标识</DialogTitle>
          <DialogDescription>欢迎使用！请先确认是否给作品加标识，之后可在「设置」中随时修改。</DialogDescription>
        </DialogHeader>
        <label className="flex items-center justify-between gap-4 rounded-lg border p-3 text-sm">
          <span>下载的视频和图片添加「AI生成」标识</span>
          <Switch checked={enabled} onCheckedChange={setEnabled} disabled={saving} />
        </label>
        <p className="text-xs leading-relaxed text-muted-foreground">
          {enabled
            ? "开启后，下载的作品右下角会带有「AI生成」标识。"
            : "你已选择关闭标识。关闭后，如将作品公开传播，须自行以显著方式声明“内容由 AI 生成”；因未履行标识义务产生的一切后果由你自行承担，与本平台无关。"}
        </p>
        <DialogFooter>
          <Button onClick={() => void close()} disabled={saving}>{saving ? "请稍候…" : enabled ? "确定" : "我已知悉，关闭标识"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
