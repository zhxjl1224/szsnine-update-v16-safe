import { modelMargin } from "@/lib/model-margin";

const money = (value: number) => `¥${value.toLocaleString("zh-CN", { minimumFractionDigits: 2, maximumFractionDigits: 4 })}`;

export function ModelMargin({ source, upstreamCredits, siteCredits, unit }: {
  source: string; upstreamCredits: number | undefined; siteCredits: string; unit: string;
}) {
  const { cost, sale, profit } = modelMargin(source, upstreamCredits, siteCredits);
  const suffix = unit.replace("积分", "");
  return <dl aria-label="人民币成本与预计毛利" aria-live="polite" className="mt-2 grid gap-1 border-t pt-2 text-xs">
    <div className="flex flex-wrap justify-between gap-x-3"><dt className="text-muted-foreground">上游成本</dt><dd>{cost === null ? source === "A" ? "兑换比例待确认" : "报价待确认" : `${money(cost)}${suffix}`}</dd></div>
    <div className="flex flex-wrap justify-between gap-x-3"><dt className="text-muted-foreground">本站售价</dt><dd>{sale === null ? "—" : `${money(sale)}${suffix}`}</dd></div>
    <div className={`flex flex-wrap justify-between gap-x-3 font-medium ${profit !== null && profit < 0 ? "text-destructive" : "text-foreground"}`}><dt>{profit !== null && profit < 0 ? "预计亏损" : "预计赚取（毛利）"}</dt><dd>{profit === null ? "待确认" : `${money(Math.abs(profit))}${suffix}`}</dd></div>
  </dl>;
}