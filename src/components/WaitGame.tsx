import { useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, Info, Maximize2, Minimize2, Trophy, X } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { saveWaitGame } from "@/hooks/use-wait-game";
import { supabase } from "@/integrations/supabase/client";

type Board = { top: { name: string; best: number }[]; mine: number | null; rank: number };
type Kind = "success" | "error" | "info";
type Notice = { id: number; kind: Kind; text: string };

const H = 144; // world height; visible width follows the viewport without stretching artwork
const PW = 8, PH = 11;
const PLAYER_X = 52;
const MAX_JUMPS = 3; // consecutive jumps before landing again
const RES = 3; // fixed backing resolution (art px × 3): sharp pixels, tiny fill cost at any window size
const STEP = 1 / 120; // fixed physics step (seconds); rendering follows the screen's own refresh rate

/* While the game is open, every notice stays inside it until the player dismisses it. */
let openCount = 0;
const NOTICE_EVENT = "szs-wait-game-notice";
export function gameNotice(message: string, kind: Kind = "success") {
  if (openCount <= 0) return false;
  window.dispatchEvent(new CustomEvent(NOTICE_EVENT, { detail: { message, kind } }));
  return true;
}

const C = {
  sky1: "#1c1240", sky2: "#2f1d63", sky3: "#46308a", haze: "#5a4bb0", star: "#e9e2ff",
  ruin: "#3a2f86", ruin2: "#4a3d9e", glow: "#ff7a3d", glow2: "#ffb066", tree: "#141038", tree2: "#1f1a52",
  mist: "#6f7fd6", rock: "#1a2440", rockHi: "#2b3d63", moss: "#2f8f7a", mossHi: "#58d0b0", ice: "#7fe3f5", iceHi: "#d6fbff", iceDk: "#3aa6c8",
  cloak: "#c8344a", cloakDk: "#8a1f36", skin: "#d9c3b0", eye: "#7ff6ff", boot: "#2a2140", ember: "#ffcf5a", water: "#2a3f8f", waterHi: "#7fa7ff",
};

type Isle = { x: number; y: number; w: number; seed: number }; // x in world distance

