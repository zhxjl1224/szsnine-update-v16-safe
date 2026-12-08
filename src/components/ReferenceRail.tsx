import type { ReactNode } from "react";
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area";

export function ReferenceRail({ children, label }: { children: ReactNode; label: string }) {
  return (
    <ScrollArea type="hover" vertical={false} className="w-full min-w-0" aria-label={label}>
      <div className="flex w-max gap-2 pb-2.5">{children}</div>
      <ScrollBar orientation="horizontal" className="h-1.5" />
    </ScrollArea>
  );
}