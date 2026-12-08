import type { QoraModel } from "./pricing";
import { reconcileModels, reviewWriteRow, type ReviewRow } from "./model-review";

/** Sources added after launch (D, I) never auto-publish: every model waits for an owner price. */
const OWNER_PRICED_SOURCES = new Set(["C", "D", "I"]);

export async function applyModelReview(source: string, models: QoraModel[]) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin.from("model_reviews").select("*").eq("source", source);
  if (error) throw new Error("模型定价读取失败");
  const { changed, visible } = reconcileModels(source, models, (data ?? []) as unknown as ReviewRow[], !OWNER_PRICED_SOURCES.has(source));
  if (changed.length) {
    const now = new Date().toISOString();
    const { error: saveError } = await supabaseAdmin.from("model_reviews").upsert(changed.map((r) => reviewWriteRow(r, now)) as never, { onConflict: "source,model_id" });
    if (saveError) throw new Error("模型变动保存失败，请重试");
  }
  return visible;
}
