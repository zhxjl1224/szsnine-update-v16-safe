import { describe, expect, it } from "vitest";
import {
  AUDIO_WAVE_PLAYHEAD_X,
  audioTrackOffset,
  audioTrackWidth,
  audioWaveformPeaks,
  fallbackAudioWaveformPeaks,
  formatMediaDuration,
  mediaDimensionsText,
} from "./canvas-media";

describe("canvas media labels", () => {
  it("shows real image and video dimensions", () => {
    expect(mediaDimensionsText(1920, 1080)).toBe("1920×1080");
    expect(mediaDimensionsText(720, 1280)).toBe("720×1280");
    expect(mediaDimensionsText(0, 1080)).toBeNull();
  });

  it("shows audio duration in minutes and seconds", () => {
    expect(formatMediaDuration(4.9)).toBe("0:04");
    expect(formatMediaDuration(65)).toBe("1:05");
    expect(formatMediaDuration(3661)).toBe("1:01:01");
  });
});

describe("scrolling audio waveform", () => {
  it("keeps the visible viewport fixed instead of squeezing a long track into it", () => {
    expect(audioTrackWidth(4, 232)).toBe(232);
    expect(audioTrackWidth(60, 232)).toBe(1920);
  });

  it("moves a long waveform with playback under a fixed playhead", () => {
    expect(audioTrackOffset(0, 60)).toBe(AUDIO_WAVE_PLAYHEAD_X);
    expect(audioTrackOffset(10, 60)).toBe(AUDIO_WAVE_PLAYHEAD_X - 320);
    expect(audioTrackOffset(100, 60)).toBe(AUDIO_WAVE_PLAYHEAD_X - 1920);
  });

  it("uses decoded audio peaks and provides a stable display while decoding", () => {
    expect(audioWaveformPeaks(new Float32Array([0, 0.5, -1, 0.25]), 2)).toEqual([0.5, 1]);
    expect(fallbackAudioWaveformPeaks(40)).toHaveLength(40);
  });
});
