import { describe, expect, it } from "vitest";
import { batchPriceSchema, updateBatchPrice } from "./code-price";

const batchId = "00000000-0000-0000-0000-000000000001";
describe("batch card price", () => {
  it("changes every card in the selected batch including used and archived cards, without changing credits", async () => {
    const rows = [
      { id: "a", batch_id: batchId, price_yuan: 10, credits: 100, used_by: null, archived_at: null },
      { id: "b", batch_id: batchId, price_yuan: 10, credits: 100, used_by: "user", archived_at: "date" },
      { id: "c", batch_id: "other", price_yuan: 10, credits: 100, used_by: null, archived_at: null },
    ];
    let patch = {}; let selected = rows;
    const query = {
      update: (value: object) => { patch = value; return query; },
      eq: (field: "batch_id", value: string) => { selected = rows.filter(r => r[field] === value); return query; },
      select: async () => { selected.forEach(r => Object.assign(r, patch)); return { data: selected, error: null }; },
    };
    expect(await updateBatchPrice({ from: () => query }, { batchId, price: 12.35 })).toEqual({ updated: 2, price: 12.35 });
    expect(rows).toEqual([
      { id: "a", batch_id: batchId, price_yuan: 12.35, credits: 100, used_by: null, archived_at: null },
      { id: "b", batch_id: batchId, price_yuan: 12.35, credits: 100, used_by: "user", archived_at: "date" },
      { id: "c", batch_id: "other", price_yuan: 10, credits: 100, used_by: null, archived_at: null },
    ]);
  });
  it("rejects zero, negative, invalid and fractional-cent prices", () => {
    for (const price of [0, -1, NaN, Infinity, 12.345, 100001]) expect(batchPriceSchema.safeParse({ batchId, price }).success).toBe(false);
    expect(batchPriceSchema.safeParse({ batchId, price: 0.01 }).success).toBe(true);
  });
  it("does not report success for missing batches", async () => {
    const q = { update: () => q, eq: () => q, select: async () => ({ data: [], error: null }) };
    await expect(updateBatchPrice({ from: () => q }, { batchId, price: 15 })).rejects.toThrow("该批次不存在");
  });
});