import { expect, it } from "vitest";
import { historyMatches, type ModelHistoryEvent } from "@/lib/model-history";
const event: ModelHistoryEvent = { id: "1", source: "D", model_id: "muse-video", name: "Muse Video", kind: "repriced", occurred_at: "2026-11-15T23:54:00Z", old_prices: { "480p": 42 }, new_prices: { "480p": 50 }, old_billing: "generation", new_billing: "generation" };
it("finds historical upstream repricing by model ID even after publishing", () => {
  expect(historyMatches(event, "muse-video", "repriced")).toBe(true);
  expect(historyMatches(event, "muse-video", "new")).toBe(false);
});
it("filters new-model records separately and searches names", () => {
  expect(historyMatches({ ...event, kind: "new" }, "Muse", "new")).toBe(true);
  expect(historyMatches(event, "不存在", "all")).toBe(false);
});