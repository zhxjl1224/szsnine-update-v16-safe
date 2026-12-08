import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { adminListApiKeys, adminRevokeApiKey } from "@/lib/api-keys.functions";

export function AdminApiKeysPanel() {
  const list = useServerFn(adminListApiKeys);
  const revoke = useServerFn(adminRevokeApiKey);
  const q = useQuery({ queryKey: ["admin-api-keys"], queryFn: () => list(), retry: false });
  if (q.isLoading) return <Loader2 className="mx-auto h-5 w-5 animate-spin text-primary-accent" />;
  if (q.error) return <p className="text-sm text-destructive">{(q.error as Error).message}</p>;
  const rows = q.data ?? [];
  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">所有用户正在使用的 API 密钥。发现异常可直接停用，对方再调用会被拒绝。</p>
      {rows.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">还没有用户生成密钥</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-xs text-muted-foreground"><tr>{["用户名", "备注", "密钥开头", "创建时间", "最近调用", "近48小时任务", ""].map((h) => <th key={h} className="py-2 pr-4 font-medium">{h}</th>)}</tr></thead>
            <tbody>{rows.map((k) => (
              <tr key={k.id} className="border-t">
                <td className="py-2 pr-4">{k.username}</td>
                <td className="py-2 pr-4">{k.name || "未命名密钥"}</td>
                <td className="py-2 pr-4 font-mono text-xs">{k.prefix}…</td>
                <td className="py-2 pr-4 text-xs">{new Date(k.created_at).toLocaleString()}</td>
                <td className="py-2 pr-4 text-xs">{k.last_used_at ? new Date(k.last_used_at).toLocaleString() : "从未"}</td>
                <td className="py-2 pr-4">{k.recentTasks}</td>
                <td className="py-2"><Button size="sm" variant="outline" onClick={async () => {
                  if (!confirm(`停用 ${k.username} 的这个密钥？`)) return;
                  try { await revoke({ data: { id: k.id } }); toast.success("已停用"); q.refetch(); } catch (e) { toast.error((e as Error).message); }
                }}>停用</Button></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}
