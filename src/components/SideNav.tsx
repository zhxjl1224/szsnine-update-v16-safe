import { useCallback, useState } from "react";
import { useMobileNavSwipe } from "@/hooks/use-mobile-nav-swipe";
import { Link, useLocation } from "@tanstack/react-router";
import { Clapperboard, Infinity as InfinityIcon, Film, Image as ImageIcon, Menu, MessageCircle, Phone, Settings, Wallet, Code2 } from "lucide-react";
import { useProfile, useSession } from "@/hooks/use-session";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

const link =
  "studio-nav-link flex shrink-0 items-center gap-3 whitespace-nowrap rounded-2xl px-4 py-3 text-sm text-foreground/75";
const active = {
  className:
    "studio-nav-link studio-nav-active flex shrink-0 items-center gap-3 whitespace-nowrap rounded-2xl px-4 py-3 text-sm font-medium",
};

export function SideNav() {
  const { user } = useSession();
  const { isAdmin } = useProfile(user?.id);
  const [menuOpen, setMenuOpen] = useState(false);
  const openMenu = useCallback(() => setMenuOpen(true), []);
  useMobileNavSwipe(menuOpen, openMenu);
  const { pathname } = useLocation();
  const pageTitle = pathname === "/canvas" ? "无限画布" : pathname === "/settings" ? "设置" : pathname === "/api-docs" ? "API 接入" : pathname === "/images" ? "图片创作" : pathname === "/history" ? "我的作品" : pathname === "/wallet" ? "充值" : pathname === "/admin" ? "后台" : "视频创作";
  const closeMenu = () => setMenuOpen(false);

  const items = (
    <>
      <Link to="/create" className={link} activeProps={active} onClick={closeMenu}>
        <Clapperboard className="h-[17px] w-[17px] shrink-0" strokeWidth={1.5} />
        视频创作
      </Link>
      <Link to="/images" className={link} activeProps={active} onClick={closeMenu}>
        <ImageIcon className="h-[17px] w-[17px] shrink-0" strokeWidth={1.5} />
        图片创作
      </Link>
      <Link to="/canvas" className={link} activeProps={active} onClick={closeMenu}>
        <InfinityIcon className="h-[17px] w-[17px] shrink-0" strokeWidth={1.5} />
        无限画布
      </Link>
      <Link to="/history" className={link} activeProps={active} onClick={closeMenu}>
        <Film className="h-[17px] w-[17px] shrink-0" strokeWidth={1.5} />
        我的作品
      </Link>
      <Link to="/wallet" className={link} activeProps={active} onClick={closeMenu}>
        <Wallet className="h-[17px] w-[17px] shrink-0" strokeWidth={1.5} />
        充值
      </Link>
      <Link to="/api-docs" className={link} activeProps={active} onClick={closeMenu}>
        <Code2 className="h-[17px] w-[17px] shrink-0" strokeWidth={1.5} />API 接入
      </Link>
      <Link to="/settings" className={link} activeProps={active} onClick={closeMenu}>
        <Settings className="h-[17px] w-[17px] shrink-0" strokeWidth={1.5} />设置
      </Link>
      <Dialog>
        <DialogTrigger asChild>
          <Button variant="ghost" className={`${link} h-auto w-full justify-start gap-3 font-normal`}>
            <MessageCircle className="h-[17px] w-[17px] shrink-0" strokeWidth={1.5} />
            联系管理员
          </Button>
        </DialogTrigger>
        <DialogContent className="w-[calc(100%-2rem)] max-w-sm rounded-lg">
          <DialogHeader>
            <DialogTitle>                  联系管理员</DialogTitle>
            <DialogDescription>             （非必要情况请加微信等待）</DialogDescription>
          </DialogHeader>
          <dl className="space-y-5 text-sm">
            <div className="space-y-2">
              <dt className="flex items-center gap-2 text-muted-foreground"><MessageCircle className="h-4 w-4" />微信</dt>
              <dd className="select-text text-base text-foreground">17585316134</dd>
            </div>
            <div className="space-y-2">
              <dt className="flex items-center gap-2 text-muted-foreground"><Phone className="h-4 w-4" />电话</dt>
              <dd className="flex flex-wrap items-center gap-1 text-base text-foreground">
                <a href="tel:17585316134" className="hover:text-primary-accent">17585316134</a>
                <span>/</span>
                <a href="tel:17684029367" className="hover:text-primary-accent">17684029367</a>
              </dd>
            </div>
          </dl>
        </DialogContent>
      </Dialog>
      {isAdmin && (
        <Link to="/admin" className={link} activeProps={active} onClick={closeMenu}>
          <Settings className="h-[17px] w-[17px] shrink-0" strokeWidth={1.5} />
          后台
        </Link>
      )}
    </>
  );

  return (
    <>
      <aside className="studio-sidebar sticky top-14 hidden h-[calc(100vh-3.5rem)] w-52 shrink-0 px-4 pt-3 pb-8 sm:block lg:pt-4">
        <nav aria-label="主导航" className="space-y-2">{items}</nav>
      </aside>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 py-2 sm:hidden">
        <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
          <SheetTrigger asChild>
            <Button variant="ghost" size="icon" className="fixed left-2 top-14 z-40 h-9 w-auto shrink-0 gap-1.5 rounded-md bg-background/95 px-2 backdrop-blur" aria-label="打开导航菜单" title="导航菜单">
              <Menu className="h-5 w-5" /><span className="text-sm">导航菜单</span>
            </Button>
          </SheetTrigger>
          <SheetContent side="left" aria-describedby={undefined} className="w-[78%] max-w-xs overflow-y-auto border-border px-4 pt-6 motion-reduce:animate-none motion-reduce:transition-none">
            <SheetHeader className="mb-6 text-left">
              <SheetTitle>Szsnine</SheetTitle>
            </SheetHeader>
            <nav aria-label="手机导航" className="studio-sidebar space-y-2">{items}</nav>
          </SheetContent>
        </Sheet>
        <span aria-hidden="true" className="h-9 w-28" />
        <span className="min-w-0 truncate text-right text-sm font-medium">{pageTitle}</span>
      </div>
    </>
  );
}
