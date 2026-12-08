import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { qora, sanitizeUpstream, uploadAsset } from "./qora.server";
import { baseCost, userPrice, type QoraModel } from "./pricing";
import { channelB, channelBModels } from "./channel-b.server";
import { channelBStatus, definiteRejection } from "./channel-b";
import { validateCanvasInfo, validateImage, validateImageBytes, validateMedia } from "./media-rules";
import { channelC, channelCModels, storeChannelCReference, channelCReferenceUrls } from "./channel-c.server";
import { channelCSize, channelCStatus } from "./channel-c";
import { channelD, channelDModels, channelDReferenceUrls } from "./channel-d.server";
import { channelDStatus, CHANNEL_D_REFERENCE_TOTAL } from "./channel-d";
import { snapshotSchema, validateSnapshotOwnership, providerFailure } from "./task-reuse";
import { promptText, qoraPrompt } from "./reference-mentions";
import { applyModelReview } from "./model-review.server";
import { junliBalance } from "./junli-credits";
import { archiveUsedCodes } from "./code-archive";
import { batchPriceSchema, batchEditSchema, updateBatchPrice } from "./code-price";

const FINAL = new Set(["completed", "failed", "expired"]);

export async function getMarkup(supabase: any) {
  const { data } = await supabase.from("settings").select("markup, recharge_url").eq("id", 1).single();
  return { markup: Number(data?.markup ?? 1), recharge_url: (data?.recharge_url as string) ?? "" };
}

export async function fetchModels(source: "A" | "B" | "C" | "D" | "I" = "A"): Promise<QoraModel[]> {
  const models = await applyModelReview(source, await fetchUpstreamModels(source));
  return source === "C" ? models.filter((m) => m.durations.includes(4) || m.durations.includes(5)) : models;
}

async function fetchUpstreamModels(source: "A" | "B" | "C" | "D" | "I"): Promise<QoraModel[]> {
  if (source === "I") return (await import("./image.server")).imageUpstreamModels();
  if (source === "C") {
    const { channelCImageModels } = await import("./channel-c.server");
    const [video, images] = await Promise.all([channelCModels(), channelCImageModels()]);
    return [...video, ...images];
  }
  if (source === "D") return channelDModels();
  if (source === "B") return channelBModels();
  const j = await qora("/video/models");
  return ((j?.data ?? []) as QoraModel[]).map((model) => ({ ...model, source: "A" }));
}

export const getModels = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ source: z.enum(["A", "B", "C", "D"]).default("A") }).parse(d ?? {}))
  .handler(async ({ data, context }) => {
    const { markup } = await getMarkup(context.supabase);
    try {
      const models = await fetchModels(data.source);
      return { markup, models, error: null as string | null };
    } catch (e) {
      console.error(e);
      return { markup, models: [] as QoraModel[], error: "暂时无法获取模型列表，请稍后刷新" };
    }
  });

/** Stores one reference image where the chosen source expects it and returns its reference ID. */
export async function storeImageReference(source: "A" | "B" | "C" | "D", bytes: Uint8Array<ArrayBuffer>, type: string, name: string, userId: string, model?: QoraModel): Promise<string> {
  validateImageBytes(model, type, bytes);
  if (source === "C" || source === "D") {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    return storeChannelCReference(supabaseAdmin, userId, "image", bytes, type);
  }
  if (source === "B") {
    const asset = await channelB("/v1/assets", { method: "POST", headers: { "Content-Type": type, "X-Filename": encodeURIComponent(name) }, body: bytes });
    if (typeof asset.id !== "string") throw new Error("上传失败");
    return asset.id as string;
  }
  return uploadAsset(bytes, type, name);
}

export const uploadReference = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => {
    if (!(d instanceof FormData)) throw new Error("上传格式错误");
    return d;
  })
  .handler(async ({ data, context }) => {
    const source = z.enum(["A", "B", "C", "D"]).parse(data.get("source"));
    const routeId = z.string().min(1).max(200).parse(data.get("route_id"));
    const file = data.get("file");
    if (!(file instanceof File)) throw new Error("请选择参考图文件");
    const model = (await fetchModels(source)).find((m) => m.id === routeId);
    if (!model || !model.available) throw new Error("该模型暂不可用");
    try {
      validateImage(model, file.type, file.size);
      const bytes = new Uint8Array(await file.arrayBuffer());
      return { id: await storeImageReference(source, bytes, file.type, file.name, context.userId, model) };
    } catch (error) {
      throw new Error(`「${file.name}」${error instanceof Error ? error.message : "图片不符合要求"}`);
    }
  });

