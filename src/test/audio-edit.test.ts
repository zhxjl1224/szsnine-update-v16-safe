// @vitest-environment node
import { readFile } from "node:fs/promises";
import { expect, it } from "vitest";
import { Input, BlobSource, ALL_FORMATS } from "mediabunny";
import { copyAudioClip } from "@/lib/audio-edit";

it("extracts only the audio track without transcoding the generated video", async () => {
  const data = await readFile(new URL("./fixtures/audio-source.mp4", import.meta.url));
  const original = new File([data], "video.mp4", { type: "video/mp4" });
  const result = await copyAudioClip(original, 0.2, 1, "音频");
  if (!result) throw new Error("Audio packet copying unavailable");
  expect(result.type).toBe("audio/mp4");
  const input = new Input({ source: new BlobSource(result), formats: ALL_FORMATS });
  try {
    expect(await input.getVideoTracks()).toHaveLength(0);
    expect(await input.getAudioTracks()).toHaveLength(1);
    expect(await input.computeDuration()).toBeCloseTo(0.8, 1);
  } finally { input.dispose(); }
});

it("trims an already uploaded AAC audio file without changing its codec", async () => {
  const data = await readFile(new URL("./fixtures/audio-source.mp4", import.meta.url));
  const extracted = await copyAudioClip(new File([data], "video.mp4"), 0, 1.2, "音频");
  if (!extracted) throw new Error("Missing extracted audio");
  const clipped = await copyAudioClip(extracted, 0.2, 0.8, "裁切");
  if (!clipped) throw new Error("Missing audio clip");
  const input = new Input({ source: new BlobSource(clipped), formats: ALL_FORMATS });
  try {
    expect(await (await input.getPrimaryAudioTrack())?.getCodec()).toBe("aac");
    expect(await input.computeDuration()).toBeCloseTo(0.6, 1);
  } finally { input.dispose(); }
});