import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { loginSchema, registrationSchema, usernameEmail } from "@/lib/username-auth";
import { recordLoginIp, registerUser } from "@/lib/auth.functions";
import { BANNED_MESSAGE } from "@/lib/user-ban";
import { ForgotPasswordDialog } from "@/components/ForgotPasswordDialog";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "登录 · Szsnine" },
      { name: "description", content: "Szsnine AI 视频生成：一句描述，生成你的视频。" },
      { property: "og:title", content: "登录 · Szsnine" },
      { property: "og:description", content: "一句描述，生成你的 AI 视频。" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const [started, setStarted] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playError, setPlayError] = useState(false);
  const [ended, setEnded] = useState(false);
  const [mode, setMode] = useState<"in" | "up">("in");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [formError, setFormError] = useState("");
  const [busy, setBusy] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const navigate = useNavigate();
  useEffect(() => {
    document.documentElement.classList.add("ripple-page");
    return () => document.documentElement.classList.remove("ripple-page");
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");
    if (!agreed) { setFormError("请先阅读并勾选同意《用户协议》和《隐私政策》"); return; }
    const values = { username, password, confirmPassword };
    const result = (mode === "up" ? registrationSchema : loginSchema).safeParse(values);
    if (!result.success) { setFormError(result.error.issues[0]?.message ?? "请检查输入"); return; }
    const email = usernameEmail(username);
    setBusy(true);
    try {
      if (mode === "in") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        const ipCheck = await recordLoginIp().catch(() => ({ banned: false }));
        if (ipCheck.banned) { await supabase.auth.signOut(); setFormError(BANNED_MESSAGE); return; }
        navigate({ to: "/create" });
      } else {
        const res = await registerUser({ data: { username, password, confirmPassword } });
        if (!res.ok) { setFormError(res.error); return; }
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        toast.success("注册成功");
        navigate({ to: "/create" });
      }
    } catch (err) {
      const message = (err as Error).message;
      setFormError(message === "Invalid login credentials" ? "用户名或密码错误" : message === "User already registered" ? "用户名已被使用" : /banned/i.test(message) ? BANNED_MESSAGE : message === "Email not confirmed" ? "账号尚未开放直接登录，请联系站长" : message);
    } finally { setBusy(false); }
  };

  const switchMode = () => { setMode(mode === "in" ? "up" : "in"); setFormError(""); setConfirmPassword(""); };
  const start = () => {
    setMode("up");
    setStarted(true);
    setEnded(false);
    setPlayError(false);
    void videoRef.current?.play().catch(() => setPlayError(true));
  };
  const back = () => {
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.currentTime = 0;
    }
    setStarted(false);
    setEnded(false);
    setFormError("");
    setPlayError(false);
  };

  return (
    <main className="auth-stage dark relative isolate flex min-h-svh items-center overflow-hidden text-foreground">
      <div className="auth-video-frame pointer-events-none absolute inset-0 -z-20 overflow-hidden" aria-hidden>
        <div className="auth-video-box">
          <video ref={videoRef} src="/auth-loop.mp4" muted playsInline preload="auto" onEnded={() => setEnded(true)} className="h-full w-full" />
        </div>
      </div>
      <div className="auth-stage-shade pointer-events-none absolute inset-0 -z-10" />
      {!started ? <section className="auth-intro auth-rise relative w-full max-w-lg space-y-7">
        <h1 className="text-4xl font-light sm:text-5xl">Szsnine</h1>
        <p className="auth-intro-copy text-xl font-light leading-relaxed sm:text-2xl">一句话，描述你的想象。<br />让这一刻，成为你的作品。</p>
        <Button variant="action" size="lg" onClick={start} className="auth-start h-12 gap-8 rounded-full">开始<ArrowUpRight aria-hidden /></Button>
      </section> : <form onSubmit={submit} className="auth-form auth-rise relative w-full max-w-sm space-y-6">
        <Button type="button" variant="ghost" size="icon" aria-label="返回开始画面" title="返回开始画面" onClick={back} disabled={busy}><ArrowLeft /></Button>
        <div className="space-y-2"><p className="text-sm text-muted-foreground">Szsnine</p><h2 className="text-3xl font-light">{mode === "in" ? "开始创作" : "创建账号"}</h2></div>
        <div className="auth-rise space-y-1" style={{ animationDelay: "440ms" }}><Label htmlFor="username" className="text-muted-foreground">用户名</Label>
          <Input id="username" className="auth-line" autoComplete="username" required minLength={2} maxLength={32} placeholder="至少 2 位，支持中文" disabled={busy} value={username} onChange={(e) => setUsername(e.target.value)} /></div>
        <div className="auth-rise space-y-1" style={{ animationDelay: "520ms" }}><Label htmlFor="pw" className="text-muted-foreground">密码</Label>
          <Input id="pw" className="auth-line" type="password" autoComplete="new-password" required minLength={6} maxLength={128} placeholder="至少 6 位" disabled={busy} value={password} onChange={(e) => setPassword(e.target.value)} /></div>
        {mode === "up" && <div className="auth-rise space-y-1"><Label htmlFor="confirm-pw" className="text-muted-foreground">确认密码</Label>
          <Input id="confirm-pw" className="auth-line" type="password" autoComplete="new-password" required maxLength={128} placeholder="再次输入密码" disabled={busy} value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} /></div>}
        <label className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
          <input type="checkbox" className="mt-0.5 h-4 w-4 shrink-0 accent-primary" checked={agreed} disabled={busy} onChange={(e) => setAgreed(e.target.checked)} />
          <span>我已阅读并同意<a href="/terms#terms" target="_blank" rel="noreferrer" className="text-foreground underline underline-offset-2">《用户协议》</a>和<a href="/terms#privacy" target="_blank" rel="noreferrer" className="text-foreground underline underline-offset-2">《隐私政策》</a></span>
        </label>
        {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}
        <div className="auth-rise space-y-4" style={{ animationDelay: "600ms" }}>
          <Button type="submit" variant="action" className="h-11 w-full" disabled={busy}>{busy ? "请稍候…" : mode === "in" ? "进入创作" : "注册并进入"}</Button>
          <Button type="button" variant="ghost" disabled={busy} onClick={switchMode} className="w-full text-center text-sm text-muted-foreground transition-colors hover:text-foreground">
            {mode === "in" ? "还没有账号？创建一个" : "已有账号？直接进入"}
          </Button>
          {mode === "in" && <Button type="button" variant="ghost" disabled={busy} onClick={() => setForgotOpen(true)} className="w-full text-center text-sm text-muted-foreground hover:text-foreground">忘记密码？</Button>}
          {playError && <Button type="button" variant="ghost" onClick={() => { void videoRef.current?.play().then(() => setPlayError(false)).catch(() => setPlayError(true)); }}>播放背景视频</Button>}
        </div>
      </form>}
      <ForgotPasswordDialog open={forgotOpen} onOpenChange={setForgotOpen} onDone={(name) => { setForgotOpen(false); if (name) setUsername(name); setPassword(""); }} />
      {ended && <p className="auth-disclaimer pointer-events-none absolute inset-x-0 bottom-3 z-10 mx-auto w-full whitespace-normal px-3 text-center text-[10px] leading-relaxed sm:truncate sm:whitespace-nowrap sm:text-[11px] sm:leading-normal text-muted-foreground">
        声明：画面中第三方模型名称及图标的权利归各自所有者，仅作功能示意，本站与相关厂商无隶属、授权、合作或代言关系。
      </p>}
    </main>
  );
}