/** Stage a canvas reference privately; nodes retain only this signed URL, never file bytes. */
export const uploadCanvasReference = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => {
    if (!(d instanceof FormData)) throw new Error("上传格式错误");
    return d;
  })
  .handler(async ({ data, context }) => {
    const kind = z.enum(["image", "video", "audio"]).parse(data.get("kind"));
    const file = data.get("file");
    if (!(file instanceof File)) throw new Error("请选择素材文件");
    try { validateCanvasInfo(kind, file.type, file.size); }
    catch (error) { throw new Error(`「${file.name}」${error instanceof Error ? error.message : "素材不符合要求"}`); }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const path = `${context.userId}/canvas/${crypto.randomUUID()}`;
    const bucket = supabaseAdmin.storage.from("task-references");
    const { error } = await bucket.upload(path, new Uint8Array(await file.arrayBuffer()), { contentType: file.type, upsert: false });
    if (error) throw new Error("素材上传失败，请重试");
    const { data: signed, error: signError } = await bucket.createSignedUrl(path, 48 * 60 * 60);
    if (signError || !signed?.signedUrl) throw new Error("素材地址创建失败，请重试");
    return { url: signed.signedUrl };
  });

export const uploadMediaReference = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => {
    if (!(d instanceof FormData)) throw new Error("上传格式错误");
    return d;
  })
  .handler(async ({ data, context }) => {
    const source = z.enum(["A", "B", "C", "D"]).parse(data.get("source"));
    const routeId = z.string().min(1).max(200).parse(data.get("route_id"));
    const kind = z.enum(["video", "audio"]).parse(data.get("kind"));
    const file = data.get("file");
    if (!(file instanceof File)) throw new Error("请选择素材文件");
    const model = (await fetchModels(source)).find((m) => m.id === routeId);
    if (!model || !model.available) throw new Error("该模型暂不可用");
    try { validateMedia({ ...model, source }, kind, file.type, file.size); }
    catch (error) { throw new Error(`「${file.name}」${error instanceof Error ? error.message : "素材不符合要求"}`); }
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (source === "C" || source === "D") {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      return { id: await storeChannelCReference(supabaseAdmin, context.userId, kind, bytes, file.type) };
    }
    if (source === "B") {
      const result = await channelB("/v1/assets", { method: "POST", headers: { "Content-Type": file.type, "X-Filename": encodeURIComponent(file.name) }, body: bytes });
      if (typeof result.id !== "string") throw new Error("上传失败");
      return { id: result.id as string };
    }
    return { id: await uploadAsset(bytes, file.type, file.name) };
  });

export const videoInputSchema = z.object({
      route_id: z.string().max(40),
      source: z.enum(["A", "B", "C", "D"]).default("A"),
      reuse_snapshot: snapshotSchema.optional(),
      videos: z.array(z.string().url().startsWith("https://")).max(10).default([]),
      expected_cost: z.number().finite().nonnegative().optional(),
      audios: z.array(z.string().url().startsWith("https://")).max(10).default([]),
      prompt: z.string().max(15000),
      duration: z.number().int().min(1).max(60),
      resolution: z.string().max(20),
      ratio: z.string().max(10),
      task_mode: z.enum(["text", "references", "first_frame", "first_last_frame"]),
      references: z.array(z.object({ id: z.string().min(1).max(200), role: z.enum(["reference_image", "first_frame", "last_frame", "reference_video", "reference_audio"]) })).max(60),
      /** Canvas pre-assigns the task ID so an interrupted submission can still be found. */
      client_id: z.string().uuid().optional(),
    });
export type VideoInput = z.infer<typeof videoInputSchema>;

