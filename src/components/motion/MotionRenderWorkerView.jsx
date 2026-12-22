import { useEffect, useRef } from "react";
import { renderSlideToVideo } from "../../lib/motion/motionRenderClient";
import { ensureMotionFontsLoaded } from "../../lib/motion/fontLoader";

/**
 * Headless background render worker loaded inside a hidden Electron BrowserWindow
 * (?mode=motion-render-worker). Keeps 1920x1080 Canvas rendering & getImageData
 * completely off the Motion Studio editor's main thread.
 */
export function MotionRenderWorkerView() {
  const canvasRef = useRef(null);
  const activeAbortRef = useRef(null);
  const activeJobIdRef = useRef("");

  useEffect(() => {
    const api = window.electronAPI?.motionStudio;
    if (!api) return undefined;

    if (!canvasRef.current) {
      const c = document.createElement("canvas");
      c.width = 1920;
      c.height = 1080;
      canvasRef.current = c;
    }

    const unsubs = [];

    if (api.onWorkerCancelJob) {
      unsubs.push(
        api.onWorkerCancelJob((jobId) => {
          if (!jobId || jobId === activeJobIdRef.current) {
            activeAbortRef.current?.abort();
          }
        })
      );
    }

    if (api.onWorkerJob) {
      unsubs.push(
        api.onWorkerJob(async (job) => {
          if (!job || !job.jobId) return;
          const ac = new AbortController();
          activeAbortRef.current = ac;
          activeJobIdRef.current = job.jobId;

          try {
            const res = await renderSlideToVideo({
              songId: job.songId,
              songTitle: job.songTitle,
              slideSpec: job.slideSpec,
              movFileBaseName: job.movFileBaseName || "",
              previousMovPath: job.previousMovPath || "",
              width: job.width || 1920,
              height: job.height || 1080,
              fps: job.fps || job.slideSpec?.fps || 30,
              renderWebm: job.renderWebm !== false,
              renderMov: Boolean(job.renderMov),
              movCodec: job.movCodec || "prores_4444",
              reuseCanvas: canvasRef.current,
              signal: ac.signal,
              onProgress: (p) => {
                api.workerProgress?.({
                  jobId: job.jobId,
                  frame: p.frame,
                  totalFrames: p.totalFrames,
                  percent: p.percent
                });
              }
            });

            api.workerComplete?.({
              jobId: job.jobId,
              result: res
            });
          } catch (err) {
            api.workerComplete?.({
              jobId: job.jobId,
              result: { ok: false, error: err?.message || String(err) }
            });
          } finally {
            if (activeJobIdRef.current === job.jobId) {
              activeAbortRef.current = null;
              activeJobIdRef.current = "";
            }
          }
        })
      );
    }

    let canceled = false;
    ensureMotionFontsLoaded()
      .catch(() => {})
      .finally(() => {
        if (!canceled) {
          api.workerReady?.();
        }
      });

    return () => {
      canceled = true;
      activeAbortRef.current?.abort();
      unsubs.forEach((u) => {
        try {
          u();
        } catch (_) {}
      });
    };
  }, []);

  return null;
}
