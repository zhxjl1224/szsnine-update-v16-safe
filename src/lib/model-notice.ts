type PendingReview = { source: string; model_id: string; status: string; latest_fingerprint: string };

export function pendingNoticeTokens(rows: PendingReview[]) {
  return rows.filter((r) => r.status !== "published").map((r) => JSON.stringify([r.source, r.model_id, r.status, r.latest_fingerprint])).sort();
}

export function hasUnseenModelNotice(tokens: string[], dismissed: string[]) {
  const seen = new Set(dismissed);
  return tokens.some((token) => !seen.has(token));
}