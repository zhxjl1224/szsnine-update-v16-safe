import { describe, expect, it } from "vitest";
import { TASK_RETENTION_HOURS, elapsedText, isPastRetention, retentionLeftText, retentionCutoff, taskStartTime, taskDurationSeconds } from "@/lib/task-retention";

const NOW = Date.parse("2026-11-15T12:00:00.000Z");
const at = (hoursAgo: number) => new Date(NOW - hoursAgo * 60 * 60 * 1000).toISOString();

describe("task retention", () => {
  it("preserves the start timestamp to the second in Beijing time", () => {
    expect(taskStartTime("2026-11-15T18:00:07Z")).toBe("2026/11/16 02:00:07");
  });

  it("freezes completed duration at the saved finish even when reopened later", () => {
    const start = "2026-11-15T11:00:00Z";
    const finish = "2026-11-15T11:03:20Z";
    expect(taskDurationSeconds(start, finish, "completed", NOW)).toBe(200);
    expect(taskDurationSeconds(start, finish, "completed", NOW + 3600000)).toBe(200);
  });

  it("counts running duration from creation in seconds", () => {
    expect(taskDurationSeconds("2026-11-15T11:59:30Z", "2026-11-15T11:59:40Z", "queued", NOW)).toBe(30);
  });

  it("freezes failed and expired durations and rejects invalid timestamps", () => {
    for (const status of ["failed", "expired"]) {
      expect(taskDurationSeconds("2026-11-15T11:00:00Z", "2026-11-15T11:00:17Z", status, NOW)).toBe(17);
    }
    expect(taskDurationSeconds("invalid", "invalid", "completed", NOW)).toBe(null);
  });
  it("keeps the owner's 48 hour window", () => {
    expect(TASK_RETENTION_HOURS).toBe(48);
    expect(retentionCutoff(NOW)).toBe(NOW - 48 * 60 * 60 * 1000);
  });

  it("shows a completed task until the 48th hour", () => {
    expect(isPastRetention("completed", at(47.98), NOW)).toBe(false);
  });

  it("hides a completed task once 48 hours pass", () => {
    expect(isPastRetention("completed", at(48), NOW)).toBe(true);
    expect(isPastRetention("completed", at(49), NOW)).toBe(true);
  });

  it("hides failed and expired tasks on the same clock", () => {
    expect(isPastRetention("failed", at(49), NOW)).toBe(true);
    expect(isPastRetention("expired", at(49), NOW)).toBe(true);
    expect(isPastRetention("failed", at(2), NOW)).toBe(false);
  });

  it("keeps a task that is still running", () => {
    expect(isPastRetention("queued", at(60), NOW)).toBe(false);
    expect(isPastRetention("delivery_blocked", at(60), NOW)).toBe(false);
  });

  it("counts the hours left before a task is cleared", () => {
    expect(retentionLeftText(at(10), NOW)).toBe("剩 38 小时");
    expect(retentionLeftText(at(47.5), NOW)).toBe("不足 1 小时");
    expect(retentionLeftText(at(50), NOW)).toBe("");
  });

  it("counts elapsed time for a running task", () => {
    expect(elapsedText(new Date(NOW - 30 * 1000).toISOString(), NOW)).toBe("已进行 30 秒");
    expect(elapsedText(new Date(NOW - 3 * 60 * 1000 - 20 * 1000).toISOString(), NOW)).toBe("已进行 3 分 20 秒");
    expect(elapsedText(at(2.5), NOW)).toBe("已进行 2 小时 30 分");
    expect(elapsedText("not-a-date", NOW)).toBe("");
  });
});
