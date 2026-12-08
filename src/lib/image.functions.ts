import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { applyModelReview } from "./model-review.server";
import { imageKeyGroup, imagePrice, imageRefund, IMAGE_MAX_COUNT, IMAGE_MAX_REFERENCES } from "./image-models";
import { retentionCutoff } from "./task-retention";
import { channelCImageParams } from "./channel-c";
import { saveImageTaskRefs } from "./image-task-refs";
import { hasImageDimensionRules, validateImage, validateImageBytes } from "./media-rules";

const BUCKET = "image-results";

export async function liveImageModels() {
  const { imageUpstreamModels } = await import("./image.server");
  const { channelCImageModels } = await import("./channel-c.server");
  const results = await Promise.allSettled([
    imageUpstreamModels().then((models) => applyModelReview("I", models)),
    channelCImageModels().then((models) => applyModelReview("C", models)),
  ]);
  if (results.every((r) => r.status === "rejected")) throw new Error("图片模型读取失败");
  return results.flatMap((r) => r.status === "fulfilled" ? r.value : []);
}

export const getImageModels = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    try { return { models: await liveImageModels(), error: null as string | null }; }
    catch (e) { console.error(e); return { models: [], error: "暂时无法获取图片模型，请稍后刷新" }; }
  });

export const createImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => { if (!(d instanceof FormData)) throw new Error("提交格式错误"); return d; })
  .handler(async ({ data, context }) => {
    const input = z.object({
      model: z.string().min(1).max(100), prompt: z.string().trim().min(1, "请填写画面描述").max(8000),
      ratio: z.string().max(40), resolution: z.string().max(10), quality: z.enum(["auto", "low", "medium", "high"]).nullish(), n: z.coerce.number().int().min(1).max(IMAGE_MAX_COUNT),
      expected_cost: z.coerce.number().finite().nonnegative(),
      task_id: z.string().uuid().nullish(),
    }).parse(Object.fromEntries(["model", "prompt", "ratio", "resolution", "quality", "n", "expected_cost", "task_id"].map((k) => [k, data.get(k)])));
    const files = data.getAll("image").filter((f): f is File => f instanceof File);
    return generateImages(input, files, context.userId);
  });

export const listMyImages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.from("image_generations").select("*").eq("user_id", context.userId)
      .gte("created_at", new Date(retentionCutoff()).toISOString()).order("created_at", { ascending: false }).limit(60);
    if (error) throw new Error("读取失败");
    const rows = data ?? [];
    const allPaths = rows.flatMap((r) => (r.images as string[]) ?? []);
    const urls = new Map<string, string>();
    if (allPaths.length) {
      const { imageResultUrls } = await import("./image-urls.server");
      for (const [k, v] of await imageResultUrls(allPaths)) urls.set(k, v);
    }
    return rows.map((r) => ({ id: r.id, model_id: r.model_id, model_name: r.model_name, prompt: r.prompt, ratio: r.ratio, resolution: r.resolution, n: r.n, cost: Number(r.cost), status: r.status, error: r.error, created_at: r.created_at, updated_at: r.updated_at, images: ((r.images as string[]) ?? []).map((p) => urls.get(p)).filter((u): u is string => !!u) }));
  });

/** Resolve one owned result even when it is outside the latest 60 list rows. */
export const getImageAccess = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => {
    const { data: row, error } = await context.supabase.from("image_generations")
      .select("id,images,status,created_at").eq("id", data.id).eq("user_id", context.userId)
      .gte("created_at", new Date(retentionCutoff()).toISOString()).maybeSingle();
    if (error || !row || row.status !== "completed") throw new Error("图片不可用或已过期清除");
    const paths = (row.images as string[]) ?? [];
    const { imageResultUrls } = await import("./image-urls.server");
    const urls = await imageResultUrls(paths);
    return { images: paths.map((path) => urls.get(path)).filter((url): url is string => !!url) };
  });

export type ImageInput = { model: string; prompt: string; ratio: string; resolution: string; quality?: string | null | undefined; n: number; expected_cost?: number; task_id?: string | null | undefined };

/** Owner-only read of every user's recent image tasks, with displayable result links. */
export const adminImageTasks = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { assertAdminGuarded } = await import("./admin-guard.server");
    await assertAdminGuarded(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.from("image_generations").select("id,user_id,model_id,model_name,prompt,ratio,resolution,n,cost,status,error,created_at,updated_at,via_api,images")
      .gte("created_at", new Date(retentionCutoff()).toISOString()).order("created_at", { ascending: false }).limit(100);
    if (error) throw new Error("图片任务读取失败");
    const rows = data ?? [];
    const { imageResultUrls } = await import("./image-urls.server");
    const urls = await imageResultUrls(rows.flatMap((r) => (r.images as string[]) ?? []));
    return rows.map(({ images, ...r }) => ({ ...r, cost: Number(r.cost), images: ((images as string[]) ?? []).map((p) => urls.get(p)).filter((u): u is string => !!u) }));
  });

