import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { recoverPassword } from "@/lib/auth.functions";
import { recoverySchema } from "@/lib/password-recovery";

export function ForgotPasswordDialog({ open, onOpenChange, onDone }: { open: boolean; onOpenChange: (v: boolean) => void; onDone: (username: string | null) => void }) {
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const parsed = recoverySchema.safeParse({ code, password, confirmPassword });
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? "请检查输入"); return; }
    setBusy(true);
    try {
      const res = await recoverPassword({ data: parsed.data });
      if (!res.ok) { setError(res.error); return; }
      toast.success(res.username ? `密码已重置，你的用户名是：${res.username}` : "密码已重置");
      setCode(""); setPassword(""); setConfirmPassword("");
      onDone(res.username);
    } catch { setError("重置失败，请稍后再试"); } finally { setBusy(false); }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>找回密码</DialogTitle>
          <DialogDescription>输入你最后一次兑换的卡密，验证通过后设置新密码，并会告诉你用户名。</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1"><Label htmlFor="rc-code">最后一次使用的卡密</Label>
            <Input id="rc-code" autoComplete="off" value={code} disabled={busy} onChange={(e) => setCode(e.target.value)} /></div>
          <div className="space-y-1"><Label htmlFor="rc-pw">新密码</Label>
            <Input id="rc-pw" type="password" autoComplete="new-password" placeholder="至少 6 位" value={password} disabled={busy} onChange={(e) => setPassword(e.target.value)} /></div>
          <div className="space-y-1"><Label htmlFor="rc-pw2">确认新密码</Label>
            <Input id="rc-pw2" type="password" autoComplete="new-password" value={confirmPassword} disabled={busy} onChange={(e) => setConfirmPassword(e.target.value)} /></div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          <Button type="submit" variant="action" className="w-full" disabled={busy}>{busy ? "请稍候…" : "重置密码"}</Button>
          <p className="text-xs text-muted-foreground">从未兑换过卡密？请加管理员微信 17585316134 处理（非必要情况请加微信等待）。</p>
        </form>
      </DialogContent>
    </Dialog>
  );
}
