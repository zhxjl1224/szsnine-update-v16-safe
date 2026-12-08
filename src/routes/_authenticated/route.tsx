import { createFileRoute, Outlet, redirect, useLocation } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { AiLabelWelcome } from "@/hooks/use-ai-label";
import { SideNav } from "@/components/SideNav";
import { AdminGuardGate } from "@/components/AdminGuard";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) throw redirect({ to: "/auth" });
  },
  component: AuthedLayout,
});

function AuthedLayout() {
  const { pathname } = useLocation();
  return (
    <div className="studio-shell flex min-h-[calc(100vh-3.5rem)] flex-col sm:flex-row">
      <SideNav />
      <AiLabelWelcome />
      <AdminGuardGate />
      <div className="studio-content min-w-0 flex-1">
        <div key={pathname} className="studio-reveal"><Outlet /></div>
      </div>
    </div>
  );
}
