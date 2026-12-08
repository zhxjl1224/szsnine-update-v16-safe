import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createMyApiKey, listMyApiKeys, revokeMyApiKey } from "@/lib/api-keys.functions";

export function ApiKeysPanel() {
  const list = useServerFn(listMyApiKeys);
  const create = useServerFn(createMyApiKey);
  const revoke = useServerFn(revokeMyApiKey);
  const qc = useQueryClient();
  const { data: keys = [] } = useQuery({ queryKey: ["api-keys"], queryFn: () => list() });
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const fmt = (t: string | null) => t ? new Date(t).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai" }) : "从未使用";

  async function add() {
    setBusy(true);
    try { const { key } = await create({ data: { name } }); void navigator.clipboard?.writeText(key).catch(() => {}); toast.success("密钥已生成并复制"); setName(""); await qc.invalidateQueries({ queryKey: ["api-keys"] }); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  }
  async function remove(id: string) {
    if (!confirm("删除后使用这个密钥的程序将无法再调用，确定删除？")) return;
    try { await revoke({ data: { id } }); await qc.invalidateQueries({ queryKey: ["api-keys"] }); } catch (e) { toast.error((e as Error).message); }
  }

  return <section className="space-y-4">
    
    <div className="grid max-w-md grid-cols-[minmax(0,1fr)_auto] gap-2">
      <Input className="min-w-0" placeholder="给这个密钥起个名字，方便以后区分（可不填）" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} disabled={busy} />
      <Button className="shrink-0" variant="action" onClick={() => void add()} disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}生成密钥</Button>
    </div>
    {keys.length > 0 && <ul className="divide-y divide-border rounded-lg border text-sm">
      {keys.map((k) => <li key={k.id} className="flex items-center gap-3 px-3 py-2">
        <div className="min-w-0 flex-1"><p className="truncate font-medium">{k.name || "未命名密钥"} </p>
          <code className="block break-all font-mono text-xs text-foreground/80">{k.key_plain ?? `${k.prefix}…（旧密钥无法再显示，请重新生成）`}</code>
          <p className="text-xs text-muted-foreground">创建 {fmt(k.created_at)} · 最近使用 {fmt(k.last_used_at)}</p></div>
        {k.key_plain && <Button className="shrink-0" size="sm" variant="outline" onClick={() => { if (!k.key_plain) return; void navigator.clipboard.writeText(k.key_plain); toast.success("已复制"); }}><Copy className="h-3.5 w-3.5" />复制</Button>}
        <Button className="shrink-0" size="icon" variant="ghost" aria-label="删除密钥" onClick={() => void remove(k.id)}><Trash2 className="h-4 w-4" /></Button>
      </li>)}
    </ul>}
  </section>;
}
