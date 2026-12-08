import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { announcementQuery } from "@/lib/announcement-query";
import { supabase } from "@/integrations/supabase/client";
import { announcementSchema } from "@/lib/announcement";
import { saveAnnouncement } from "@/lib/announcement.functions";

export function AnnouncementSettings() {
  const { data, isLoading, error } = useQuery(announcementQuery);
  const client = useQueryClient();
  const history = useQuery({ queryKey: ["announcement-history"], queryFn: async () => {
    const { data, error } = await supabase.from("announcement_history").select("id,content,action,created_at").order("created_at", { ascending: false }).limit(50);
    if (error) throw error; return data;
  } });
  const save = useServerFn(saveAnnouncement);
  const [text, setText] = useState("");
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (data && !dirty) setText(data.announcement_text); }, [data, dirty]);
  if (isLoading) return <Loader2 className="h-5 w-5 animate-spin" />;
  if (error) return <p className="text-destructive">公告读取失败</p>;
  return <form className="space-y-4" onSubmit={async (event) => {
    event.preventDefault();
    const parsed = announcementSchema.safeParse({ announcement_text: text, announcement_enabled: true });
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "请检查公告内容"); return; }
    setSaving(true);
    try { const result = await save({ data: parsed.data }); client.setQueryData(announcementQuery.queryKey, result); setDirty(false); toast.success("公告已发布"); void history.refetch(); }
    catch (failure) { toast.error((failure as Error).message); }
    finally { setSaving(false); }
  }}>
    <div className="space-y-2"><Label htmlFor="announcement-content">公告内容</Label><Textarea id="announcement-content" value={text} disabled={saving} maxLength={3000} rows={6} onChange={(event) => { setText(event.target.value); setDirty(true); }} /><p className="text-right text-xs text-muted-foreground">{text.length} / 3000</p></div>
    <div className="flex gap-3"><Button type="submit" disabled={saving || !data}><Send className="h-4 w-4" />{saving ? "发布中" : "发布公告"}</Button>
      {data?.announcement_enabled && <Button type="button" variant="outline" disabled={saving} onClick={async () => {
        setSaving(true);
        try { const result = await save({ data: { announcement_text: data.announcement_text, announcement_enabled: false } }); client.setQueryData(announcementQuery.queryKey, result); toast.success("公告已停用"); void history.refetch(); }
        catch (failure) { toast.error((failure as Error).message); }
        finally { setSaving(false); }
      }}>停用公告</Button>}
    </div>
    <div className="space-y-2 border-t border-border pt-4">
      <h3 className="text-sm font-semibold">历史记录</h3>
      {history.isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : !history.data?.length ? <p className="text-sm text-muted-foreground">暂无记录</p> :
        <ul className="max-h-96 space-y-2 overflow-y-auto">{history.data.map((row) => <li key={row.id} className="rounded-md border border-border bg-card p-3 text-sm">
          <div className="mb-1 flex gap-2 text-xs text-muted-foreground"><span>{new Date(row.created_at).toLocaleString("zh-CN", { hour12: false })}</span><span className={row.action === "publish" ? "text-primary-accent" : ""}>{row.action === "publish" ? "发布" : "停用"}</span></div>
          <p className="whitespace-pre-wrap break-words">{row.content}</p></li>)}</ul>}
    </div>
  </form>;
}