export function WaitGameDialog({ open, onOpenChange, status }: { open: boolean; onOpenChange: (o: boolean) => void; status?: string | undefined }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const scoreEl = useRef<HTMLSpanElement>(null);
  const [best, setBest] = useState(0);
  const [over, setOver] = useState(false);
  const [big, setBig] = useState(false);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [board, setBoard] = useState<Board | null>(null);
  const input = useRef({ down: false, pressed: false });

  const push = (text: string, kind: Kind) => setNotices((n) => [...n, { id: Date.now() + Math.random(), kind, text }]);
  const loadBoard = async () => { const { data } = await supabase.rpc("game_leaderboard"); if (data) setBoard(data as unknown as Board); };
  const submitScore = async (n: number) => { if (n > 0) await supabase.rpc("submit_game_score", { _score: n }); void loadBoard(); };

  // Route all site notices into the game while it is open; restore on close.
  useEffect(() => {
    if (!open) { setNotices([]); return; }
    openCount++; void loadBoard(); document.documentElement.classList.add("wait-game-open");
    const on = (e: Event) => { const d = (e as CustomEvent<{ message: string; kind: Kind }>).detail; push(d.message, d.kind); };
    window.addEventListener(NOTICE_EVENT, on);
    const t = toast as unknown as Record<string, (m: unknown, o?: unknown) => unknown>;
    const orig = { success: t["success"], error: t["error"], info: t["info"], warning: t["warning"] };
    const wrap = (kind: Kind) => (m: unknown) => { push(String(m), kind); return 0; };
    t["success"] = wrap("success"); t["error"] = wrap("error"); t["info"] = wrap("info"); t["warning"] = wrap("error");
    return () => { openCount--; document.documentElement.classList.remove("wait-game-open"); window.removeEventListener(NOTICE_EVENT, on); Object.assign(t, orig); };
  }, [open]);

  // Watch the player's own tasks so finished, failed or refunded work is announced even from the background.
  useEffect(() => {
    if (!open) return;
    const seen = new Map<string, string>();
    let first = true, alive = true;
    const label = (s: string) => s === "completed" ? "已生成好" : s === "failed" ? "生成失败" : s === "expired" ? "已过期" : null;
    const poll = async () => {
      const since = new Date(Date.now() - 6 * 3600e3).toISOString();
      const [v, i] = await Promise.all([
        supabase.from("generations").select("id,status,refunded,model_name").gte("created_at", since).order("created_at", { ascending: false }).limit(30),
        supabase.from("image_generations").select("id,status,refunded,model_name").gte("created_at", since).order("created_at", { ascending: false }).limit(30),
      ]);
      if (!alive) return;
      const rows = [...(v.data ?? []).map((r) => ({ ...r, type: "视频", refunded: r.refunded ? 1 : 0 })), ...(i.data ?? []).map((r) => ({ ...r, type: "图片", refunded: Number(r.refunded) }))];
      for (const r of rows) {
        const key = `${r.status}|${r.refunded}`;
        const prev = seen.get(r.id);
        seen.set(r.id, key);
        if (first || prev === key) continue;
        const name = r.model_name ? `「${r.model_name}」` : "";
        const l = label(r.status);
        if (l) push(`${r.type}任务${name}${l}${r.refunded ? "，积分已退回" : ""}`, r.status === "completed" ? "success" : "error");
        else if (r.refunded && !prev?.endsWith(String(r.refunded))) push(`${r.type}任务${name}积分已退回`, "info");
      }
      first = false;
    };
    void poll();
    const id = setInterval(poll, 5000);
    return () => { alive = false; clearInterval(id); };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    let raf = 0, alive = true, ctx: CanvasRenderingContext2D | null = null, S = 4, W = 256;
    const reset = () => ({ isles: [{ x: -10, y: 108, w: 170, seed: 1 }] as Isle[], py: 108 - PH, ppy: 108 - PH, vy: 0, grounded: true, jumps: 0, speed: 54, dist: 0, pdist: 0, dead: false, t: 0 });
    let s = reset();
    const fit = () => {
      const el = canvas.current; if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.height <= 0) return;
      W = Math.round(H * rect.width / rect.height);
      const w = W * RES, h = H * RES;
      if (!ctx || el.width !== w || el.height !== h) { el.width = w; el.height = h; ctx = el.getContext("2d", { alpha: false }) as CanvasRenderingContext2D | null; }
      S = RES;
    };
    function spawn() {
      const last = s.isles[s.isles.length - 1]!;
      const hard = Math.min(1, s.dist / 6000); // easy start, steadily (but fairly) harder up to ~600 m
      const gap = 16 + hard * 10 + Math.random() * (12 + hard * 22);
      const y = Math.max(56, Math.min(124, last.y + (Math.random() * 2 - 1) * (16 + hard * 20)));
      const w = Math.round(66 - hard * 34 + Math.random() * (30 - hard * 8));
      s.isles.push({ x: last.x + last.w + gap, y: Math.round(y), w, seed: Math.floor(Math.random() * 1000) });
    }
    function step(dt: number) {
      const i = input.current;
      s.ppy = s.py; s.pdist = s.dist;
      if (s.dead) { if (i.pressed) { s = reset(); setOver(false); } i.pressed = false; return; }
      if (i.pressed) {
        if (s.jumps < MAX_JUMPS) { s.vy = s.grounded ? -165 : Math.max(Math.min(s.vy, 0) - 125, -200); s.jumps++; s.grounded = false; }
        i.pressed = false;
      }
      const g = i.down && s.vy < 0 ? 300 : 600;
      s.vy = Math.min(s.vy + g * dt, 210);
      const prevBottom = s.py + PH;
      s.py += s.vy * dt;
      s.dist += s.speed * dt;
      s.speed = Math.min(118, 56 + s.dist / 110);
      s.t += dt;
      s.isles = s.isles.filter((c) => c.x + c.w - s.dist > -8);
      while (s.isles[s.isles.length - 1]!.x - s.dist < W + 24) spawn();
      s.grounded = false;
      if (s.vy >= 0) for (const c of s.isles) {
        const cx = c.x - s.dist;
        if (PLAYER_X + PW > cx + 2 && PLAYER_X < cx + c.w - 2 && prevBottom <= c.y + 1.5 && s.py + PH >= c.y) { s.py = c.y - PH; s.vy = 0; s.grounded = true; s.jumps = 0; break; }
      }
      if (s.py < 2) { s.py = 2; s.vy = Math.max(s.vy, 0); }
      if (s.py > H + 6) { s.dead = true; setOver(true); const n = Math.floor(s.dist / 10); setBest((b) => Math.max(b, n)); void submitScore(n); }
    }
    // Draw in device pixels so motion is sub-art-pixel smooth while edges stay crisp.
    const r = (x: number, y: number, w: number, h: number, c: string) => {
      const X = Math.round(x * S), Y = Math.round(y * S);
      ctx!.fillStyle = c; ctx!.fillRect(X, Y, Math.round((x + w) * S) - X, Math.round((y + h) * S) - Y);
    };
    const wrap = (v: number, span: number) => ((v % span) + span) % span;
    function draw(a: number) {
      const cam = s.pdist + (s.dist - s.pdist) * a, py = s.ppy + (s.py - s.ppy) * a, t = s.t;
      // dusk sky bands + stars
      r(0, 0, W, 40, C.sky1); r(0, 40, W, 36, C.sky2); r(0, 76, W, H - 76, C.sky3);
      for (let k = 0; k < 60; k++) { const x = wrap(k * 37.3 - cam * 0.02, W), y = (k * 53) % 70; if ((k + Math.floor(t * 2)) % 9) r(x, y, k % 5 ? 1 : 2, k % 5 ? 1 : 2, C.star); }
      // far domed ruin with glowing windows
      const rx = wrap(60 - cam * 0.06, W + 140) - 70;
      r(rx, 40, 46, 80, C.ruin); r(rx + 4, 30, 38, 10, C.ruin); r(rx + 10, 24, 26, 6, C.ruin); r(rx + 16, 20, 14, 4, C.ruin);
      r(rx + 22, 32, 4, 6, C.glow); r(rx + 30, 30, 3, 5, C.glow);
      for (let k = 0; k < 5; k++) r(rx + 8 + k * 7, 62, 3, 12, k % 2 ? C.glow2 : C.glow);
      r(rx - 30, 70, 30, 50, C.ruin2); r(rx + 46, 58, 30, 62, C.ruin2);
      // giant silhouette tree
      const tx = wrap(170 - cam * 0.12, W + 200) - 100;
      r(tx + 30, 30, 10, 100, C.tree); r(tx + 24, 110, 22, 20, C.tree);
      r(tx, 6, 72, 26, C.tree); r(tx + 8, 0, 56, 8, C.tree); r(tx - 8, 18, 20, 10, C.tree2); r(tx + 62, 16, 22, 10, C.tree2);
      for (let k = 0; k < 6; k++) r(tx + 6 + k * 11, 32, 1, 8 + (k * 5) % 12, C.tree);
      // mist layers
      ctx!.globalAlpha = 0.35; r(0, 92, W, 20, C.mist); ctx!.globalAlpha = 0.2; r(0, 80, W, 14, C.haze); ctx!.globalAlpha = 1;
      // drifting embers / glowing orbs
      for (let k = 0; k < 12; k++) { const x = wrap(k * 41 - cam * 0.4 + Math.sin(t + k) * 6, W), y = 30 + ((k * 29 + t * 8 * (1 + (k % 3))) % 90); ctx!.globalAlpha = 0.5 + 0.5 * Math.sin(t * 3 + k); r(x, H - y, 1, 1, k % 3 ? C.ember : C.ice); }
      ctx!.globalAlpha = 1;
      // water
      r(0, H - 6, W, 6, C.water); for (let x = wrap(-cam * 0.5, 16) - 16; x < W; x += 16) r(x, H - 6, 7, 1, C.waterHi);
      for (const c of s.isles) {
        const x = c.x - cam, y = c.y, w = c.w;
        if (x > W || x + w < -4) continue;
        if (c.seed % 4 === 0) {
          // floating ice crystal ledge
          r(x, y, w, 3, C.iceHi); r(x, y + 3, w, 3, C.ice);
          for (let k = 1; k < w - 2; k += 4) { const h = 3 + ((k * 7 + c.seed) % 7); r(x + k, y + 6, 3, h, C.ice); r(x + k + 1, y + 6 + h, 1, 2, C.iceDk); }
          ctx!.globalAlpha = 0.25; r(x - 2, y - 2, w + 4, 2, C.iceHi); ctx!.globalAlpha = 1;
        } else {
          // dark mossy stone ledge
          r(x, y + 3, w, 8, C.rock); r(x + 3, y + 11, w - 6, 5, C.rock); r(x + 8, y + 16, w - 16, 3, C.rock);
          for (let k = 3; k < w - 4; k += 8) r(x + k + (c.seed % 3), y + 6 + ((k + c.seed) % 3) * 2, 3, 1, C.rockHi);
          r(x - 1, y, w + 2, 3, C.moss); r(x, y, w, 1, C.mossHi);
          for (let k = 2; k < w - 2; k += 6) r(x + k, y + 3, 1, 1 + ((k + c.seed) % 4), C.moss);
          if (c.seed % 5 === 1) { r(x + 6, y - 4, 1, 4, C.mossHi); r(x + 9, y - 3, 1, 3, C.mossHi); }
          if (c.seed % 5 === 2 && w > 40) { r(x + w - 10, y - 6, 2, 6, C.rockHi); ctx!.globalAlpha = 0.6 + 0.4 * Math.sin(t * 5 + c.seed); r(x + w - 11, y - 9, 4, 3, C.glow2); ctx!.globalAlpha = 1; }
        }
      }
      // hooded wanderer (original design): red cloak, glowing cyan eye
      const x = PLAYER_X, y = py, f = s.grounded ? Math.floor(t * 10) % 2 : 2;
      r(x + 1, y, 6, 2, C.cloakDk); r(x, y + 2, 8, 4, C.cloakDk); r(x + 2, y + 3, 4, 2, C.boot); r(x + 5, y + 3, 1, 1, C.eye);
      ctx!.globalAlpha = 0.35; r(x + 4, y + 2, 3, 3, C.eye); ctx!.globalAlpha = 1;
      r(x + 1, y + 6, 6, 3, C.cloak); const flap = Math.floor(t * 8) % 2; r(x - 2 - flap, y + 5, 3, 3, C.cloak); r(x - 3 - flap, y + 7, 2, 2, C.cloakDk);
      r(x + 6, y + 6, 1, 2, C.skin);
      if (f === 0) { r(x + 1, y + 9, 2, 2, C.boot); r(x + 5, y + 9, 2, 1, C.boot); }
      else if (f === 1) { r(x + 2, y + 9, 2, 1, C.boot); r(x + 5, y + 9, 2, 2, C.boot); }
      else { r(x, y + 9, 2, 1, C.boot); r(x + 6, y + 8, 2, 1, C.boot); }
      for (let k = 0; k < MAX_JUMPS - s.jumps; k++) r(x + 1 + k * 3, y - 4, 2, 1, C.eye);
    }
    let last = performance.now(), acc = 0, shown = -1;
    function loop(now: number) {
      if (!alive) return;
      acc += Math.min(0.1, (now - last) / 1000); last = now;
      while (acc >= STEP) { step(STEP); acc -= STEP; }
      if (ctx) { ctx.imageSmoothingEnabled = false; draw(acc / STEP); }
      const sc = Math.floor(s.dist / 10);
      if (sc !== shown && scoreEl.current) { shown = sc; scoreEl.current.textContent = String(sc); } // no React re-render per frame
      raf = requestAnimationFrame(loop);
    }
    const observer = new ResizeObserver(fit);
    const start = requestAnimationFrame(() => { if (!canvas.current) return; fit(); observer.observe(canvas.current); last = performance.now(); raf = requestAnimationFrame(loop); });
    return () => { alive = false; observer.disconnect(); cancelAnimationFrame(start); cancelAnimationFrame(raf); };
  }, [open]);

  const press = (e: React.PointerEvent) => { e.preventDefault(); input.current.down = true; input.current.pressed = true; };
  const release = () => { input.current.down = false; };
  useEffect(() => {
    if (!open) return;
    const kd = (e: KeyboardEvent) => { if (e.code === "Space" && !e.repeat) { e.preventDefault(); input.current.down = true; input.current.pressed = true; } };
    const ku = (e: KeyboardEvent) => { if (e.code === "Space") input.current.down = false; };
    window.addEventListener("keydown", kd); window.addEventListener("keyup", ku);
    return () => { window.removeEventListener("keydown", kd); window.removeEventListener("keyup", ku); };
  }, [open]);

  const Icon = { success: CheckCircle2, error: AlertTriangle, info: Info };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn("wait-game-dialog w-[calc(100%-1rem)] gap-3 p-3 sm:p-4 transition-[max-width] duration-200", big ? "max-w-[min(96vw,1240px)]" : "max-w-[min(96vw,760px)]")}>
        <DialogHeader className="min-w-0 pr-8 text-left sm:text-left">
          <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
            <DialogTitle className="truncate text-base">闲暇小游戏</DialogTitle>
            <Popover>
              <PopoverTrigger asChild><Button variant="ghost" size="sm" className="h-7 shrink-0 gap-1 px-2 text-xs" onClick={() => void loadBoard()}><Trophy className="h-3.5 w-3.5" />全站排行</Button></PopoverTrigger>
              <PopoverContent align="end" className="w-64 max-w-[calc(100vw-2rem)] p-3" aria-label="全站前十名">
                <h3 className="mb-2 text-sm font-semibold">全站前十名</h3>
                {!board ? <p className="text-xs text-muted-foreground">加载中…</p> : board.top.length === 0 ? <p className="text-xs text-muted-foreground">暂时还没人上榜</p> : <ol className="max-h-[min(360px,55dvh)] space-y-2 overflow-y-auto">{board.top.slice(0, 10).map((t, i) => <li key={i} className="grid grid-cols-[1.5rem_minmax(0,1fr)_auto] items-center gap-2 text-xs"><span className="font-mono text-muted-foreground">{i + 1}</span><span className="min-w-0 break-words">{t.name}</span><span className="shrink-0 font-mono">{t.best} 米</span></li>)}</ol>}
              </PopoverContent>
            </Popover>
          </div>
          <DialogDescription className={cn("break-words text-xs", !status && "sr-only")}>{status || "等待时的闲暇小游戏"}</DialogDescription>
        </DialogHeader>
        {notices.length > 0 && <div className="flex max-h-32 flex-col gap-1.5">
          {notices.length > 1 && <Button variant="ghost" size="sm" className="game-notice game-notice-info h-auto self-end shrink-0 rounded-md border px-2 py-0.5 text-xs" onClick={() => setNotices([])}>全部清除（{notices.length}）</Button>}
          <div className="flex min-h-0 flex-col gap-1.5 overflow-y-auto pr-0.5">{[...notices].reverse().map((n) => { const I = Icon[n.kind]; return (
            <div key={n.id} className={cn("game-notice flex items-start gap-2 rounded-md border px-2.5 py-1.5 text-xs shadow-sm", `game-notice-${n.kind}`)}>
              <I className="mt-px h-3.5 w-3.5 shrink-0" /><span className="flex-1 leading-snug">{n.text}</span>
              <Button variant="ghost" size="icon" type="button" aria-label="关闭提示" className="h-4 w-4 shrink-0 rounded p-0.5 opacity-70 hover:opacity-100" onClick={() => setNotices((l) => l.filter((x) => x.id !== n.id))}><X className="h-3 w-3" /></Button>
            </div>); })}</div>
        </div>}
        <div className="relative select-none touch-none overflow-hidden rounded-lg border" onPointerDown={press} onPointerUp={release} onPointerLeave={release} onPointerCancel={release}>
          <canvas ref={canvas} className="block aspect-[4/3] w-full sm:aspect-video [image-rendering:pixelated]" />
          <div className="game-hud pointer-events-none absolute left-2 top-2 rounded px-1.5 py-0.5 font-mono text-xs"><span ref={scoreEl}>0</span> 米 · 最高 {best}</div>
          <Button variant="ghost" size="icon" type="button" aria-label={big ? "缩小" : "放大"} title={big ? "缩小" : "放大"} onPointerDown={(e) => e.stopPropagation()} onClick={() => setBig((b) => !b)} className="game-hud absolute right-2 top-2 h-7 w-7 rounded-md">{big ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}</Button>
          {!over && <div className="game-hud pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded px-2 py-1 text-xs">点击跳跃 · 最多连跳 3 下</div>}
          {over && <div className="game-hud pointer-events-none absolute inset-0 grid place-items-center text-sm font-medium">掉下去了！点击重新开始</div>}
        </div>
        <div className="min-w-0 border-b border-border px-1 pb-2 text-xs text-muted-foreground">{!board ? "个人排名加载中…" : board.mine != null ? `我的排名：第 ${board.rank} 名 · 最高 ${board.mine} 米` : "我的排名：暂无成绩"}</div>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
          <Button variant="ghost" size="sm" title="可在设置里重新打开" className="justify-self-start text-destructive hover:bg-destructive/10 hover:text-destructive" onClick={() => { saveWaitGame(false); onOpenChange(false); }}>不再显示</Button>
          <Button size="sm" onClick={() => onOpenChange(false)}>关闭</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