/** Shared by the web create page and the public API: validate, charge, submit. */
export async function submitVideo(data: VideoInput, userId: string, viaApi = false): Promise<{ id: string }> {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (data.reuse_snapshot) {
      validateSnapshotOwnership(data.reuse_snapshot, userId);
      if (data.reuse_snapshot.channel !== data.source || data.reuse_snapshot.routeId !== data.route_id) throw new Error("任务素材与方案不一致");
    }
    const { markup } = await getMarkup(supabaseAdmin);
    const model = (await fetchModels(data.source)).find((m) => m.id === data.route_id);
    if (!model || !model.available) throw new Error("该模型暂不可用");
    if (model.resolutions.length ? !model.resolutions.includes(data.resolution) : data.resolution !== "") throw new Error("清晰度不支持");
    if (!model.durations.includes(data.duration)) throw new Error("时长不支持");
    if (!model.modes.includes(data.task_mode)) throw new Error("生成方式不支持");
    if (model.prompt_required !== false && !data.prompt.trim()) throw new Error("请填写画面描述");
    if (data.prompt.length > (model.prompt_limit ?? 15000)) throw new Error("画面描述过长");
    const imageRefs = data.references.filter((r) => !["reference_video", "reference_audio"].includes(r.role));
    const videoRefs = data.references.filter((r) => r.role === "reference_video");
    const audioRefs = data.references.filter((r) => r.role === "reference_audio");
    if (imageRefs.length > (model.references?.images ?? 0) || videoRefs.length + data.videos.length > (model.references?.videos ?? 0) || audioRefs.length + data.audios.length > (model.references?.audio ?? 0)) throw new Error("参考素材超过模型上限");
    if ((videoRefs.length || audioRefs.length) && data.task_mode !== "references") throw new Error("请选择参考素材生成");
    if (data.source === "D") {
      if (data.videos.length || data.audios.length) throw new Error("请使用本地素材上传");
      if (!model.ratios.includes(data.ratio)) throw new Error("画面比例不支持");
      if (data.references.length > CHANNEL_D_REFERENCE_TOTAL) throw new Error("参考素材合计不超过 10 个");
      if (audioRefs.length && !imageRefs.length && !videoRefs.length) throw new Error("参考音频需要搭配参考图片或视频");
      for (const ref of data.references) {
        const kind = ref.role === "reference_audio" ? "audio" : ref.role === "reference_video" ? "video" : "image";
        if (!ref.id.startsWith(`${userId}/${kind}/`)) throw new Error("参考素材不属于当前账号");
      }
    } else if (data.source === "C") {
      if (data.videos.length || data.audios.length) throw new Error("请使用本地素材上传");
      channelCSize(data.resolution, data.ratio);
      for (const ref of data.references) {
        const kind = ref.role === "reference_audio" ? "audio" : ref.role === "reference_video" ? "video" : "image";
        if (!ref.id.startsWith(`${userId}/${kind}/`)) throw new Error("参考素材不属于当前账号");
      }
    } else if (data.source === "B") {
      if (model.requires_media && !data.references.length && !data.videos.length && !data.audios.length) throw new Error("该模型需要参考素材");
      if (!model.ratios.includes(data.ratio)) throw new Error("画面比例不支持");
    } else if (data.videos.length || data.audios.length || data.references.some((r) => !z.string().uuid().safeParse(r.id).success)) throw new Error("参考素材不支持");
    const price = userPrice({ ...model, source: data.source }, data.resolution, data.duration, markup);
    if (price == null) throw new Error("无法计算价格");
    const upstreamCost = data.source === "B" ? baseCost(model, data.resolution, data.duration) : null;
    if (data.source === "B" && upstreamCost == null) throw new Error("渠道B上游报价无效，尚未扣除积分");
    if (data.expected_cost !== undefined && price !== data.expected_cost) throw new Error("价格已更新，请刷新页面确认本次消耗后重新提交，尚未扣除积分");

    const doc = data.reuse_snapshot?.doc;
    if (doc && promptText(doc) !== data.prompt) throw new Error("画面描述与素材引用不一致，请重新提交");
    const upstreamPrompt = data.source === "A" && doc ? qoraPrompt(doc, data.references) : data.prompt;

    const { data: ok } = await supabaseAdmin.rpc("charge_credits", { _user: userId, _amount: price });
    if (!ok) throw new Error("积分不足，请先充值");

    const { data: row, error } = await supabaseAdmin
      .from("generations")
      .insert({
        ...(data.client_id ? { id: data.client_id } : {}),
        user_id: userId, api_source: data.source, route_id: model.id, model_name: model.name, prompt: data.prompt,
        duration: data.duration, resolution: data.resolution, ratio: data.ratio, cost: price, status: "submitting", via_api: viaApi,
        reuse_snapshot: data.reuse_snapshot ?? null,
        ...(data.source === "B" ? { channel_b_upstream_cost: upstreamCost } : {}),
      })
      .select("id").single();
    if (error || !row) {
      await supabaseAdmin.rpc("add_credits", { _user: userId, _amount: price });
      throw new Error("创建任务失败");
    }

    try {
      const body: Record<string, unknown> = {
        route_id: model.id, prompt: upstreamPrompt, duration: data.duration,
        resolution: data.resolution, ratio: data.ratio, task_mode: data.task_mode,
      };
      if (data.references.length) body["references"] = data.references;
      if (data.source === "D") {
        const references = await channelDReferenceUrls(supabaseAdmin, userId, data.references);
        const refs = Object.fromEntries(Object.entries(references).filter(([, v]) => v.length));
        const payload = { model: model.id, prompt: data.prompt, seconds: String(data.duration), aspect_ratio: data.ratio, resolution: data.resolution, ...(data.references.length ? { reference_mode: "asset" } : {}), ...refs, response_format: "url" };
        const { error: saveError } = await supabaseAdmin.from("generations").update({ submission_payload: payload }).eq("id", row.id);
        if (saveError) throw Object.assign(new Error("任务保存失败"), { status: 400 });
        // No documented idempotency: never automatically retry this POST.
        const task = await channelD("/v1/videos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
        if (typeof task.id !== "string") throw new Error("任务提交结果待确认");
        const { error: updateError } = await supabaseAdmin.from("generations").update({ qora_id: task.id, status: channelDStatus(task.status), updated_at: new Date().toISOString() }).eq("id", row.id);
        if (updateError) throw new Error("任务状态待确认");
        return { id: row.id };
      }
      if (data.source === "C") {
        const references = await channelCReferenceUrls(supabaseAdmin, userId, data.references);
        const payload = { model: model.id, prompt: data.prompt, seconds: data.duration, size: channelCSize(data.resolution, data.ratio), ...references };
        const { error: saveError } = await supabaseAdmin.from("generations").update({ submission_payload: payload }).eq("id", row.id);
        if (saveError) throw Object.assign(new Error("任务保存失败"), { status: 400 });
        // C documents no video idempotency guarantee. Never automatically retry POST.
        const task = await channelC("/v1/videos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
        if (typeof task.id !== "string") throw new Error("任务提交结果待确认");
        const { error: updateError } = await supabaseAdmin.from("generations").update({ qora_id: task.id, status: channelCStatus(task.status), updated_at: new Date().toISOString() }).eq("id", row.id);
        if (updateError) throw new Error("任务状态待确认");
        return { id: row.id };
      }
      if (data.source === "B") {
        const payload = { model: model.model ?? model.id, prompt: data.prompt, duration: data.duration, aspect_ratio: data.ratio, ...(data.resolution ? { resolution: data.resolution } : {}), image_asset_ids: imageRefs.map((r) => r.id), video_asset_ids: videoRefs.map((r) => r.id), audio_asset_ids: audioRefs.map((r) => r.id), videos: data.videos, audios: data.audios };
        const { error: saveError } = await supabaseAdmin.from("generations").update({ submission_payload: payload }).eq("id", row.id);
        if (saveError) throw Object.assign(new Error("任务保存失败"), { status: 400 });
        const t = await channelB("/v1/videos", { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": row.id }, body: JSON.stringify(payload) });
        if (typeof t.id !== "string") throw new Error("任务提交结果待确认");
        const taskStatus = channelBStatus(t.status);
        // Keep unconfirmed refunds pollable, including failures returned by POST.
        const { error: updateError } = await supabaseAdmin.from("generations").update({ qora_id: t.id, status: taskStatus === "failed" ? "delivery_blocked" : taskStatus, updated_at: new Date().toISOString() }).eq("id", row.id);
        if (updateError) throw new Error("任务状态待确认");
        if (taskStatus === "failed" && Number(t.refunded) === 1) {
          const { error: refundError } = await supabaseAdmin.rpc("refund_generation", { _id: row.id, _error: providerFailure(t.error_message ?? t.error) });
          if (refundError) throw new Error("退款结果待确认");
        }
        return { id: row.id };
      }
      const j = await qora("/video/generations", { method: "POST", body: JSON.stringify(body), idem: row.id });
      const t = j?.data ?? j;
      await supabaseAdmin.from("generations").update({ qora_id: t.id, status: t.status ?? "queued", updated_at: new Date().toISOString() }).eq("id", row.id);
      return { id: row.id };
    } catch (e) {
      console.error("qora submit failed", e);
      const status = (e as { status?: number }).status;
      if (data.source === "B" || data.source === "C" || data.source === "D") {
        if (!definiteRejection(status)) {
          await supabaseAdmin.from("generations").update({ status: "submitting", error: "提交结果确认中，请勿重复生成" }).eq("id", row.id);
          return { id: row.id };
        }
        const { error: refundError } = await supabaseAdmin.rpc("refund_generation", { _id: row.id, _error: providerFailure((e as Error).message) });
        if (refundError) throw new Error("提交失败，积分退回处理中");
        throw new Error(`提交失败：${(e as Error).message}，积分已退回`);
      }
      await supabaseAdmin.rpc("add_credits", { _user: userId, _amount: price });
      await supabaseAdmin.from("generations").update({ status: "failed", refunded: true, error: providerFailure((e as Error).message) }).eq("id", row.id);
      throw new Error(status === 402 ? "服务繁忙，请稍后再试，积分已退回" : `提交失败：${(e as Error).message}，积分已退回`);
    }
}

export const createGeneration = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => videoInputSchema.parse(d))
  .handler(async ({ data, context }) => submitVideo(data, context.userId));

/** Polls this user's unfinished video tasks upstream and settles refunds. */
export async function refreshGenerationsFor(userId: string, generationId?: string) {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    let query = supabaseAdmin
      .from("generations").select("*").eq("user_id", userId)
      .not("status", "in", "(completed,failed,expired)");
    if (generationId) query = query.eq("id", generationId);
    const { data: rows, error: readError } = await query.limit(generationId ? 1 : 20);
    if (readError) throw readError;
    for (const r of rows ?? []) {
      try {
        if (r.api_source === "D") {
          if (!r.qora_id || Date.now() - new Date(r.updated_at).getTime() < 20000) continue;
          const task = await channelD(`/v1/videos/${encodeURIComponent(r.qora_id)}`);
          const status = channelDStatus(task.status);
          if (status === "failed") {
            const { error } = await supabaseAdmin.rpc("refund_generation", { _id: r.id, _error: providerFailure(task.error?.message ?? task.error) });
            if (error) throw error;
          } else {
            await supabaseAdmin.from("generations").update({ status, progress: task.progress ?? null, error: null, updated_at: new Date().toISOString() }).eq("id", r.id);
          }
          continue;
        }
        if (r.api_source === "C") {
          if (!r.qora_id || Date.now() - new Date(r.updated_at).getTime() < 30000) continue;
          const task = await channelC(`/v1/videos/${encodeURIComponent(r.qora_id)}`);
          const status = channelCStatus(task.status);
          if (status === "failed") {
            const { error } = await supabaseAdmin.rpc("refund_generation", { _id: r.id, _error: providerFailure(task.error) });
            if (error) throw error;
          } else {
            await supabaseAdmin.from("generations").update({ status, progress: task.progress ?? null, error: null, updated_at: new Date().toISOString() }).eq("id", r.id);
          }
          continue;
        }
        if (r.api_source === "B") {
          if (Date.now() - new Date(r.updated_at).getTime() < 30000) continue;
          let taskId = r.qora_id;
          if (!taskId && r.submission_payload) {
            const t = await channelB("/v1/videos", { method: "POST", headers: { "Content-Type": "application/json", "Idempotency-Key": r.id }, body: JSON.stringify(r.submission_payload) });
            if (typeof t.id !== "string") continue;
            taskId = t.id;
            await supabaseAdmin.from("generations").update({ qora_id: taskId, updated_at: new Date().toISOString() }).eq("id", r.id);
          }
          if (!taskId) continue;
          const j = await channelB(`/v1/videos/${encodeURIComponent(taskId)}`);
          const t = j.data ?? j;
          const status = channelBStatus(t.status);
          if (status === "failed" && Number(t.refunded) === 1) {
            const { error } = await supabaseAdmin.rpc("refund_generation", { _id: r.id, _error: providerFailure(t.error_message ?? t.error) });
            if (error) throw error;
          } else {
            await supabaseAdmin.from("generations").update({ status: status === "failed" ? "delivery_blocked" : status, progress: t.progress ?? null, error: status === "failed" ? providerFailure(t.error_message ?? t.error) : null, updated_at: new Date().toISOString() }).eq("id", r.id);
          }
          continue;
        }
        if (!r.qora_id) continue;
        const j = await qora(`/video/generations/${r.qora_id}`);
        const t = j?.data ?? j;
        // A cancelled upstream task is a confirmed failure, not one still generating.
        if (t.status === "cancelled" || t.status === "canceled") t.status = "failed";
        const patch: any = { status: t.status, progress: t.progress ?? null, updated_at: new Date().toISOString() };
        if (t.status === "completed") patch.video_url = t.direct_download_url || null;
        if (t.status === "failed" || t.status === "expired") {
          patch.error = providerFailure(t.error);
          if (!r.refunded) {
            await supabaseAdmin.rpc("add_credits", { _user: r.user_id, _amount: Number(r.cost) });
            patch.refunded = true;
          }
        }
        await supabaseAdmin.from("generations").update(patch).eq("id", r.id);
      } catch (e) {
        console.error("refresh", r.id, e);
        if (r.api_source === "B" && !r.qora_id && definiteRejection((e as { status?: number }).status)) {
          const { error } = await supabaseAdmin.rpc("refund_generation", { _id: r.id, _error: providerFailure((e as Error).message) });
          if (error) console.error("refund", r.id, error);
        }
        // A node-specific refresh must not report success when its provider read failed.
        if (generationId) throw new Error(providerFailure(e instanceof Error ? e.message : e));
      }
    }
    return { ok: true, pending: (rows ?? []).filter((r) => !FINAL.has(r.status)).length };
}

export const refreshMyGenerations = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => refreshGenerationsFor(context.userId));

export const refreshCanvasGeneration = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data) => z.object({ id: z.string().uuid() }).parse(data))
  .handler(async ({ data, context }) => refreshGenerationsFor(context.userId, data.id));

