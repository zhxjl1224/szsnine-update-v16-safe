import { expect, it } from "vitest";
import { announcementDay, announcementSchema, shouldOpenAnnouncement, visibleAnnouncement } from "@/lib/announcement";

it("shows published notices and hides disabled notices without deleting their text", () => {
  expect(visibleAnnouncement({ announcement_text: "维护通知\n明天恢复", announcement_enabled: true })).toBe("维护通知\n明天恢复");
  expect(visibleAnnouncement({ announcement_text: "维护通知", announcement_enabled: false })).toBe("");
});
it("requires content before publishing a notice", () => {
  expect(announcementSchema.safeParse({ announcement_text: "   ", announcement_enabled: true }).success).toBe(false);
  expect(announcementSchema.safeParse({ announcement_text: "", announcement_enabled: false }).success).toBe(true);
});
it("opens the notice on the first visit each day, not again on the same day", () => {
  expect(shouldOpenAnnouncement("通知", null, "2026-11-09")).toBe(true);
  expect(shouldOpenAnnouncement("通知", "2026-11-09|通知", "2026-11-09")).toBe(false);
  expect(shouldOpenAnnouncement("通知", "2026-11-09|通知", "2026-11-10")).toBe(true);
});
it("opens again the same day when a new notice is published", () => {
  expect(shouldOpenAnnouncement("新通知", "2026-11-09|通知", "2026-11-09")).toBe(true);
  expect(shouldOpenAnnouncement("", null, "2026-11-09")).toBe(false);
});
it("uses the Chinese calendar day for daily notices", () => {
  expect(announcementDay(new Date("2026-11-08T16:00:00Z"))).toBe("2026-11-09");
  expect(announcementDay(new Date("2026-11-08T15:59:59Z"))).toBe("2026-11-08");
});