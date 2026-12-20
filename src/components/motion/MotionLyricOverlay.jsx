import { useEffect, useRef, useState } from "react";
import { normalizeLyricMatchKey } from "../../lib/motion/motionSchema";
import { renderMotionFrame } from "../../lib/motion/motionCanvasEngine";

const FADE_IN_MS = 240;
const FADE_OUT_MS = 400;

function getMotionClipIdentity(clip) {
  if (!clip || (!clip.webmUrl && !clip.slideSpec)) return "";
  return `${clip.songId || ""}|${clip.slideId || ""}|${clip.webmUrl || clip.slideSpec?.textHash || ""}`;
}

/**
 * O(1) lookup for Motion Studio clips (pre-rendered WebM Alpha OR live Canvas spec).
 * Priority: slideUuid -> presentationUuid+slideIndex -> songTitle+slideIndex -> presentationUuid+text -> songTitle+text -> textOnly.
 */
export function resolveMotionClipFromIndex(
  liveIndex,
  { slideUuid = "", presentationUuid = "", presentationName = "", slideIndex = -1, text = "" } = {}
) {
  if (!liveIndex || !text) return null;
  const sUuid = String(slideUuid || "").toLowerCase();
  if (sUuid && liveIndex.bySlideUuid?.[sUuid]) {
    return liveIndex.bySlideUuid[sUuid];
  }
  const textKey = normalizeLyricMatchKey(text);
  if (!textKey) return null;

  const pUuid = String(presentationUuid || "").toLowerCase();
  const titleKey = normalizeLyricMatchKey(presentationName);
  const validIndex = Number.isInteger(slideIndex) && slideIndex >= 0;

  if (validIndex) {
    if (pUuid) {
      const idxEntry = liveIndex.byPresAndIndex?.[`${pUuid}::${slideIndex}`];
      const entryTextKey = idxEntry?.textKey || normalizeLyricMatchKey(idxEntry?.slideSpec?.text || "");
      if (idxEntry && entryTextKey === textKey) {
        return idxEntry;
      }
    }
    if (titleKey) {
      const idxEntry = liveIndex.byTitleAndIndex?.[`${titleKey}::${slideIndex}`];
      const entryTextKey = idxEntry?.textKey || normalizeLyricMatchKey(idxEntry?.slideSpec?.text || "");
      if (idxEntry && entryTextKey === textKey) {
        return idxEntry;
      }
    }
  }

  if (pUuid && liveIndex.byPresAndText?.[`${pUuid}::${textKey}`]) {
    return liveIndex.byPresAndText[`${pUuid}::${textKey}`];
  }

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
 * Stops the RAF loop automatically once a static-idle slide finishes its entrance,
 * or freezes cleanly on its current frame while crossfading out.
 */
function LiveMotionCanvasPlayer({ slideSpec, slideKey, frozen = false }) {
  const canvasRef = useRef(null);
  const frozenRef = useRef(frozen);
  frozenRef.current = frozen;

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
      if (cancelled || frozenRef.current) return;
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
        if (!cancelled && !frozenRef.current) {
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
 * Single Motion layer (either WebM Alpha <video> or Live Canvas).
 * Preserves its DOM node across entering -> active -> exiting so crossfades never flicker or reset.
 */
function MotionClipLayer({ clip, isExiting, onPlaybackError }) {
  const videoRef = useRef(null);
  const onPlaybackErrorRef = useRef(onPlaybackError);
  onPlaybackErrorRef.current = onPlaybackError;
  const useVideo = Boolean(clip?.webmUrl);
  const useLiveCanvas = !useVideo && Boolean(clip?.slideSpec);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !useVideo || !clip?.webmUrl) return;
    try {
      if (el.paused) {
        const playPromise = el.play();
        if (playPromise && typeof playPromise.catch === "function") {
          playPromise.catch((err) => {
            if (err && err.name !== "AbortError") {
              onPlaybackErrorRef.current?.(clip.webmUrl);
            }
          });
        }
      }
    } catch (_) {
      onPlaybackErrorRef.current?.(clip.webmUrl);
    }
  }, [useVideo, clip?.webmUrl, clip?.slideId]);

  if (useVideo) {
    return (
      <video
        ref={videoRef}
        src={clip.webmUrl}
        muted
        playsInline
        preload="auto"
        onError={() => onPlaybackErrorRef.current?.(clip.webmUrl)}
        style={{
          width: "100%",
          height: "100%",
          objectFit: "contain",
          display: "block"
        }}
      />
    );
  }

  if (useLiveCanvas) {
    return (
      <LiveMotionCanvasPlayer
        slideSpec={clip.slideSpec}
        slideKey={`${clip.songId || ""}-${clip.slideId || ""}-${clip.slideSpec?.textHash || ""}`}
        frozen={isExiting}
      />
    );
  }

  return null;
}