export const restoreTaskReferences = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: task, error } = await context.supabase.from("generations").select("reuse_snapshot").eq("id", data.id).eq("user_id", context.userId).single();
    if (error || !task?.reuse_snapshot) throw new Error("此任务未保存完整素材");
    const snapshot = snapshotSchema.parse(task.reuse_snapshot);
    validateSnapshotOwnership(snapshot, context.userId);
    const ids: { oldId: string; id: string }[] = [];
    for (const media of snapshot.media) {
      const { data: file, error: downloadError } = await context.supabase.storage.from("task-references").download(media.storagePath);
      if (downloadError || !file) throw new Error(`无法恢复素材：${media.name}`);
      const bytes = new Uint8Array(await file.arrayBuffer());
      let id: string;
      if (snapshot.channel === "C" || snapshot.channel === "D") {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        id = await storeChannelCReference(supabaseAdmin, context.userId, media.kind, bytes, media.mime);
      } else if (snapshot.channel === "B") {
        const result = await channelB("/v1/assets", { method: "POST", headers: { "Content-Type": media.mime, "X-Filename": encodeURIComponent(media.name) }, body: bytes });
        if (typeof result.id !== "string") throw new Error("素材恢复失败");
        id = result.id;
      } else id = await uploadAsset(bytes, media.mime, media.name);
      ids.push({ oldId: media.id, id });
    }
    return ids;
  });

