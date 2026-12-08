export type ModelHistoryEvent = {
  id: string; source: string; model_id: string; name: string;
  kind: "new" | "repriced" | "baseline"; occurred_at: string;
  old_prices: Record<string, number> | null; new_prices: Record<string, number>;
  old_billing: string | null; new_billing: string;
};
export function historyMatches(event: ModelHistoryEvent, search: string, kind: string) {
  const term = search.trim().toLowerCase();
  return (kind === "all" || event.kind === kind) &&
    `${event.name} ${event.model_id} ${event.source}`.toLowerCase().includes(term);
}