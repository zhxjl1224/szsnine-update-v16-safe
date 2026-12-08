import { Crown } from "lucide-react";

/** Gold VIP marker shown to the left of the credits badge everywhere (site header, canvas, wallet). */
export function VipBadge({ className = "" }: { className?: string }) {
  return (
    <span
      className={`vip-badge inline-flex h-6 shrink-0 items-center gap-1 rounded-md px-1.5 text-[11px] font-semibold leading-none tracking-wider ${className}`}
      title="VIP 会员"
    >
      <Crown className="h-3 w-3" aria-hidden />
      VIP
    </span>
  );
}