/* ---------------- admin ---------------- */

async function assertAdmin(context: { supabase: any; userId: string; claims?: any }) {
  const { assertAdminGuarded } = await import("./admin-guard.server");
  await assertAdminGuarded(context);
}

export const adminOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [settings, users, gens, codes] = await Promise.all([
      getMarkup(supabaseAdmin),
      supabaseAdmin.from("profiles").select("id,email,username,credits,created_at,banned_at,vip").order("created_at", { ascending: false }).limit(200),
      supabaseAdmin.from("generations").select("id,user_id,api_source,model_name,duration,cost,status,created_at,updated_at,prompt,via_api").order("created_at", { ascending: false }).limit(100),
      supabaseAdmin.from("redeem_codes").select("id,code,credits,used_by,used_at,created_at,batch_id,price_yuan,archived_at,credited_at,balance_before,balance_after").is("archived_at", null).order("created_at", { ascending: false }).limit(3000),
    ]);
    if (codes.error) throw new Error("卡密记录读取失败，请重试");
    return { currentUserId: context.userId, settings, users: users.data ?? [], generations: gens.data ?? [], codes: codes.data ?? [] };
  });

type BalanceResult = { ok: true; text: string } | { ok: false; error: string };
async function readBalance(fn: () => Promise<string>): Promise<BalanceResult> {
  try {
    const text = await Promise.race([fn(), new Promise<string>((_, rej) => setTimeout(() => rej(new Error("上游响应超时（10秒）")), 10000))]);
    return { ok: true, text };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, error: msg.replace(/(sk|key|token|bearer)[-_ ]?[A-Za-z0-9._-]{8,}/gi, "***").slice(0, 120) };
  }
}

