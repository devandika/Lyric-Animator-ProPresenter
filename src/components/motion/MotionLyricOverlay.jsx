import { useEffect, useRef } from "react";
import { normalizeLyricMatchKey } from "../../lib/motion/motionSchema";
import { renderMotionFrame } from "../../lib/motion/motionCanvasEngine";

/**
 * O(1) lookup for Motion Studio clips (pre-rendered WebM Alpha OR live Canvas spec).
 * Priority: slideUuid -> presentationUuid+text -> songTitle+text -> textOnly.
 */
export function resolveMotionClipFromIndex(
  liveIndex,
  { slideUuid = "", presentationUuid = "", presentationName = "", text = "" } = {}
) {
  if (!liveIndex || !text) return null;
  const sUuid = String(slideUuid || "").toLowerCase();
  if (sUuid && liveIndex.bySlideUuid?.[sUuid]) {
    return liveIndex.bySlideUuid[sUuid];
  }
  const textKey = normalizeLyricMatchKey(text);
  if (!textKey) return null;

  const pUuid = String(presentationUuid || "").toLowerCase();
  if (pUuid && liveIndex.byPresAndText?.[`${pUuid}::${textKey}`]) {
    return liveIndex.byPresAndText[`${pUuid}::${textKey}`];
  }

  const titleKey = normalizeLyricMatchKey(presentationName);
  if (titleKey && liveIndex.byTitleAndText?.[`${titleKey}::${textKey}`]) {
    return liveIndex.byTitleAndText[`${titleKey}::${textKey}`];
  }

  if (liveIndex.byTextOnly?.[textKey]) {
    return liveIndex.byTextOnly[textKey];
  }
  return null;
}

/**
 * Real-time 60fps Canvas 2D player for unrendered Motion Studio slides.
 * Stops the RAF loop automatically once a static-idle slide finishes its entrance.
 */
function LiveMotionCanvasPlayer({ slideSpec, slideKey }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !slideSpec) return undefined;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    let rafId = 0;
    let cancelled = false;
    const startTs = performance.now();
    const totalDur = Math.max(0.5, Number(slideSpec.totalDurationSec) || 4.5);
    const hasIdleMotion = slideSpec.idle?.type && slideSpec.idle.type !== "none";

    const draw = (nowTs) => {
      if (cancelled) return;
      const elapsedSec = Math.max(0, (nowTs - startTs) / 1000);
      try {
        renderMotionFrame(ctx, slideSpec, elapsedSec, 1920, 1080);
      } catch (_) {}

      if (!hasIdleMotion && elapsedSec >= totalDur + 0.15) {
        return;
      }
      rafId = requestAnimationFrame(draw);
    };

    // Draw first frame immediately, then continue at 60fps
    draw(startTs);

    // Re-draw once fonts finish loading (if any custom/bundled font just resolved)
    if (typeof document !== "undefined" && document.fonts?.ready) {
      document.fonts.ready.then(() => {
        if (!cancelled) {
          const elapsedSec = Math.max(0, (performance.now() - startTs) / 1000);
          try {
            renderMotionFrame(ctx, slideSpec, elapsedSec, 1920, 1080);
          } catch (_) {}
        }
      });
    }

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [slideSpec, slideKey]);

  return (
    <canvas
      ref={canvasRef}
      width={1920}
      height={1080}
      style={{
        width: "100%",
        height: "100%",
        objectFit: "contain",
        display: "block"
      }}
    />
  );
}

/**
 * Hybrid Motion Studio overlay player for Live Program & Projector:
 * - Uses pre-rendered WebM VP9 Alpha when cached (0% GPU/CPU overhead, 0ms trigger latency).
 * - Automatically falls back to real-time 60fps Canvas 2D when unrendered (instant playback!).
 */
export function MotionLyricOverlay({ activeClip, nextClip, onPlaybackError = null }) {
  const videoRef = useRef(null);
  const useVideo = Boolean(activeClip?.webmUrl);
  const useLiveCanvas = !useVideo && Boolean(activeClip?.slideSpec);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !useVideo || !activeClip?.webmUrl) return;
    try {
      el.currentTime = 0;
      const playPromise = el.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch((err) => {
          if (err && err.name !== "AbortError") {
            onPlaybackError?.(activeClip.webmUrl);
          }
        });
      }
    } catch (_) {
      onPlaybackError?.(activeClip.webmUrl);
    }
  }, [useVideo, activeClip?.webmUrl, activeClip?.slideId, onPlaybackError]);

  if (!useVideo && !useLiveCanvas && !nextClip?.webmUrl) {
    return null;
  }

  return (
    <div
      className="motion-lyric-overlay"
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 18,
        pointerEvents: "none",
        overflow: "hidden"
      }}
    >
      {useVideo && (
        <video
          key={`${activeClip.slideId}-${activeClip.webmUrl}`}
          ref={videoRef}
          src={activeClip.webmUrl}
          autoPlay
          muted
          playsInline
          preload="auto"
          onError={() => onPlaybackError?.(activeClip.webmUrl)}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "contain",
            display: "block"
          }}
        />
      )}

      {useLiveCanvas && (
        <LiveMotionCanvasPlayer
          slideSpec={activeClip.slideSpec}
          slideKey={`${activeClip.songId || ""}-${activeClip.slideId || ""}-${activeClip.slideSpec?.textHash || ""}`}
        />
      )}

      {/* Hidden warm-preload slot for next slide (0ms latency on operator click) */}
      {nextClip?.webmUrl && nextClip.webmUrl !== activeClip?.webmUrl && (
        <video
          key={`preload-${nextClip.webmUrl}`}
          src={nextClip.webmUrl}
          muted
          playsInline
          preload="auto"
          aria-hidden="true"
          style={{
            position: "absolute",
            width: 1,
            height: 1,
            opacity: 0,
            pointerEvents: "none"
          }}
        />
      )}
    </div>
  );
}
