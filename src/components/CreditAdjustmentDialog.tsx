import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Loader2, Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { adminAdjustCredits } from "@/lib/app.functions";

type Account = { id: string; name: string; credits: number };

export function CreditAdjustmentDialog({ account, onClose }: { account: Account | null; onClose: () => void }) {
  const adjust = useServerFn(adminAdjustCredits);
  const qc = useQueryClient();
  const [operation, setOperation] = useState<"add" | "deduct">("add");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const value = Number(amount);
  const valid = amount.trim() !== "" && Number.isFinite(value) && value > 0;
  const signed = operation === "add" ? value : -value;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!account || !valid || busy) return;
    setBusy(true);
    try {
      await adjust({ data: { userId: account.id, amount: signed } });
      await qc.invalidateQueries({ queryKey: ["admin"] });
      window.dispatchEvent(new Event("account-credits-updated"));
      toast.success("积分已调整");
      onClose();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "积分调整失败，请重试");
    } finally { setBusy(false); }
  }

  return <Dialog open={!!account} onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
    <DialogContent className="max-w-[calc(100%-2rem)] sm:max-w-md">
      <DialogHeader>
        <DialogTitle>调整积分</DialogTitle>
        <DialogDescription>{account?.name} · 当前 {account?.credits} 积分</DialogDescription>
      </DialogHeader>
      <form onSubmit={submit} className="space-y-5">
        <div className="flex gap-2" role="group" aria-label="调整方式">
          <Button type="button" variant="outline" className={operation === "add" ? "studio-selected flex-1" : "flex-1"} aria-pressed={operation === "add"} disabled={busy} onClick={() => setOperation("add")}><Plus className="h-4 w-4" />增加</Button>
          <Button type="button" variant="outline" className={operation === "deduct" ? "studio-selected flex-1" : "flex-1"} aria-pressed={operation === "deduct"} disabled={busy} onClick={() => setOperation("deduct")}><Minus className="h-4 w-4" />扣除</Button>
        </div>
        <div className="space-y-2"><Label htmlFor="credit-adjustment-amount">调整数量</Label><Input id="credit-adjustment-amount" type="number" step="any" inputMode="decimal" value={amount} disabled={busy} onChange={(e) => setAmount(e.target.value)} autoFocus /></div>
        <div className="text-sm">调整后：{valid && account ? account.credits + signed : "—"} 积分</div>
        <DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={onClose}>取消</Button><Button type="submit" disabled={!valid || busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}确认调整</Button></DialogFooter>
      </form>
    </DialogContent>
  </Dialog>;
}