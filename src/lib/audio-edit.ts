/** Audio-only packet copying avoids video decoding and the large FFmpeg download. */
export async function copyAudioClip(file: File, start: number, end: number, suffix: string): Promise<File | null> {
  const { Input, BlobSource, ALL_FORMATS, Output, BufferTarget, Mp4OutputFormat, Mp3OutputFormat, WavOutputFormat, Conversion } = await import("mediabunny");
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  try {
    const track = await input.getPrimaryAudioTrack();
    if (!track) throw new Error("这个素材没有音轨，无法转为音频");
    const codec = await track.getCodec();
    const format = codec === "mp3" ? new Mp3OutputFormat() : codec?.startsWith("pcm-") ? new WavOutputFormat() : new Mp4OutputFormat();
    const target = new BufferTarget();
    const output = new Output({ format, target });
    const conversion = await Conversion.init({
      input, output, tracks: "primary", video: { discard: true },
      trim: { start, end }, tags: {}, showWarnings: false,
      // Audio packet boundaries are typically about 20ms; never transcode video.
      copy: { mode: "forced", boundaryPolicy: "shrink", shiftTolerance: Infinity, boundaryTolerance: 0.1 },
    });
    if (!conversion.isValid || !conversion.utilizedTracks.some((item) => item.type === "audio")) return null;
    await conversion.execute();
    if (!target.buffer?.byteLength) return null;
    const extension = codec === "mp3" ? "mp3" : codec?.startsWith("pcm-") ? "wav" : "m4a";
    const mime = extension === "mp3" ? "audio/mpeg" : extension === "wav" ? "audio/wav" : "audio/mp4";
    return new File([target.buffer], `${file.name.replace(/\.[^.]+$/, "")}-${suffix}.${extension}`, { type: mime });
  } finally {
    input.dispose();
  }
}