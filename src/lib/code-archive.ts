export async function archiveUsedCodes(client: any, selection: { batchId?: string | undefined; ids?: string[] | undefined }) {
  if (!selection.batchId && !selection.ids?.length) throw new Error("未选择卡密批次");
  let query = client.from("redeem_codes").update({ archived_at: new Date().toISOString() })
    .not("used_by", "is", null).not("used_at", "is", null).is("archived_at", null);
  query = selection.batchId ? query.eq("batch_id", selection.batchId) : query.in("id", selection.ids ?? []);
  const { data, error } = await query.select("id");
  if (error) throw new Error("归档失败，请重试");
  return { archived: data?.length ?? 0 };
}