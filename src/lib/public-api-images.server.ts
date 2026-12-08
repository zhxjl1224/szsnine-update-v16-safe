import { isPastRetention } from "./task-retention";

/** Image task as returned by the public API, with 1-hour signed image links. */
export async function imageTaskResponse(id: string, userId: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: r } = await supabaseAdmin.from("image_generations").select("*").eq("id", id).eq("user_id", userId).maybeSingle();
  if (!r) return null;
  const paths = isPastRetention(r.status, r.created_at) ? [] : ((r.images as string[]) ?? []);
  const { imageResultUrls } = await import("./image-urls.server");
  const urls = await imageResultUrls(paths);
  return { id: r.id, model: r.model_id, status: r.status, error: r.error, cost: Number(r.cost), refunded: Number(r.refunded ?? 0), created_at: r.created_at, images: paths.map((p) => urls.get(p)).filter((u): u is string => !!u) };
}
