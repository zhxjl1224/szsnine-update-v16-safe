import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Check, Loader2, LockKeyhole, UserRound } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useStudioTheme } from "@/components/StudioThemeProvider";
import { changeMyPassword } from "@/lib/account.functions";
import { changePasswordSchema } from "@/lib/change-password";
import type { StudioTheme } from "@/lib/studio-theme";
import { useSession } from "@/hooks/use-session";
import { Switch } from "@/components/ui/switch";
import { saveWaitGame, useWaitGame } from "@/hooks/use-wait-game";
import { saveAiLabel, useAiLabel } from "@/hooks/use-ai-label";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({ meta: [{ title: "设置 · Szsnine" }, { name: "description", content: "选择 Szsnine 界面主题，安全修改账户密码。" }, { property: "og:title", content: "设置 · Szsnine" }, { property: "og:description", content: "Szsnine 主题与账户密码设置。" }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: SettingsPage,
});
function SettingsPage() {
  const { user } = useSession();
  const account = useQuery({
    queryKey: ["settings-username", user?.id],
    enabled: !!user,
    queryFn: async () => {
      if (!user) return null;
      const { data, error } = await supabase.from("profiles").select("username").eq("id", user.id).maybeSingle();
      if (error) throw error;
      return data?.username ?? null;
    },
  });
  const { theme, setTheme } = useStudioTheme();
  const changePassword = useServerFn(changeMyPassword);
  const aiLabel = useAiLabel();
  const waitGame = useWaitGame();
  const toggleLabel = async (on: boolean) => { try { await saveAiLabel(on); toast.success(on ? "已开启 AI 标识" : "已关闭 AI 标识"); } catch { toast.error("保存失败，请重试"); } };
  const [currentPassword, setCurrentPassword] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const submit = async (event: React.FormEvent) => {
    event.preventDefault(); if (busy) return;
    setError(""); setSuccess(false);
    const result = changePasswordSchema.safeParse({ currentPassword, password, confirmPassword });
    if (!result.success) { setError(result.error.issues[0]?.message ?? "请检查输入"); return; }
    setBusy(true);
    try {
      await changePassword({ data: result.data });
      setCurrentPassword(""); setPassword(""); setConfirmPassword(""); setSuccess(true); toast.success("密码已修改");
    } catch (err) { setError(err instanceof Error ? err.message : "密码修改失败，请稍后重试"); }
    finally { setBusy(false); }
  };
  return <main className="studio-workspace mx-auto w-full max-w-3xl space-y-8 px-4 py-8 sm:pl-5 sm:pr-8 lg:py-10">
    <h1>设置</h1>
    <section className="space-y-3" aria-label="账户信息">
      <h2 className="flex items-center gap-2 text-xl"><UserRound className="h-5 w-5 shrink-0" />当前账户</h2>
      <dl className="grid max-w-md grid-cols-[auto_minmax(0,1fr)] items-start gap-4 text-sm">
        <dt className="text-muted-foreground">用户名</dt>
        <dd className="min-w-0 select-text break-words [overflow-wrap:anywhere] font-medium text-foreground">{account.isError ? "暂时无法读取，请刷新重试" : account.isPending ? "加载中…" : account.data || "未设置"}</dd>
      </dl>
    </section>
    <section className="space-y-5">
      <h2 className="text-xl">主题</h2>
      <div className="grid grid-cols-3 gap-3" role="group" aria-label="界面主题">
        {([["default", "默认"], ["light", "白色"], ["dark", "黑色"]] as [StudioTheme, string][]).map(([value, label]) => <Button key={value} variant="outline" aria-pressed={theme === value} onClick={() => setTheme(value)} className="h-auto min-w-0 flex-col gap-3 rounded-lg p-3">
          <span className={`theme-swatch theme-swatch-${value} relative block h-16 w-full rounded-md border`}>
            {theme === value && <Check className="absolute right-2 top-2 h-4 w-4" />}
            <span className="theme-swatch-panel absolute inset-x-2 bottom-2 h-5 rounded-sm" />
          </span>
          <span>{label}</span>
        </Button>)}
      </div>
    </section>
    <section className="space-y-3 border-t border-border pt-7">
      <h2 className="text-xl">AI 生成标识</h2>
      <label className="flex max-w-md items-center justify-between gap-4 rounded-lg border p-3 text-sm">
        <span>下载的视频和图片添加「AI生成」标识</span>
        <Switch checked={aiLabel?.enabled ?? true} disabled={!aiLabel} onCheckedChange={(on) => void toggleLabel(on)} />
      </label>
      {aiLabel && !aiLabel.enabled && <p className="max-w-md text-xs leading-relaxed text-muted-foreground">已关闭标识。如将作品公开传播，须自行以显著方式声明“内容由 AI 生成”，因未标识产生的后果由你自行承担。</p>}
    </section>
    <section className="space-y-3 border-t border-border pt-7">
      <h2 className="text-xl">等待小游戏</h2>
      <label className="flex max-w-md items-center justify-between gap-4 rounded-lg border p-3 text-sm">
        <span>点「生成视频」后弹出闲暇小游戏</span>
        <Switch checked={waitGame ?? true} disabled={waitGame === null} onCheckedChange={(on) => saveWaitGame(on)} />
      </label>
    </section>
    <section className="space-y-5 border-t border-border pt-7">
      <h2 className="flex items-center gap-2 text-xl"><LockKeyhole className="h-5 w-5" />更改密码</h2>
      <form onSubmit={submit} className="max-w-md space-y-4">
        <div className="space-y-2"><Label htmlFor="current-password">原密码</Label><Input id="current-password" type="password" autoComplete="new-password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required maxLength={128} disabled={busy} /></div>
        <div className="space-y-2"><Label htmlFor="new-password">新密码</Label><Input id="new-password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} maxLength={128} disabled={busy} /></div>
        <div className="space-y-2"><Label htmlFor="confirm-password">确认新密码</Label><Input id="confirm-password" type="password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required maxLength={128} disabled={busy} /></div>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        {success && <p role="status" className="text-sm text-primary-accent">密码已修改</p>}
        <Button type="submit" variant="action" disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}保存新密码</Button>
      </form>
    </section>
  </main>;
}