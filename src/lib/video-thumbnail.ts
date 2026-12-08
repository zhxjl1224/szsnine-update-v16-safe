// Browser-only execution: preserve a decoded frame independently of video playback.
export function videoThumbnail(src: string): Promise<string | undefined> {
  return new Promise((resolve) => {
    const video = document.createElement("video");
    let settled = false;
    const finish = (thumbnail?: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      video.onloadeddata = null;
      video.onseeked = null;
      video.onerror = null;
      video.pause();
      video.removeAttribute("src");
      video.load();
      resolve(thumbnail);
    };
    const capture = () => {
      if (!video.videoWidth || !video.videoHeight) return finish();
      try {
        const canvas = document.createElement("canvas");
        const scale = Math.min(1, 480 / Math.max(video.videoWidth, video.videoHeight));
        canvas.width = Math.round(video.videoWidth * scale);
        canvas.height = Math.round(video.videoHeight * scale);
        const context = canvas.getContext("2d");
        if (!context) return finish();
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        finish(canvas.toDataURL("image/jpeg", 0.85));
      } catch { finish(); }
    };
    const timeout = setTimeout(() => finish(), 6000);
    video.muted = true;
    video.playsInline = true;
    video.preload = "auto";
    video.onloadeddata = () => {
      const time = Number.isFinite(video.duration) ? Math.min(0.5, video.duration / 2) : 0.1;
      if (time > 0) video.currentTime = time;
      else capture();
    };
    video.onseeked = capture;
    video.onerror = () => finish();
    video.src = src;
    video.load();
  });
}