/**
 * Renderer-side frame pump for Motion Lyric Studio.
 * Renders deterministic 1920x1080 RGBA frames from motionCanvasEngine
 * and streams them over IPC to electron/motion/motionRenderer.cjs (ffmpeg-static).
 */

import { renderMotionFrame } from "./motionCanvasEngine.js";
import { computeSlideSpecHash } from "./motionSchema.js";
import { ensureMotionFontsLoaded } from "./fontLoader.js";

export async function renderSlideToVideo({
  songId,
  songTitle = "",
  slideSpec,
  movFileBaseName = "",
  previousMovPath = "",
  width = 1920,
  height = 1080,
  fps = 30,
  renderWebm = true,
  renderMov = true,
  exportMovPath = "",
  movCodec = "prores_4444",
  reuseCanvas = null,
  onProgress,
  signal
}) {
  const api = window.electronAPI?.motionStudio;
  if (!api) {
    return { ok: false, error: "Fitur render video hanya tersedia di aplikasi desktop Electron." };
  }

  await ensureMotionFontsLoaded();

  const durationSec = Math.max(1.5, Number(slideSpec.totalDurationSec || 4.5));
  const totalFrames = Math.max(15, Math.ceil(durationSec * fps));
  const specHash = computeSlideSpecHash(slideSpec);
  const sessionId = `ren-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const canvas = reuseCanvas || document.createElement("canvas");
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });

  const startRes = await api.renderStart({
    sessionId,
    songId,
    songTitle,
    slideId: slideSpec.slideId,
    movFileBaseName,
    previousMovPath,
    specHash,
    width,
    height,
    fps,
    renderWebm,
    renderMov,
    exportMovPath,
    movCodec
  });

  if (!startRes?.ok) {
    return { ok: false, error: startRes?.error || "Gagal memulai sesi render FFmpeg." };
  }

  try {
    for (let f = 0; f < totalFrames; f++) {
      if (signal?.aborted) {
        await api.renderCancel(sessionId);
        return { ok: false, canceled: true, error: "Render dibatalkan." };
      }

      const tSec = f / fps;
      renderMotionFrame(ctx, slideSpec, tSec, width, height);
      const imageData = ctx.getImageData(0, 0, width, height);
      const uint8 = new Uint8Array(
        imageData.data.buffer,
        imageData.data.byteOffset,
        imageData.data.byteLength
      );
      await api.renderFrame(sessionId, uint8);

      if (onProgress && (f % 3 === 0 || f === totalFrames - 1)) {
        onProgress({
          frame: f + 1,
          totalFrames,
          percent: Math.round(((f + 1) / totalFrames) * 100)
        });
      }
    }

    const finishRes = await api.renderFinish(sessionId);
    if (!finishRes?.ok) {
      return { ok: false, error: finishRes?.error || "Gagal menyelesaikan encoding video." };
    }

    return {
      ok: true,
      specHash,
      webmPath: finishRes.webmPath || "",
      movPath: finishRes.movPath || "",
      cleanedOldFiles: finishRes.cleanedOldFiles || 0
    };
  } catch (err) {
    try {
      await api.renderCancel(sessionId);
    } catch (_) {}
    return { ok: false, error: err?.message || String(err) };
  }
}
