// Site-side task retention: finished tasks stay visible for 48 hours after creation.
// This is the owner's own rule and is independent of how long upstream keeps its copy.

export const TASK_RETENTION_HOURS = 48;

/** Statuses that have stopped moving and therefore start the 48-hour countdown. */
const FINAL = new Set(["completed", "failed", "expired"]);

export function retentionCutoff(now = Date.now()) {
  return now - TASK_RETENTION_HOURS * 60 * 60 * 1000;
}

/** Finished tasks disappear after 48 hours; live tasks stay until they finish. */
export function isPastRetention(status: string, createdAt: string, now = Date.now()) {
  if (!FINAL.has(status)) return false;
  const created = Date.parse(createdAt);
  if (!Number.isFinite(created)) return false;
  return created <= retentionCutoff(now);
}

/** Countdown shown beside a finished task, e.g. "剩 38 小时". */
export function retentionLeftText(createdAt: string, now = Date.now()) {
  const ms = Date.parse(createdAt) + TASK_RETENTION_HOURS * 60 * 60 * 1000 - now;
  if (!Number.isFinite(ms) || ms <= 0) return "";
  const hours = Math.floor(ms / (60 * 60 * 1000));
  return hours < 1 ? "不足 1 小时" : `剩 ${hours} 小时`;
}

export const RETENTION_NOTICE = `任务保留 ${TASK_RETENTION_HOURS} 小时，到期自动清除，请及时下载`;

/** Stored timestamps are displayed consistently in China Standard Time, including seconds. */
export function taskStartTime(createdAt: string) {
  if (!Number.isFinite(Date.parse(createdAt))) return "";
  return new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
  }).format(new Date(createdAt));
}

/** Final tasks freeze at the saved terminal update, never at the viewer's current clock. */
export function taskDurationSeconds(createdAt: string, updatedAt: string, status: string, now = Date.now()) {
  const end = FINAL.has(status) ? Date.parse(updatedAt) : now;
  const duration = end - Date.parse(createdAt);
  if (!Number.isFinite(duration)) return null;
  if (!FINAL.has(status)) return Math.max(0, Math.floor(duration / 1000));
  return duration >= 0 ? Math.floor(duration / 1000) : null;
}

export function taskDurationText(createdAt: string, updatedAt: string, status: string, now = Date.now()) {
  const total = taskDurationSeconds(createdAt, updatedAt, status, now);
  if (total === null) return "";
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  const duration = hours > 0 ? `${hours} 小时 ${minutes} 分 ${seconds} 秒` : minutes > 0 ? `${minutes} 分 ${seconds} 秒` : `${seconds} 秒`;
  return `${FINAL.has(status) ? "用时" : "已进行"} ${duration}`;
}

/** Elapsed time shown beside a running task, e.g. "已进行 3 分 20 秒". */
export function elapsedText(createdAt: string, now = Date.now()) {
  const ms = now - Date.parse(createdAt);
  if (!Number.isFinite(ms) || ms < 0) return "";
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) return `已进行 ${hours} 小时 ${minutes} 分`;
  if (minutes > 0) return `已进行 ${minutes} 分 ${seconds} 秒`;
  return `已进行 ${seconds} 秒`;
}
