import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { adminLookupCode, adminResetPassword } from "@/lib/app.functions";

type Result = Awaited<ReturnType<typeof adminLookupCode>>;

export function AdminCodeLookup() {
  const lookup = useServerFn(adminLookupCode);
  const reset = useServerFn(adminResetPassword);
  const [code, setCode] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);

  const search = async () => {
    if (!code.trim()) return;
    setBusy(true); setPw("");
    try { setResult(await lookup({ data: { code } })); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };
  const doReset = async () => {
    if (!result || !("userId" in result) || pw.length < 6) { toast.error("新密码至少 6 位"); return; }
    setBusy(true);
    try { await reset({ data: { userId: result.userId!, password: pw } }); toast.success(`已重置，新密码：${pw}`); } catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };

  return (
    <div className="space-y-3 rounded-xl border p-4">
      <div className="font-medium">按卡密查用户</div>
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-56 flex-1 space-y-1"><Label htmlFor="lookup-code">卡密</Label><Input id="lookup-code" value={code} onChange={(e) => setCode(e.target.value)} onKeyDown={(e) => e.key === "Enter" && search()} /></div>
        <Button onClick={search} disabled={busy}>查询</Button>
      </div>
      {result && (!result.found ? <p className="text-sm text-destructive">没有这张卡密</p>
        : !result.used ? <p className="text-sm text-muted-foreground">这张卡密还没被使用（{result.credits} 积分）</p>
        : <div className="space-y-3 text-sm">
            <p>用户名：<b className="text-base">{result.username ?? "未知"}</b>　当前余额 {result.balance.toFixed(1)} 积分　使用时间 {result.usedAt ? new Date(result.usedAt).toLocaleString() : "—"}</p>
            <p className="text-xs text-muted-foreground">密码是加密保存的，任何人（包括站长）都看不到原密码；可以直接给他设一个新密码。</p>
            <div className="flex flex-wrap items-end gap-2">
              <div className="space-y-1"><Label htmlFor="lookup-pw">新密码</Label><Input id="lookup-pw" className="w-48" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="至少 6 位" /></div>
              <Button variant="outline" onClick={doReset} disabled={busy}>重置密码</Button>
            </div>
          </div>)}
    </div>
  );
}
