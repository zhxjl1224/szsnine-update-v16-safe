import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { LogOut, Moon, Sun, Palette } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useProfile, useSession } from "@/hooks/use-session";
import { Announcement } from "@/components/Announcement";
import { ModelChangeNotice } from "@/components/ModelChangeNotice";
import { AdminAlerts } from "@/components/AdminAlerts";
import { VipBadge } from "@/components/VipBadge";
import { useStudioTheme } from "@/components/StudioThemeProvider";
import { nextTheme } from "@/lib/studio-theme";

export function SiteHeader() {
  const { user } = useSession();
  const { credits, isAdmin, vip } = useProfile(user?.id);
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { theme, setTheme } = useStudioTheme();
  const onAuth = useLocation({ select: (l) => l.pathname === "/auth" });

  const signOut = async () => {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  };

  return (
    <header className={onAuth ? "absolute inset-x-0 top-0 z-30" : "studio-header sticky top-0 z-30 border-b backdrop-blur"}>
      <div className="grid min-h-14 grid-cols-[minmax(0,1fr)_auto] items-center gap-1 px-2 sm:flex sm:gap-4 sm:px-7">
        <div className="flex min-w-0 shrink-0 items-center">
        <Link to="/" className="flex min-w-0 shrink-0 items-center gap-2 font-display text-lg font-semibold">
          <img
            src={"/site-logo.png"}
            alt="Szsnine 标志"
            className="h-8 w-8 shrink-0 rounded-lg object-cover ring-1 ring-border"
          />
        </Link>
        {!onAuth && <Announcement />}
        </div>
        <div className="ml-auto flex min-w-0 items-center gap-0.5 sm:gap-2">
          {onAuth ? null : user ? (
            <>
              <ModelChangeNotice key={user.id} enabled={isAdmin} userId={user.id} />
              <AdminAlerts key={`alerts-${user.id}`} enabled={isAdmin} userId={user.id} />
              {!onAuth && <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0 sm:h-9 sm:w-9" aria-label={theme === "dark" ? "切换白色主题" : theme === "light" ? "恢复默认主题" : "切换黑色主题"} title={theme === "dark" ? "切换白色主题" : theme === "light" ? "恢复默认主题" : "切换黑色主题"} onClick={() => setTheme(nextTheme(theme))}>{theme === "dark" ? <Sun className="h-4 w-4" /> : theme === "light" ? <Palette className="h-4 w-4" /> : <Moon className="h-4 w-4" />}</Button>}
              {vip && <VipBadge />}
              <Link to="/wallet" className="site-credits inline-flex min-w-0 items-center whitespace-nowrap gap-1 rounded-full px-1.5 py-1 text-xs font-semibold sm:px-3 sm:text-sm" title={credits == null ? "积分加载中" : `${credits.toFixed(1)} 积分`}>
                <span className="truncate">
                {credits == null ? "…" : credits.toFixed(1)} 积分
                </span>
              </Link>
              <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0 sm:h-9 sm:w-9" onClick={signOut} aria-label="退出登录"><LogOut className="h-4 w-4" /></Button>
            </>
          ) : (
            <Button asChild size="sm"><Link to="/auth">登录 / 注册</Link></Button>
          )}
        </div>
      </div>
    </header>
  );
}
