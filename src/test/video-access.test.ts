import { expect, it } from "vitest";
import { validVideoSignature, videoSignature } from "@/lib/video-access.server";

it("only accepts unexpired signatures for the exact task", async () => {
  const now = 100000;
  const expires = now + 1800000;
  const signature = await videoSignature("owner-task", expires, "test-secret");
  expect(await validVideoSignature("owner-task", expires, signature, "test-secret", now)).toBe(true);
  expect(await validVideoSignature("other-task", expires, signature, "test-secret", now)).toBe(false);
  expect(await validVideoSignature("owner-task", expires, signature, "test-secret", expires)).toBe(false);
  expect(await validVideoSignature("owner-task", expires, "", "test-secret", now)).toBe(false);
});