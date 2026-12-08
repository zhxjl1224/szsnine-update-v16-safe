import { expect, it } from "vitest";
import { stepPrice } from "@/lib/price-step";

it("adds exactly one credit, retaining the fractional price", () => {
  expect(stepPrice("4.2", 1)).toBe("5.2");
});
it("subtracts exactly one credit, retaining the fractional price", () => {
  expect(stepPrice("4.2", -1)).toBe("3.2");
});
it("does not decrease below zero", () => {
  expect(stepPrice("0.9", -1)).toBe("0");
  expect(stepPrice("0", -1)).toBe("0");
});
it("starts an empty price at zero before increasing", () => {
  expect(stepPrice("", 1)).toBe("1");
});
it("uses the entered 3 for each addition", () => {
  expect(stepPrice("4.2", 1, 3)).toBe("7.2");
  expect(stepPrice("7.2", 1, 3)).toBe("10.2");
});
it("uses the entered 3 for subtraction", () => {
  expect(stepPrice("7.2", -1, 3)).toBe("4.2");
});
it("supports decimal adjustment values", () => {
  expect(stepPrice("0.9", 1, 0.3)).toBe("1.2");
});
it("does not adjust for invalid amounts", () => {
  for (const amount of [NaN, Infinity, -3, 0]) expect(stepPrice("4.2", 1, amount)).toBe("4.2");
});