/**
 * Hybrid Motion Studio overlay player for Live Program & Projector:
 * - Smooth GPU-composited crossfade between slides (and smooth fade-out on clear).
 * - Uses pre-rendered WebM VP9 Alpha when cached, or real-time 60fps Canvas 2D fallback.
 */
export function MotionLyricOverlay({ activeClip, nextClip, onPlaybackError = null }) {
  const [layers, setLayers] = useState([]);
  const seqRef = useRef(0);
  const lastIdentityRef = useRef("");
  const cleanupTimersRef = useRef(new Map());
  const activeClipRef = useRef(activeClip);
  activeClipRef.current = activeClip;

  const currentIdentity = getMotionClipIdentity(activeClip);

  useEffect(() => {
    if (currentIdentity === lastIdentityRef.current) return;
    lastIdentityRef.current = currentIdentity;

    const clipSnapshot = activeClipRef.current;
    const newUid = currentIdentity ? ++seqRef.current : null;

    setLayers((prev) => {
      // Mark all currently active/entering layers as exiting so they smoothly fade out
      const updated = prev.map((layer) => {
        if (layer.phase === "exiting") return layer;
        if (!cleanupTimersRef.current.has(layer.uid)) {
          const timer = setTimeout(() => {
            cleanupTimersRef.current.delete(layer.uid);
            setLayers((curr) => curr.filter((l) => l.uid !== layer.uid));
          }, FADE_OUT_MS + 40);
          cleanupTimersRef.current.set(layer.uid, timer);
        }
        return { ...layer, phase: "exiting" };
      });

      if (newUid && clipSnapshot) {
        updated.push({
          uid: newUid,
          identity: currentIdentity,
          clip: clipSnapshot,
          phase: "entering"
        });
      }
      return updated;
    });

    return undefined;
  }, [currentIdentity]);

  // Separate effect keyed on entering layer UIDs so StrictMode double-invoke
  // or rapid updates can never strand a layer at phase="entering" (opacity: 0).
  const enteringKey = layers
    .filter((l) => l.phase === "entering")
    .map((l) => l.uid)
    .join(",");

  useEffect(() => {
    if (!enteringKey) return undefined;
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        setLayers((curr) =>
          curr.some((l) => l.phase === "entering")
            ? curr.map((l) => (l.phase === "entering" ? { ...l, phase: "active" } : l))
            : curr
        );
      });
    });
    return () => {
      cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
    };
  }, [enteringKey]);

  useEffect(() => {
    return () => {
      for (const timer of cleanupTimersRef.current.values()) {
        clearTimeout(timer);
      }
      cleanupTimersRef.current.clear();
    };
  }, []);

  if (layers.length === 0 && !nextClip?.webmUrl) {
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
      {layers.map((layer) => {
        const isExiting = layer.phase === "exiting";
        const isActive = layer.phase === "active";
        return (
          <div
            key={layer.uid}
            style={{
              position: "absolute",
              inset: 0,
              zIndex: isExiting ? 1 : 2,
              opacity: isActive ? 1 : 0,
              transition: isExiting
                ? `opacity ${FADE_OUT_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`
                : `opacity ${FADE_IN_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`,
              willChange: "opacity",
              transform: "translateZ(0)",
              pointerEvents: "none"
            }}
          >
            <MotionClipLayer
              clip={layer.clip}
              isExiting={isExiting}
              onPlaybackError={onPlaybackError}
            />
          </div>
        );
      })}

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
