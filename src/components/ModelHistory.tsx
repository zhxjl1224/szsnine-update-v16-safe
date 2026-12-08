import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ChevronLeft, ChevronRight, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { adminModelHistory } from "@/lib/model-history.functions";
import { ModelRow, PriceStepInput, useModelPricing } from "./ModelPricingPanel";

const labels = { all: "全部", new: "上新", repriced: "上游改价", baseline: "已有模型" } as const;
const formatPrices = (prices: Record<string, number> | null, billing: string | null) => prices ? `${Object.entries(prices).map(([k, v]) => `${k || "默认"} ${v}`).join(" · ")}（${billing === "second" ? "积分/秒" : "积分/次"}）` : "未保存";

export function ModelHistory() {
  const load = useServerFn(adminModelHistory);
  const [search, setSearch] = useState("");
  const [kind, setKind] = useState<keyof typeof labels>("all");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [step, setStep] = useState("1");
  const history = useQuery({ queryKey: ["admin-model-history", search, kind, page], queryFn: () => load({ data: { page, search, kind } }), retry: false });
  const pricing = useModelPricing();
  return <div className="space-y-4">
    <div className="flex items-center gap-2"><Input aria-label="搜索模型变动历史" placeholder="模型名称、编号或渠道" value={search} onChange={e => { setSearch(e.target.value); setPage(0); }} /><Button size="icon" variant="outline" aria-label="刷新模型变动历史" title="刷新模型变动历史" onClick={() => { void pricing.refetch().then(() => history.refetch()); }}><RefreshCw className="h-4 w-4" /></Button></div>
    <div className="flex flex-wrap gap-2">{(Object.keys(labels) as (keyof typeof labels)[]).map(k => <Button key={k} size="sm" variant={kind === k ? "default" : "outline"} onClick={() => { setKind(k); setPage(0); }}>{labels[k]}</Button>)}</div>
    <PriceStepInput value={step} onChange={setStep} />
    {history.isLoading && <Loader2 className="mx-auto h-5 w-5 animate-spin" />}
    {history.error && <p className="text-sm text-destructive">历史记录读取失败，请重试</p>}
    {history.data?.rows.length === 0 && <p className="py-6 text-center text-sm text-muted-foreground">暂无符合条件的记录</p>}
    <div className="divide-y divide-border">{history.data?.rows.map(event => {
      const key = `${event.source}:${event.model_id}`;
      const row = pricing.data?.rows.find(r => r.source === event.source && r.model_id === event.model_id);
      return <section key={event.id} className="space-y-2 py-4">
        <div className="flex flex-wrap items-center gap-2 text-sm"><span className={event.kind === "repriced" ? "text-destructive" : "text-primary-accent"}>{labels[event.kind]}</span><span className="font-medium break-all">{event.name}</span><span className="text-xs text-muted-foreground">{event.source === "D" ? "Muse" : event.source === "I" ? "图片" : `渠道${event.source}`}</span></div>
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground"><span className="break-all">{event.model_id}</span><time>{new Date(event.occurred_at).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false })}（北京时间）</time></div>
        {event.kind === "baseline" ? <p className="text-xs text-muted-foreground">历史功能启用时的已有模型；此前完整变动记录未保存。</p> : event.kind === "repriced" ? <p className="break-words text-xs">上游原价：{formatPrices(event.old_prices, event.old_billing)}<br />上游新价：{formatPrices(event.new_prices, event.new_billing)}</p> : <p className="break-words text-xs">上游价格：{formatPrices(event.new_prices, event.new_billing)}</p>}
        <Button size="sm" variant="outline" disabled={!row} onClick={() => setSelected(selected === event.id ? null : event.id)}>{selected === event.id ? "收起定价" : "重新定价"}</Button>
        {!row && <p className="text-xs text-muted-foreground">{pricing.isLoading ? "正在读取当前模型…" : pricing.error ? "当前模型读取失败，请刷新" : "当前模型暂不可读取"}</p>}
        {selected === event.id && row && <ModelRow key={key} row={row} markup={pricing.data?.markup ?? 1} step={Number(step)} />}
      </section>;
    })}</div>
    {history.data && <div className="flex items-center justify-center gap-3 text-sm"><Button size="icon" variant="outline" aria-label="上一页历史" disabled={page === 0} onClick={() => setPage(p => p - 1)}><ChevronLeft className="h-4 w-4" /></Button><span>{page + 1} / {Math.max(1, Math.ceil(history.data.count / 30))} · {history.data.count} 条</span><Button size="icon" variant="outline" aria-label="下一页历史" disabled={(page + 1) * 30 >= history.data.count} onClick={() => setPage(p => p + 1)}><ChevronRight className="h-4 w-4" /></Button></div>}
  </div>;
}