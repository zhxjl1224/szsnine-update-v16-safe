import { describe, expect, it } from "vitest";
import { modelMargin } from "@/lib/model-margin";
import { stepPrice } from "@/lib/price-step";

describe("人民币改价预览", () => {
  it("加1站内积分实时增加0.1元毛利", () => {
    const before = modelMargin("B", 2, "10");
    const after = modelMargin("B", 2, stepPrice("10", 1, 1));
    expect(before).toEqual({ cost: 1, sale: 1, profit: 0 });
    expect(after.cost).toBe(1);
    expect(after.sale).toBeCloseTo(1.1);
    expect(after.profit).toBeCloseTo(0.1);
  });
  for (const source of ["C", "D", "I"]) {
    it(`${source}上游100积分换算1元，本站15积分赚0.5元`, () => {
      expect(modelMargin(source, 100, "15")).toEqual({ cost: 1, sale: 1.5, profit: 0.5 });
    });
  }
  it("低于成本显示负毛利", () => {
    expect(modelMargin("B", 2, "9").profit).toBeCloseTo(-0.1);
  });
  it("A比例未知不能虚构成本或利润", () => {
    expect(modelMargin("A", 100, "110")).toEqual({ cost: 10, sale: 11, profit: 1 });
    expect(modelMargin("A", 100, "90").profit).toBe(-1);
  });
  it("空值和无效金额不能显示零售价或虚假毛利", () => {
    for (const value of ["", " ", "bad", "-1", "Infinity"]) {
      expect(modelMargin("B", 2, value)).toEqual({ cost: 1, sale: null, profit: null });
    }
    expect(modelMargin("C", undefined, "10")).toEqual({ cost: null, sale: 1, profit: null });
  });
});