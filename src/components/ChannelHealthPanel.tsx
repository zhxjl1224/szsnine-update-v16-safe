import { useServerFn } from "@tanstack/react-start";
import { useQuery } from "@tanstack/react-query";
import { CheckCircle2, CircleAlert, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { adminChannelHealth } from "@/lib/channel-health.functions";

export function ChannelHealthPanel() {
  const check = useServerFn(adminChannelHealth);
  const { data, error, isFetching, refetch } = useQuery({
    queryKey: ["admin-channel-health"], queryFn: () => check(), retry: false, staleTime: 60000, refetchOnWindowFocus: false,
  });
  return <section className="space-y-4 border-t border-border pt-7" aria-label="渠道连接状态">
    <div className="flex items-center justify-between gap-3">
      <h2 className="text-xl">渠道连接状态</h2>
      <Button variant="outline" size="sm" onClick={() => void refetch()} disabled={isFetching}>
        {isFetching ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}重新检测
      </Button>
    </div>
    {error && <p role="alert" className="text-sm text-destructive">{error instanceof Error ? error.message : "检测失败，请重试"}</p>}
    <ul className="divide-y divide-border" aria-live="polite">
      {(["渠道A", "渠道B", "渠道C", "Muse"] as const).map((name) => {
        const status = data?.find((item) => item.name === name);
        return <li key={name} className="space-y-2 py-4">
          <div className="flex items-center justify-between gap-3"><h3 className="font-medium">{name}</h3>
            <span className={`flex items-center gap-2 text-sm ${status && !status.connected && !isFetching ? "text-destructive" : "text-primary-accent"}`}>
              {isFetching ? <Loader2 className="h-4 w-4 animate-spin" /> : status?.connected ? <CheckCircle2 className="h-4 w-4" /> : <CircleAlert className="h-4 w-4" />}
              {isFetching ? "检测中" : status?.connected ? "已连通" : status ? "连接失败" : "未检测"}
            </span>
          </div>
          {status && !isFetching && <>
            {!status.connected && <p className="break-words text-sm text-destructive">{status.reason}{status.httpStatus != null && `（HTTP ${status.httpStatus}）`}</p>}
            <p className="text-xs text-muted-foreground">检测时间：{new Date(status.checkedAt).toLocaleString("zh-CN")}</p>
          </>}
        </li>;
      })}
    </ul>
  </section>;
}