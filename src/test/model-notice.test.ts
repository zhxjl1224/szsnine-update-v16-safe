import { expect, it } from "vitest";
import { hasUnseenModelNotice, pendingNoticeTokens } from "@/lib/model-notice";

const row = { source: "C", model_id: "seedance-2.5-flash-cc", status: "new", latest_fingerprint: "250" };
it("does not reopen dismissed changes after navigation, refresh or partial publication", () => {
  const tokens = pendingNoticeTokens([row, { ...row, model_id: "image", latest_fingerprint: "3" }]);
  expect(hasUnseenModelNotice(tokens, JSON.parse(JSON.stringify(tokens)))).toBe(false);
  expect(hasUnseenModelNotice(pendingNoticeTokens([row]), tokens)).toBe(false);
  expect(pendingNoticeTokens([{ ...row, status: "published" }])).toEqual([]);
});
it("still alerts for a new model or a new upstream price", () => {
  const dismissed = pendingNoticeTokens([row]);
  expect(hasUnseenModelNotice(pendingNoticeTokens([{ ...row, model_id: "another" }]), dismissed)).toBe(true);
  expect(hasUnseenModelNotice(pendingNoticeTokens([{ ...row, status: "paused", latest_fingerprint: "300" }]), dismissed)).toBe(true);
});