export const adminBalances = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const [a, c, d] = await Promise.all([
      readBalance(async () => { const v = (await qora("/balance"))?.data?.balance_credits; if (v == null) throw new Error("上游未返回余额"); return `${v} 积分`; }),
      readBalance(async () => { const b = await channelC("/v1/balance"); return `${Number(b.available)} 积分（冻结 ${Number(b.frozen)}）`; }),
      readBalance(async () => { const b = junliBalance(await channelD("/v1/user/balance")); if (!b) throw new Error("上游未返回余额"); return `${b.credits} 上游积分`; }),
    ]);
    return { a, c, d, checkedAt: new Date().toISOString() };
  });

export const adminChannelBBalance = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { data, error } = await context.supabase.from("channel_b_balances")
      .select("balance,revision,updated_at").eq("id", 1).single();
    if (error || !data) throw new Error("渠道B记账余额读取失败");
    return data;
  });

export const adminSetChannelBBalance = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ balance: z.number().finite().nonnegative().refine((n) => Math.abs(n * 1e6 - Math.round(n * 1e6)) < 1e-6, "最多6位小数"), revision: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.rpc("set_channel_b_balance", { _balance: data.balance, _revision: data.revision });
    if (error) throw new Error(error.message.includes("余额已变化") ? "余额已变化，请刷新后重新核对上游可用余额" : "渠道B余额保存失败，请重试");
    return { ok: true };
  });

function randomCode() {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const a = crypto.getRandomValues(new Uint8Array(16));
  const s = [...a].map((n) => chars[n % chars.length]).join("");
  return `SZ-${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}`;
}

export const adminGenerateCodes = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ count: z.number().int().min(1).max(500), credits: z.number().positive().max(100000), price: z.number().positive().max(100000) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const batch_id = crypto.randomUUID();
    const rows = Array.from({ length: data.count }, () => ({ code: randomCode(), credits: data.credits, price_yuan: data.price, batch_id }));
    const { error } = await supabaseAdmin.from("redeem_codes").insert(rows);
    if (error) throw new Error("生成失败，请重试");
    return { codes: rows.map((r) => r.code) };
  });

/** Deletes only unused codes; used codes stay as redemption records (card-key password recovery depends on them). */
export const adminDeleteCodes = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ ids: z.array(z.string().uuid()).max(1000).optional(), batchId: z.string().uuid().optional() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (!data.batchId && !data.ids?.length) throw new Error("未选择卡密");
    let q = supabaseAdmin.from("redeem_codes").delete().is("used_by", null);
    q = data.batchId ? q.eq("batch_id", data.batchId) : q.in("id", data.ids ?? []);
    const { data: rows, error } = await q.select("id");
    if (error) throw new Error("删除失败，请重试");
    return { deleted: rows?.length ?? 0 };
  });

