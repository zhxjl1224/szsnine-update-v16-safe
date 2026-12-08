import { z } from "zod";

export const announcementSchema = z.object({
  announcement_text: z.string().trim().max(3000, "公告内容不能超过3000字"),
  announcement_enabled: z.boolean(),
}).refine((value) => !value.announcement_enabled || value.announcement_text.length > 0, { message: "请先填写公告内容", path: ["announcement_text"] });

export function visibleAnnouncement(value: { announcement_text: string; announcement_enabled: boolean } | null | undefined) {
  return value?.announcement_enabled ? value.announcement_text.trim() : "";
}

export function announcementDay(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

export function announcementStamp(text: string, day: string) {
  return `${day}|${text}`;
}

/** Opens on the first visit each day, and again whenever a different notice is published. */
export function shouldOpenAnnouncement(text: string, lastStamp: string | null, day: string) {
  return Boolean(text) && lastStamp !== announcementStamp(text, day);
}

// Survives header remounts when private browsing or storage restrictions block persistence.
const sessionSeen = new Set<string>();
const seenKey = "szsnine.announcement.seen";
const legacyKey = "szsnine.announcement.day";

export function claimAnnouncement(text: string, day = announcementDay()) {
  if (!text) return false;
  const stamp = announcementStamp(text, day);
  let seen: string[] = [];
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(seenKey) || "[]");
    if (Array.isArray(stored)) seen = stored.filter((value): value is string => typeof value === "string");
    const legacy = localStorage.getItem(legacyKey);
    if (legacy) seen.push(legacy);
  } catch { /* in-memory deduplication remains available */ }
  const alreadySeen = sessionSeen.has(stamp) || seen.includes(stamp);
  sessionSeen.add(stamp);
  seen = [...new Set([...seen.filter((value) => value.startsWith(`${day}|`)), stamp])];
  try {
    localStorage.setItem(seenKey, JSON.stringify(seen));
    localStorage.setItem(legacyKey, stamp);
  } catch { /* do not reopen on account changes or route remounts */ }
  return !alreadySeen;
}