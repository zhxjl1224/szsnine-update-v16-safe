import type { QoraModel } from "./pricing";

// Qora currently returns route IDs in `model`, so taxonomy must not be
// inferred from channel names (several unrelated routes share a name).
const ROUTE_TAXONOMY: Record<string, { series: string; version: string }> = {
  "qr-v044": { series: "Seedance", version: "2.5" },
  "qr-v007": { series: "Seedance", version: "2.5" },
  "qr-v042": { series: "Seedance", version: "2.5" },
  "qr-v018": { series: "Seedance", version: "2.0" },
  "qr-v019": { series: "Seedance", version: "2.0 Mini" },
  "qr-v036": { series: "Seedance", version: "2.0 Fast" },
  "qr-v020": { series: "Seedance", version: "2.0 Fast" },
  "qr-v038": { series: "MiniMax", version: "H3" },
  "qr-v024": { series: "MiniMax", version: "H3" },
  "qr-v025": { series: "MiniMax", version: "H3" },
  "qr-v026": { series: "MiniMax", version: "H3" },
  "qr-v027": { series: "MiniMax", version: "H3" },
  "qr-v028": { series: "MiniMax", version: "H3" },
  "qr-v032": { series: "MiniMax", version: "H3" },
  "qr-v043": { series: "Wan", version: "3.0" },
  "qr-v045": { series: "Seedance", version: "2.0" },
  "qr-v048": { series: "Seedance", version: "2.5" },
  "qr-v049": { series: "Seedance", version: "2.0" },
  "qr-v050": { series: "Seedance", version: "2.0 Fast" },
  "qr-v051": { series: "Seedance", version: "2.0 Mini" },
  "qr-v047": { series: "动作迁移", version: "角色替换" },
};

export type CatalogPlan = QoraModel & { series: string; version: string; displayName: string };
export type BillingFilter = "all" | "second" | "generation";
export type ModelChannel = "A" | "B" | "C" | "D";

export function modelsForChannel(models: QoraModel[], channel: ModelChannel): QoraModel[] {
  return models.filter((m) => (m.source ?? "A") === channel);
}

const CHANNEL_B_TAXONOMY: Record<string, { series: string; version: string }> = {
  "al–seedance25": { series: "Seedance", version: "2.5" },
  "sd-2.5-d3": { series: "Seedance", version: "2.5" },
  "seedance-2.0-r1": { series: "Seedance", version: "2.5" },
  "sd25-1-pro": { series: "Seedance", version: "2.5" },
  "kontony-seedance-2.0": { series: "Seedance", version: "2.0" },
  "sd-2-c7": { series: "Seedance", version: "2.0" },
  "tian-seedance20": { series: "Seedance", version: "2.0" },
  "tejiasd-mini-720p": { series: "Seedance", version: "2.0 Mini" },
  "w3-c1": { series: "Wan", version: "3.0" },
  "wan3-prime": { series: "Wan", version: "3.0" },
  "wan3-1080p": { series: "Wan", version: "3.0" },
  "H3video-768": { series: "MiniMax", version: "H3" },
  "y-seedance2.5": { series: "Seedance", version: "2.5" },
  "seedance-2.5-pa-720p": { series: "Seedance", version: "2.5" },
  "seedance-2.5-pa-480p": { series: "Seedance", version: "2.5" },
  "tk-s25-720": { series: "Seedance", version: "2.5" },
  "tk-s25-480": { series: "Seedance", version: "2.5" },
  "tk-s20-720": { series: "Seedance", version: "2.0" },
  "seedance2.0-v1": { series: "Seedance", version: "2.0" },
  "seedance-2-0": { series: "Seedance", version: "2.0" },
  "seedance-2.0-mini-cc": { series: "Seedance", version: "2.0 Fast" },
};

/** Classify from the upstream's own display name/description, so new routes group automatically. */
export function inferFromName(text: string): { series: string; version: string } | undefined {
  const n = text.toLowerCase().replace(/\s+/g, "");
  if (/nano-?banana|香蕉/.test(n)) return { series: "Nano Banana", version: "图片" };
  if (/gpt-?image/.test(n)) return { series: "GPT 图片", version: "图片" };
  if (/muse/.test(n)) return { series: "Muse", version: "Video" };
  if (/minimax|海螺|h3/.test(n)) return { series: "MiniMax", version: "H3" };
  const wan = n.match(/(?:wan|万相)(\d(?:\.\d)?)/);
  if (wan) return { series: "Wan", version: wan[1]!.includes(".") ? wan[1]! : `${wan[1]}.0` };
  if (/动作迁移/.test(n)) return { series: "动作迁移", version: "角色替换" };
  const sd = n.match(/(?:seedance|sd)?(\d\.\d)/);
  if (sd && /^[1-9]\./.test(sd[1]!)) {
    const tier = /fast/.test(n) ? " Fast" : /mini/.test(n) ? " Mini" : "";
    return { series: "Seedance", version: sd[1] + tier };
  }
  return undefined;
}

export function modelCatalog(models: QoraModel[]): CatalogPlan[] {
  // displayName shows the channel's original name, as the site owner decided.
  return models.map((m) => ({
    ...m,
    displayName: m.name,
    ...(inferFromName(m.name) ?? (m.source === "C" ? { "seedance-2.5-special2": { series: "Seedance", version: "2.5" } } : m.source === "B" ? CHANNEL_B_TAXONOMY : ROUTE_TAXONOMY)[m.id] ?? { series: "其他", version: m.model && m.model !== m.id ? m.model : "未分类" }),
  }));
}

export function plansFor(catalog: CatalogPlan[], series: string, version: string, billing: BillingFilter = "all") {
  return catalog
    .filter((m) => m.series === series && m.version === version && (billing === "all" || m.billing === billing))
    .sort((a, b) => a.id.localeCompare(b.id));
}

export function planAvailable(plan: QoraModel) {
  return plan.available && !plan.specifications_pending;
}

export function preferredPlan(plans: CatalogPlan[]) {
  return plans.find(planAvailable) ?? plans[0];
}

export function durationLabel(model: QoraModel) {
  if (!model.durations.length) return "时长待公布";
  if (model.durations.length === 1) return `固定 ${model.durations[0]} 秒`;
  const sorted = [...model.durations].sort((a, b) => a - b);
  if (sorted.every((d, i) => i === 0 || d === (sorted[i - 1] ?? 0) + 1)) return `${sorted[0]}–${sorted[sorted.length - 1]} 秒`;
  return `${sorted.join(" / ")} 秒`;
}