export const adminArchiveCodes = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ ids: z.array(z.string().uuid()).max(1000).optional(), batchId: z.string().uuid().optional() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    return archiveUsedCodes(supabaseAdmin, data);
  });

export const adminArchivedCodes = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin.from("redeem_codes")
      .select("id,code,credits,used_by,used_at,created_at,batch_id,price_yuan,archived_at,credited_at,balance_before,balance_after")
      .not("archived_at", "is", null).order("archived_at", { ascending: false }).limit(3000);
    if (error) throw new Error("归档记录读取失败，请重试");
    return data ?? [];
  });

export const adminUpdateCodePrice = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => batchPriceSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    return updateBatchPrice(supabaseAdmin, data);
  });

export const adminReadCodeBatch = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ batchId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows, error } = await supabaseAdmin.from("redeem_codes")
      .select("id,code,used_by,created_at,credits,price_yuan").eq("batch_id", data.batchId).order("id").limit(501);
    if (error || !rows?.length) throw new Error("批次读取失败，请刷新后重试");
    return rows;
  });

export const adminEditCodeBatch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => batchEditSchema.parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: result, error } = await supabaseAdmin.rpc("admin_edit_code_batch", {
      _batch: data.batchId, _count: data.count, _price: data.price, _credits: data.credits, _delete_ids: data.deleteIds,
    });
    if (error) throw new Error(error.message);
    return z.object({ count: z.number(), removed: z.number(), added: z.number(), codes: z.array(z.string()) }).parse(result);
  });

export const adminUpdateSettings = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ markup: z.number().min(0.1).max(100), recharge_url: z.string().max(500) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("settings").update({ ...data, updated_at: new Date().toISOString() }).eq("id", 1);
    return { ok: true };
  });

export const adminAdjustCredits = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ userId: z.string().uuid(), amount: z.number().finite().refine((n) => n !== 0, "调整积分不能为零") }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: profile, error: profileError } = await supabaseAdmin.from("profiles").select("id").eq("id", data.userId).maybeSingle();
    if (profileError || !profile) throw new Error("用户不存在或无法读取，请刷新后重试");
    const { error } = await supabaseAdmin.rpc("add_credits", { _user: data.userId, _amount: data.amount });
    if (error) throw new Error("积分调整失败，请重试");
    return { ok: true };
  });

export const adminSetUserBan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ userId: z.string().uuid(), banned: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    if (data.userId === context.userId) throw new Error("不能封禁自己");
    { const { data: targetAdmin } = await context.supabase.rpc("has_role", { _user_id: data.userId, _role: "admin" }); if (targetAdmin) throw new Error("站长账号不能被封禁或删除"); }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.updateUserById(data.userId, { ban_duration: data.banned ? "876000h" : "none" });
    if (error) throw new Error("操作失败，请重试");
    await supabaseAdmin.from("profiles").update({ banned_at: data.banned ? new Date().toISOString() : null }).eq("id", data.userId);
    const { data: ips } = await supabaseAdmin.from("user_ips").select("ip").eq("user_id", data.userId);
    if (data.banned) {
      const { data: p } = await supabaseAdmin.from("profiles").select("username").eq("id", data.userId).maybeSingle();
      const { data: admins } = await supabaseAdmin.from("user_roles").select("user_id").eq("role", "admin");
      const { data: adminIps } = await supabaseAdmin.from("user_ips").select("ip").in("user_id", (admins ?? []).map((a) => a.user_id));
      const safe = new Set((adminIps ?? []).map((r) => r.ip));
      const target = (ips ?? []).filter((r) => !safe.has(r.ip));
      if (target.length) await supabaseAdmin.from("banned_ips").upsert(target.map((r) => ({ ip: r.ip, user_id: data.userId, username: p?.username ?? null })));
    } else {
      await supabaseAdmin.from("banned_ips").delete().eq("user_id", data.userId);
    }
    return { ok: true, ipCount: data.banned ? (await supabaseAdmin.from("banned_ips").select("ip", { count: "exact", head: true }).eq("user_id", data.userId)).count ?? 0 : 0 };
  });

export const adminSetUserVip = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ userId: z.string().uuid(), vip: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("profiles").update({ vip: data.vip }).eq("id", data.userId);
    if (error) throw new Error("设置失败，请重试");
    return { ok: true };
  });

