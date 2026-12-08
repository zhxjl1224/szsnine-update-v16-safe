import { z } from "zod";

export const batchPriceSchema = z.object({
  batchId: z.string().uuid(),
  price: z.number().finite().positive().max(100000)
    .refine(p => Math.abs(p * 100 - Math.round(p * 100)) < 0.000001, "售价最多保留两位小数"),
});

export const batchEditSchema = batchPriceSchema.extend({
  count: z.number().int().min(1).max(500),
  credits: z.number().finite().positive().max(100000),
  deleteIds: z.array(z.string().uuid()).max(500).default([]),
});

export type BatchCard = { id: string; code: string; used_by: string | null; created_at: string; credits: number; price_yuan: number | null };
export function planBatchEdit(rows: BatchCard[], count: number) {
  const used = rows.filter(r => r.used_by !== null).length;
  if (count < used) throw new Error(`本批已有 ${used} 张已兑换，数量不能少于 ${used}`);
  const removed = rows.filter(r => r.used_by === null)
    .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id.localeCompare(a.id))
    .slice(0, Math.max(0, rows.length - count));
  return { used, added: Math.max(0, count - rows.length), removed };
}

export async function updateBatchPrice(client: any, input: unknown) {
  const { batchId, price } = batchPriceSchema.parse(input);
  const { data, error } = await client.from("redeem_codes")
    .update({ price_yuan: price }).eq("batch_id", batchId).select("id");
  if (error) throw new Error("售价修改失败，请重试");
  if (!data?.length) throw new Error("该批次不存在或已删除，请刷新后重试");
  return { updated: data.length, price };
}