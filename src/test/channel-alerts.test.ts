import { expect, it } from "vitest";
import { planAlerts } from "@/lib/channel-alerts";
it("opens one alert naming the channel when it goes down, and not again while still down", () => {
  const first = planAlerts([{ channel: "C", connected: false, reason: "HTTP 401", balance: null }], [], {});
  expect(first.insert).toHaveLength(1);
  expect(first.insert[0]!.message).toContain("渠道C");
  const again = planAlerts([{ channel: "C", connected: false, reason: "HTTP 401", balance: null }], [{ id: "x", channel: "C", kind: "down" }], {});
  expect(again.insert).toHaveLength(0);
});
it("warns when balance falls below the channel's line and closes the alert after recharge", () => {
  const low = planAlerts([{ channel: "A", connected: true, reason: "", balance: 50 }], [], { A: 100 });
  expect(low.insert[0]!.kind).toBe("low_balance");
  const ok = planAlerts([{ channel: "A", connected: true, reason: "", balance: 500 }], [{ id: "y", channel: "A", kind: "low_balance" }], { A: 100 });
  expect(ok.resolve).toEqual(["y"]);
});
it("a line of 0 turns off the balance warning", () => {
  expect(planAlerts([{ channel: "A", connected: true, reason: "", balance: 1 }], [], { A: 0 }).insert).toHaveLength(0);
});
