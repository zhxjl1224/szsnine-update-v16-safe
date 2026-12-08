import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, Minus, Plus, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { adminModelPricing, adminPublishModel, adminScanModels } from "@/lib/app.functions";
import { autoUnitPrice } from "@/lib/pricing";
import { modelCatalog } from "@/lib/model-catalog";
import type { QoraModel } from "@/lib/pricing";
import { ModelMargin } from "@/components/ModelMargin";
import { stepPrice } from "@/lib/price-step";
import { CHANNEL_C_IMAGE_IDS } from "@/lib/channel-c";

export const MODEL_PRICING_KEY = ["admin-model-pricing"];
const STATUS: Record<string, { label: string; cls: string }> = {
  new: { label: "上新待确认", cls: "bg-primary/15 text-primary-accent" },
  paused: { label: "改价已暂停", cls: "bg-destructive/15 text-destructive" },
  published: { label: "已发布", cls: "bg-muted text-muted-foreground" },
};

export function PriceStepInput({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return <label className="flex items-center gap-2 text-sm"><span>每次调整</span><Input aria-label="每次调整积分" inputMode="decimal" className="h-8 w-24" value={value} onChange={e => onChange(e.target.value)} /><span className="text-muted-foreground">积分</span></label>;
}

export const OPEN_MODEL_NOTICE = "szsnine:open-model-notice";

/** Shared one-click scan: refreshes all channels; opens the 模型变动 window when anything awaits pricing. */
export function useModelScan(openNoticeOnPending = false) {
  const queryClient = useQueryClient();
  const scanFn = useServerFn(adminScanModels);
  const load = useServerFn(adminModelPricing);
  return useMutation({
    mutationFn: () => scanFn(),
    onSuccess: async ({ results }) => {
      await queryClient.invalidateQueries({ queryKey: ["models"] });
      const fresh = await queryClient.fetchQuery({ queryKey: MODEL_PRICING_KEY, queryFn: () => load(), staleTime: 0 });
      const failed = results.filter((r) => !r.ok).map((r) => r.label);
      const msg = results.map((r) => `${r.label} ${r.ok ? r.count : "失败"}`).join("，");
      if (failed.length) toast.warning(`检测完成，${failed.join("、")}暂时连不上`, { description: msg });
      else toast.success("检测完成", { description: msg });
      if (openNoticeOnPending && fresh.rows.some((r) => r.status !== "published")) window.dispatchEvent(new Event(OPEN_MODEL_NOTICE));
    },
    onError: () => toast.error("检测失败，请稍后再试"),
  });
}

export function useModelPricing(enabled = true) {
  const load = useServerFn(adminModelPricing);
  return useQuery({ queryKey: MODEL_PRICING_KEY, queryFn: () => load(), enabled, retry: false, staleTime: 60_000 });
}

export function ModelPricingPanel({ pendingOnly = false }: { pendingOnly?: boolean }) {
  const { data, isLoading, error } = useModelPricing();
  if (isLoading) return <div className="grid place-items-center py-10"><Loader2 className="h-5 w-5 animate-spin text-primary-accent" /></div>;
  if (error || !data) return <p className="py-6 text-center text-sm text-muted-foreground">读取失败，请刷新</p>;
  return <Grouped data={data} pendingOnly={pendingOnly} />;
}

function Grouped({ data, pendingOnly }: { data: NonNullable<ReturnType<typeof useModelPricing>["data"]>; pendingOnly: boolean }) {
  const all = data.rows.filter((r) => !pendingOnly || r.status !== "published");
  const sources = (["A", "B", "C", "D", "I"] as const).filter((s) => all.some((r) => r.source === s));
  const [src, setSrc] = useState<string>("");
  const [step, setStep] = useState("1");
  const scan = useModelScan(true);
  const cur = sources.includes(src as "A") ? src : sources[0] ?? "";
  const rows = all.filter((r) => r.source === cur);
  const tax = new Map(modelCatalog(rows.map((r) => ({ id: r.model_id, name: r.name, source: r.source }) as unknown as QoraModel)).map((m) => [m.id, `${m.series} ${m.version === "未分类" ? "" : m.version}`.trim()]));
  const groups = new Map<string, Row[]>();
  for (const r of rows) { const g = tax.get(r.model_id) ?? "其他"; groups.set(g, [...(groups.get(g) ?? []), r]); }
  const sorted = [...groups.entries()].sort((a, b) => Number(a[0].startsWith("其他")) - Number(b[0].startsWith("其他")) || a[0].localeCompare(b[0]));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3">
        <PriceStepInput value={step} onChange={setStep} />
        {!pendingOnly && <Button size="sm" disabled={scan.isPending} onClick={() => scan.mutate()}><RefreshCw className={`h-4 w-4 ${scan.isPending ? "animate-spin" : ""}`} />{scan.isPending ? "检测中…" : "一键检测"}</Button>}
      </div>
      <p className="text-xs text-muted-foreground">人民币毛利按本站标准积分价值估算，未扣除卡密折扣、手续费及其他运营成本。</p>
      {data.errors.length > 0 && <p className="text-xs text-destructive">渠道 {data.errors.join("、")} 暂时读取失败，变动可能未检测到。</p>}
      {!all.length && <p className="py-6 text-center text-sm text-muted-foreground">{pendingOnly ? "没有待处理的模型变动" : "暂无模型"}</p>}
      {sources.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {sources.map((s) => {
            const n = all.filter((r) => r.source === s).length, p = all.filter((r) => r.source === s && r.status !== "published").length;
            return <Button key={s} size="sm" variant={s === cur ? "default" : "outline"} onClick={() => setSrc(s)}>{s === "D" ? "Muse" : s === "I" ? "图片" : `渠道${s}`} · {n}{p > 0 && <span className="ml-1 rounded-full bg-destructive px-1.5 text-[10px] text-destructive-foreground">{p}</span>}</Button>;
          })}
        </div>
      )}
      {sorted.map(([g, list]) => (
        <details key={g} open className="rounded-xl border bg-card/40">
          <summary className="cursor-pointer select-none px-4 py-2.5 text-sm font-medium">{g} <span className="text-xs text-muted-foreground">（{list.length} 个）</span></summary>
          <div className="space-y-2 px-3 pb-3">
            {list.sort((a, b) => Number(a.status === "published") - Number(b.status === "published") || a.name.localeCompare(b.name)).map((r) => <ModelRow key={`${r.source}:${r.model_id}`} row={r} markup={data.markup} step={Number(step)} />)}
          </div>
        </details>
      ))}
    </div>
  );
}