export const adminRenameUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ userId: z.string().uuid(), username: z.string() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { usernameSchema, usernameEmail } = await import("./username-auth");
    const parsed = usernameSchema.safeParse(data.username);
    if (!parsed.success) throw new Error(parsed.error.issues[0]?.message ?? "用户名格式不对");
    const name = parsed.data, email = usernameEmail(name);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: taken } = await supabaseAdmin.from("profiles").select("id").eq("email", email).neq("id", data.userId).maybeSingle();
    if (taken) throw new Error("该用户名已被占用");
    const { data: old } = await supabaseAdmin.from("profiles").select("email").eq("id", data.userId).maybeSingle();
    if (!old) throw new Error("用户不存在");
    const isUsernameAccount = !old.email || old.email.endsWith(".accounts.szsnine.invalid");
    if (isUsernameAccount) {
      const { error } = await supabaseAdmin.auth.admin.updateUserById(data.userId, { email, email_confirm: true, user_metadata: { username: name } });
      if (error) throw new Error(/already|registered|exists/i.test(error.message) ? "该用户名已被占用" : "修改失败，请重试");
    }
    const { error } = await supabaseAdmin.from("profiles").update({ username: name, ...(isUsernameAccount ? { email } : {}) }).eq("id", data.userId);
    if (error) throw new Error(/duplicate|unique/i.test(error.message) ? "该用户名已被占用" : "修改失败，请重试");
    return { ok: true, username: name };
  });

export const adminDeleteUser = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ userId: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    if (data.userId === context.userId) throw new Error("不能删除自己");
    { const { data: targetAdmin } = await context.supabase.rpc("has_role", { _user_id: data.userId, _role: "admin" }); if (targetAdmin) throw new Error("站长账号不能被封禁或删除"); }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.userId);
    if (error) throw new Error("删除失败，请重试");
    await supabaseAdmin.from("user_ips").delete().eq("user_id", data.userId);
    return { ok: true };
  });

const SOURCES = ["A", "B", "C", "D", "I"] as const;

export const adminModelPricing = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const errors: string[] = [];
    await Promise.all(SOURCES.map(async (s) => { try { await fetchModels(s); } catch (e) { console.error(e); errors.push(s); } }));
    const [{ markup }, { data, error }] = await Promise.all([getMarkup(supabaseAdmin), supabaseAdmin.from("model_reviews").select("*").order("source").order("model_id")]);
    if (error) throw new Error("读取失败");
    return { markup, errors, rows: (data ?? []).map((r) => ({ ...r, resolutions: (r.resolutions ?? []) as string[], upstream_prices: (r.upstream_prices ?? {}) as Record<string, number>, site_prices: (r.site_prices ?? null) as Record<string, number> | null })) };
  });

export const adminPublishModel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ source: z.enum(SOURCES), model_id: z.string().min(1).max(200), site_prices: z.record(z.string().max(20), z.number().finite().min(0).max(100000)) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row } = await supabaseAdmin.from("model_reviews").select("resolutions, latest_fingerprint").eq("source", data.source).eq("model_id", data.model_id).maybeSingle();
    if (!row) throw new Error("模型不存在，请刷新");
    const res = ((row.resolutions ?? []) as string[]);
    const keys = res.length ? res : [""];
    if (keys.some((k) => typeof data.site_prices[k] !== "number")) throw new Error("请为每个清晰度填写价格");
    const prices = Object.fromEntries(keys.map((k) => [k, data.site_prices[k]!]));
    const { error } = await supabaseAdmin.from("model_reviews").update({ site_prices: prices, status: "published", approved_fingerprint: row.latest_fingerprint, change_note: null, priced_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq("source", data.source).eq("model_id", data.model_id);
    if (error) throw new Error("保存失败，请重试");
    return { ok: true };
  });

const SCAN_SOURCES = [["A", "渠道A"], ["B", "渠道B"], ["C", "渠道C"], ["D", "Muse"], ["I", "图片"]] as const;

/** Owner-only: re-read every upstream model list now so new models and price changes are recorded immediately. */
export const adminScanModels = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const results = await Promise.all(SCAN_SOURCES.map(async ([source, label]) => {
      try {
        const models = await Promise.race([
          fetchModels(source),
          new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), 20_000)),
        ]);
        return { label, ok: true, count: models.length };
      } catch (e) {
        console.error(e);
        return { label, ok: false, count: 0 };
      }
    }));
    return { results };
  });

export const adminLookupCode = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ code: z.string().trim().min(1).max(128) }).parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row } = await supabaseAdmin.from("redeem_codes").select("code,credits,used_at,used_by").eq("code", data.code).maybeSingle();
    if (!row) return { found: false as const };
    if (!row.used_by) return { found: true as const, used: false as const, credits: Number(row.credits) };
    const { data: profile } = await supabaseAdmin.from("profiles").select("id,username,credits").eq("id", row.used_by).maybeSingle();
    return { found: true as const, used: true as const, credits: Number(row.credits), usedAt: row.used_at, userId: row.used_by, username: (profile?.username as string | null) ?? null, balance: Number(profile?.credits ?? 0) };
  });

export const adminResetPassword = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ userId: z.string().uuid(), password: z.string().min(6).max(128) }).parse(input))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.updateUserById(data.userId, { password: data.password });
    if (error) throw new Error(error.code === "weak_password" ? "密码太简单，请换一个" : "重置失败");
    return { ok: true };
  });