/** Shared by the web image page and the public API: validate, charge, generate, store. */
export async function generateImages(input: ImageInput, files: File[], userId: string, viaApi = false) {
    if (files.length > IMAGE_MAX_REFERENCES) throw new Error(`参考图最多 ${IMAGE_MAX_REFERENCES} 张`);
    const model = (await liveImageModels()).find((m) => m.id === input.model);
    const group = imageKeyGroup(input.model);
    if (!model || !group) throw new Error("该模型暂不可用");
    for (const f of files) {
      validateImage(model, f.type, f.size);
      if (hasImageDimensionRules(model)) validateImageBytes(model, f.type, new Uint8Array(await f.arrayBuffer()));
    }
    if (!model.resolutions.includes(input.resolution)) throw new Error("清晰度不支持");
    const dimensions = group === "C" ? channelCImageParams(input.ratio, input.resolution, input.quality ?? undefined) : { aspect_ratio: input.ratio, resolution: input.resolution };
    if (group !== "C" && !model.ratios.includes(input.ratio)) throw new Error("画面比例不支持");
    const price = imagePrice(model, input.resolution, input.n);
    if (price == null) throw new Error("该模型暂未定价");
    if (input.expected_cost !== undefined && price !== input.expected_cost) throw new Error("价格已更新，请刷新页面后重新提交，尚未扣除积分");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: ok } = await supabaseAdmin.rpc("charge_credits", { _user: userId, _amount: price });
    if (!ok) throw new Error("积分不足，请先充值");
    const { data: row, error } = await supabaseAdmin.from("image_generations").insert({
      ...(input.task_id ? { id: input.task_id } : {}),
      user_id: userId, model_id: model.id, model_name: model.name, prompt: input.prompt, ratio: input.ratio, resolution: input.resolution, n: input.n, cost: price, status: "processing", via_api: viaApi,
    }).select("id").single();
    if (error || !row) { await supabaseAdmin.rpc("add_credits", { _user: userId, _amount: price }); throw new Error("创建任务失败，积分已退回"); }
    if (files.length) {
      try {
        await saveImageTaskRefs(supabaseAdmin.storage.from("task-references"), userId, row.id, files);
      } catch {
        await supabaseAdmin.rpc("add_credits", { _user: userId, _amount: price });
        await supabaseAdmin.from("image_generations").update({ status: "failed", refunded: price, error: "参考图保存失败，未开始生成", updated_at: new Date().toISOString() }).eq("id", row.id);
        throw new Error("参考图保存失败，未开始生成，积分已退回");
      }
    }

    const { imageRequest, imageBytes } = await import("./image.server");
    let items: any[] = [];
    let failure: string | null = null;
    try {
      let result: any;
      if (files.length) {
        const form = new FormData();
        form.append("model", model.id); form.append("prompt", input.prompt); form.append("n", String(input.n));
        if (group === "C") {
          for (const [k, v] of Object.entries(dimensions)) if (v !== undefined) form.append(k, v);
        } else { form.append("aspect_ratio", input.ratio); form.append("resolution", input.resolution); }
        form.append("response_format", "b64_json");
        for (const f of files) form.append("image", f, f.name);
        result = await imageRequest(group, "/images/edits", { method: "POST", body: form });
      } else {
        result = await imageRequest(group, "/images/generations", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ model: model.id, prompt: input.prompt, n: input.n, ...dimensions, response_format: "b64_json" }) });
      }
      items = Array.isArray(result.data) ? result.data : [];
    } catch (e) { failure = (e as Error).message; }

    const paths: string[] = [];
    for (const item of items.slice(0, input.n)) {
      try {
        const { bytes, type } = await imageBytes(item);
        const path = `${userId}/${row.id}/${paths.length + 1}.${type.includes("jpeg") ? "jpg" : type.includes("webp") ? "webp" : "png"}`;
        const obs = await import("./obs-storage.server");
        const stored = obs.obsEnabled()
          ? await obs.obsUpload(obs.obsKey(BUCKET, path), bytes, type)
          : !(await supabaseAdmin.storage.from(BUCKET).upload(path, bytes, { contentType: type, upsert: true })).error;
        if (stored) paths.push(path);
        else failure = obs.obsEnabled() ? `图片已生成但保存到华为云失败（${obs.lastObsError || "未知原因"}）` : "图片已生成但保存失败";
      } catch (e) { console.error("image store", e); failure = `图片保存失败：${(e as Error).message}`; }
    }
    const refund = imageRefund(price, input.n, paths.length);
    if (refund > 0) await supabaseAdmin.rpc("add_credits", { _user: userId, _amount: refund });
    const status = paths.length ? "completed" : "failed";
    await supabaseAdmin.from("image_generations").update({ status, images: paths, refunded: refund, error: paths.length ? (refund ? `部分图片未生成，已退回 ${refund} 积分` : null) : (failure ?? "未返回图片"), updated_at: new Date().toISOString() }).eq("id", row.id);
    if (!paths.length) throw new Error(`生成失败：${failure ?? "未返回图片"}，积分已退回`);
    return { id: row.id, delivered: paths.length, refund };
}
