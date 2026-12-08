import { expect, it } from "vitest";
import { planCarry } from "@/lib/carry-references";
import { adaptChannelB } from "@/lib/channel-b";
const base = { id: "m", model: "m", name: "M", price: 1, requires_media: 0, allowed_durations: [5], allowed_ratios: ["16:9"], resolutions: ["720p"] };
const img = { id: "i1", original: new File(["x"], "a.png", { type: "image/png" }) };
const aud = { id: "a1", original: new File(["x"], "a.mp3", { type: "audio/mpeg" }) };
it("switches to reference mode instead of text when images are uploaded", () => {
  const model = adaptChannelB({ ...base, max_images: 9, max_videos: 0, max_audios: 0 });
  const plan = planCarry(model, "references", [img], [], []);
  expect(plan.mode).toBe("references");
  expect(plan.keep.images).toHaveLength(1);
});
it("keeps audio when the new model accepts audio", () => {
  const model = adaptChannelB({ ...base, max_images: 9, max_videos: 0, max_audios: 3 });
  expect(planCarry(model, "references", [], [], [aud]).keep.audios).toHaveLength(1);
});
it("drops audio when the new model does not accept audio", () => {
  const model = adaptChannelB({ ...base, max_images: 9, max_videos: 0, max_audios: 0 });
  const plan = planCarry(model, "references", [img], [], [aud]);
  expect(plan.keep.audios).toHaveLength(0);
  expect(plan.dropped.map((d) => d.id)).toEqual(["a1"]);
});
it("stays in text mode with no references", () => {
  const model = adaptChannelB({ ...base, max_images: 9, max_videos: 0, max_audios: 0 });
  expect(planCarry(model, "references", [], [], []).mode).toBe("text");
});