export type ModelPricingRow = Awaited<ReturnType<typeof adminModelPricing>>["rows"][number];
type Row = ModelPricingRow;

const CHANNEL_LABEL: Record<string, string> = { A: "渠道A", B: "渠道B", C: "渠道C", D: "Muse", I: "图片" };

export function ModelRow({ row, markup, step = 1 }: { row: Row; markup: number; step?: number }) {
  const publish = useServerFn(adminPublishModel);
  const qc = useQueryClient();
  const keys = row.resolutions.length ? row.resolutions : [""];
  const priced = { source: row.source as "A" | "B" | "C" | "D" | "I", id: row.model_id, billing: row.billing as "second" | "generation", prices_credits: row.upstream_prices };
  const unit = row.source === "I" || CHANNEL_C_IMAGE_IDS.some((id) => id === row.model_id) ? "积分/张" : row.billing === "second" ? "积分/秒" : "积分/条";
  const initial = () => Object.fromEntries(keys.map((k) => {
    const v = row.site_prices?.[k] ?? autoUnitPrice(priced, k, markup);
    return [k, v == null ? "" : String(Math.round(v * 1000) / 1000)];
  }));
  const [vals, setVals] = useState<Record<string, string>>(initial);
  const [busy, setBusy] = useState(false);
  const invalidStep = !Number.isFinite(step) || step <= 0;
  useEffect(() => setVals(initial()), [row.latest_fingerprint, row.status]);
  const st = STATUS[row.status] ?? { label: "已发布", cls: "bg-muted text-muted-foreground" };
  const save = async () => {
    const site_prices: Record<string, number> = {};
    for (const k of keys) { const n = Number(vals[k]); if (vals[k] === "" || !Number.isFinite(n) || n < 0) { toast.error("请填写有效价格"); return; } site_prices[k] = n; }
    setBusy(true);
    try { await publish({ data: { source: row.source as "A" | "B" | "C" | "D" | "I", model_id: row.model_id, site_prices } }); toast.success("已保存并发布"); await qc.invalidateQueries({ queryKey: MODEL_PRICING_KEY }); }
    catch (e) { toast.error((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="rounded-lg border bg-background p-3">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="rounded bg-primary/15 px-1.5 py-0.5 text-xs font-medium text-primary-accent">{CHANNEL_LABEL[row.source] ?? `渠道${row.source}`}</span>
        <span className="font-medium">{row.name}</span>
        <span className="font-mono text-xs text-muted-foreground">{row.model_id}</span>
        <span className={`ml-auto rounded-full px-2 py-0.5 text-xs ${st.cls}`}>{st.label}</span>
      </div>
      {row.change_note && row.status !== "published" && <p className="mt-1 text-xs text-muted-foreground">{row.change_note}</p>}
      <div className="mt-3 flex flex-wrap items-end gap-3">
        {keys.map((k) => (
          <div key={k} className="space-y-1 text-xs">
            <span className="block text-muted-foreground">{k || "默认"}{typeof row.upstream_prices[k] === "number" ? ` · 上游 ${row.upstream_prices[k]}` : ""}{(() => { const a = autoUnitPrice(priced, k, markup); return a == null ? "" : ` → 换算 ${Math.round(a * 1000) / 1000}`; })()}</span>
            <div className="flex items-center gap-1">
              <Button type="button" variant="outline" size="icon" className="h-8 w-8 shrink-0" disabled={busy || invalidStep || Number(vals[k] ?? "") <= 0} aria-label={`${row.name} ${k || "默认"} 减少积分`} title={invalidStep ? "请填写每次调整积分" : `减${step}积分`} onClick={() => setVals(v => ({ ...v, [k]: stepPrice(v[k] ?? "", -1, step) }))}><Minus className="h-3.5 w-3.5" /></Button>
              <Input aria-label={`${row.name} ${k || "默认"} 价格`} inputMode="decimal" className="h-8 w-20 text-center" disabled={busy} value={vals[k] ?? ""} onChange={(e) => setVals((v) => ({ ...v, [k]: e.target.value }))} />
              <Button type="button" variant="outline" size="icon" className="h-8 w-8 shrink-0" disabled={busy || invalidStep} aria-label={`${row.name} ${k || "默认"} 增加积分`} title={invalidStep ? "请填写每次调整积分" : `加${step}积分`} onClick={() => setVals(v => ({ ...v, [k]: stepPrice(v[k] ?? "", 1, step) }))}><Plus className="h-3.5 w-3.5" /></Button>
              <span className="whitespace-nowrap text-muted-foreground">{unit}</span>
            </div>
            <ModelMargin source={row.source} upstreamCredits={row.upstream_prices[k]} siteCredits={vals[k] ?? ""} unit={unit} />
          </div>
        ))}
        <Button size="sm" disabled={busy} onClick={save}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}{row.status === "published" ? "保存价格" : "定价并发布"}</Button>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {row.priced_at ? `上次修改：${new Date(row.priced_at).toLocaleString("zh-CN", { hour12: false })}` : "尚未手动修改"}
        {!row.site_prices && row.status === "published" ? " · 当前按自动换算收费（随价格倍数变化）" : ""}
      </p>
    </div>
  );
}
