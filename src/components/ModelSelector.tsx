import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { modelCatalog, plansFor, planAvailable, preferredPlan, durationLabel, type BillingFilter, type ModelChannel } from "@/lib/model-catalog";
import { siteUnitPrice, type QoraModel } from "@/lib/pricing";

export function ModelSelector({ models, routeId, markup, onChange, channel, onChannelChange }: { models: QoraModel[]; routeId: string; markup: number; onChange: (id: string) => void; channel: ModelChannel; onChannelChange: (channel: ModelChannel) => void }) {
  const catalog = useMemo(() => modelCatalog(models), [models]);
  const [filter, setFilter] = useState<BillingFilter>("all");
  const active = catalog.find((m) => m.id === routeId) ?? preferredPlan(catalog);
  const series = [...new Set(catalog.map((m) => m.series))];
  const versions = [...new Set(catalog.filter((m) => m.series === active?.series).map((m) => m.version))];
  const plans = active ? plansFor(catalog, active.series, active.version, filter) : [];
  const choose = (items: typeof catalog) => {
    const next = preferredPlan(items);
    if (next) onChange(next.id);
  };

  return (
    <div className="studio-section min-w-0 space-y-6">
      <div className="space-y-3">
      <h2 className="text-xl font-semibold">模型与生成方案</h2>
      <div className="flex flex-wrap gap-2" role="group" aria-label="渠道入口">
        {(["A", "B", "C", "D"] as const).map((item) => <Button key={item} size="sm" variant="outline" className={channel === item ? "studio-selected" : undefined} aria-pressed={channel === item} onClick={() => { setFilter("all"); onChannelChange(item); }}>{item === "D" ? "Muse" : item === "A" ? <>渠道A<span className="channel-badge ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none">含2.5 1080P</span></> : `渠道${item}`}</Button>)}
      </div>
      </div>
      <>
      <div className="grid grid-cols-2 gap-4">
        <div className="min-w-0 space-y-2">
          <Label htmlFor="model-series">模型系列</Label>
          <Select value={active?.series ?? ""} onValueChange={(s) => { setFilter("all"); choose(catalog.filter((m) => m.series === s)); }}>
            <SelectTrigger id="model-series" className="min-w-0 [&>span]:min-w-0 [&>span]:truncate [&>svg]:shrink-0"><SelectValue /></SelectTrigger>
            <SelectContent>{series.map((s) => <SelectItem key={s} value={s}>{s}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="min-w-0 space-y-2">
          <Label htmlFor="model-version">模型版本</Label>
          <Select value={active?.version ?? ""} onValueChange={(v) => { setFilter("all"); choose(plansFor(catalog, active?.series ?? "", v)); }}>
            <SelectTrigger id="model-version" className="min-w-0 [&>span]:min-w-0 [&>span]:truncate [&>svg]:shrink-0"><SelectValue /></SelectTrigger>
            <SelectContent>{versions.map((v) => <SelectItem key={v} value={v}>{v}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </div>
      <div className="space-y-2">
        <Label>分组</Label>
      <div className="flex gap-1" role="group" aria-label="方案计费分组">
          {([ ["all", "全部"], ["second", "按秒"], ["generation", "按条"] ] as const).map(([key, label]) => (
            <Button key={key} size="sm" variant="outline" className={filter === key ? "studio-selected" : undefined} aria-pressed={filter === key} onClick={() => {
              setFilter(key);
              if (active && key !== "all" && active.billing !== key) choose(plansFor(catalog, active.series, active.version, key));
            }}>{label}</Button>
          ))}
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="generation-plan">生成方案</Label>
        <Select value={plans.some((m) => m.id === routeId) ? routeId : ""} onValueChange={onChange} disabled={!plans.length}>
          <SelectTrigger id="generation-plan" className="h-auto min-h-11 min-w-0 whitespace-normal text-left [&>span]:min-w-0 [&>span]:line-clamp-none [&>span]:[overflow-wrap:anywhere] [&>svg]:shrink-0">
            <SelectValue placeholder="该分组暂无方案">{active && plans.some((m) => m.id === active.id) ? active.displayName : undefined}</SelectValue>
          </SelectTrigger>
          <SelectContent className="max-w-[calc(100vw-2rem)]">
            {plans.map((m) => {
              const unit = siteUnitPrice(m, m.resolutions[0] ?? "", markup);
              return <SelectItem key={m.id} value={m.id} disabled={!planAvailable(m)} className="py-3 [&>span:last-child]:w-full">
                <div className="grid gap-1">
                  <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                    <span className="break-words font-medium">{m.displayName}</span>
                    <span className="shrink-0 text-primary-accent">{unit == null ? "—" : Number(unit.toPrecision(12))} 积分/{m.billing === "second" ? "秒" : "条"}</span>
                  </div>
                  <span className="text-xs text-muted-foreground">图 {m.references?.images ?? 0} · 视频 {m.references?.videos ?? 0} · 音频 {m.references?.audio ?? 0} · {durationLabel(m)}</span>
                  {!planAvailable(m) && <span className="text-xs text-muted-foreground">暂不可用</span>}
                </div>
              </SelectItem>;
            })}
          </SelectContent>
        </Select>
      </div>
      {active && <details className="text-sm">
        <summary className="cursor-pointer text-muted-foreground">方案规格与计费说明</summary>
        <div className="mt-3 space-y-2">
          <p className="text-xs text-muted-foreground">图 {active.references?.images ?? 0} · 视频 {active.references?.videos ?? 0} · 音频 {active.references?.audio ?? 0} · {durationLabel(active)}</p>
          <p className="text-xs text-muted-foreground">{active.resolutions.join(" / ")} · {active.billing === "second" ? "按秒计费" : "按条计费"}</p>
          {active.note && <p className="break-words text-xs leading-relaxed text-muted-foreground">{active.note}</p>}
        </div>
      </details>}
      {active && !planAvailable(active) && <p role="status" className="text-sm text-muted-foreground">该版本的生成方案暂不可用</p>}
      </>
    </div>
  );
}