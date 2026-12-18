/**
 * Deterministic 60fps After Effects-Style Canvas 2D Rendering Engine
 * Renders identical frames for live studio preview, timeline scrubbing,
 * WebM VP9 Alpha rendering, and .MOV Alpha export.
 */

import {
  isLegacyPresetEntrance,
  getLegacyPresetByEntranceId,
  evalLegacyPresetEntrance,
  computeStaggerWeight,
  solveCubicBezier
} from "./legacyPresetAdapter.js";

// ─── AE Easing Curves ────────────────────────────────────────────────────────
function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

export function evalEasing(tRaw, easing = "snappy-pop", customBezier = null) {
  const t = clamp01(tRaw);
  if (Array.isArray(customBezier) && customBezier.length === 4) {
    const [x1, y1, x2, y2] = customBezier.map(Number);
    if ([x1, y1, x2, y2].every((v) => Number.isFinite(v))) {
      return solveCubicBezier(
        t,
        clamp01(x1),
        Math.max(-0.85, Math.min(1.85, y1)),
        clamp01(x2),
        Math.max(-0.85, Math.min(1.85, y2))
      );
    }
  }
  switch (easing) {
    case "expo-out":
      return t === 1 ? 1 : 1 - Math.pow(2, -10 * t);
    case "elastic-overshoot": {
      if (t === 0 || t === 1) return t;
      // AE expression style damped overshoot (amp=0.14, freq=2.2, decay=6.5)
      const base = 1 - Math.pow(1 - t, 3);
      const wobble = Math.sin(t * Math.PI * 2.4) * Math.exp(-t * 5.2) * 0.18;
      return base + wobble;
    }
    case "smooth-cinema":
      return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    case "punch-back": {
      const c1 = 1.70158;
      const c3 = c1 + 1;
      return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
    }
    case "snappy-pop":
    default:
      // Fast attack, long cinematic settle
      return 1 - Math.pow(1 - t, 4);
  }
}

function buildCanvasFont(weight, sizePx, fontFamily, italic = false) {
  const style = italic ? "italic " : "";
  const safeFamily = fontFamily ? `"${fontFamily}", "Montserrat", sans-serif` : `"Montserrat", sans-serif`;
  return `${style}${weight || 700} ${Math.max(12, Math.round(sizePx))}px ${safeFamily}`;
}

function measureTrackedText(ctx, text, trackingPx) {
  if (!text) return 0;
  const baseW = ctx.measureText(text).width;
  if (!trackingPx || text.length <= 1) return baseW;
  return baseW + trackingPx * (text.length - 1);
}

function drawTrackedText(ctx, text, x, y, trackingPx, mode = "fill") {
  if (!text) return;
  if (!trackingPx || Math.abs(trackingPx) < 0.25) {
    if (mode === "stroke") ctx.strokeText(text, x, y);
    else ctx.fillText(text, x, y);
    return;
  }
  const totalW = measureTrackedText(ctx, text, trackingPx);
  let cursorX = x - totalW / 2;
  const prevAlign = ctx.textAlign;
  ctx.textAlign = "left";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (mode === "stroke") ctx.strokeText(ch, cursorX, y);
    else ctx.fillText(ch, cursorX, y);
    cursorX += ctx.measureText(ch).width + trackingPx;
  }
  ctx.textAlign = prevAlign;
}

// ─── Scratch canvas pool for metallic sheen / turbulent effects ──────────────
let scratchCanvas = null;
let scratchCtx = null;

function getScratchCanvas(w, h) {
  if (typeof document === "undefined") return null;
  if (!scratchCanvas) {
    scratchCanvas = document.createElement("canvas");
    scratchCtx = scratchCanvas.getContext("2d");
  }
  if (scratchCanvas.width !== w || scratchCanvas.height !== h) {
    scratchCanvas.width = w;
    scratchCanvas.height = h;
  }
  scratchCtx.clearRect(0, 0, w, h);
  return { canvas: scratchCanvas, ctx: scratchCtx };
}

/**
 * Determine which phrases are visible at `timeSec` and their smooth exit progress.
 */
function resolveVisiblePhrases(slideSpec, timeSec) {
  const phrases = slideSpec.phrases || [];
  if (phrases.length === 0) return [];

  if (slideSpec.phraseMode === "sequential") {
    return phrases
      .map((phrase, idx) => {
        const isLast = idx === phrases.length - 1;
        const start = phrase.startTime ?? 0;
        const phraseDur = Math.max(0.3, Number(phrase.duration ?? slideSpec.animation?.animDurationSec ?? 1.0));
        const end = start + phraseDur;
        // Match Out duration to the phrase's In duration so exit feels balanced and smooth
        const exitDur = phraseDur;
        if (timeSec < start - 0.02) return null;
        if (!isLast && timeSec > end + exitDur) return null;

        let exitProgress = 0; // 0 = fully present, 1 = fully exited
        if (!isLast && timeSec > end) {
          exitProgress = clamp01((timeSec - end) / exitDur);
        }
        const exitAlpha = 1 - evalEasing(exitProgress, "smooth-cinema");
        return { phrase, idx, exitAlpha, exitProgress };
      })
      .filter(Boolean);
  }

  // build-up mode: all phrases stay on screen once their startTime passes
  return phrases.map((phrase, idx) => ({
    phrase,
    idx,
    exitAlpha: 1,
    exitProgress: 0
  }));
}

/**
 * Compute AE Idle Expression transforms (Slow Camera Push-In, Wiggle, Beat Pulse, Float).
 */
function computeIdleTransform(slideSpec, timeSec) {
  const idle = slideSpec.idle || { type: "none", intensity: 0 };
  const intensity = Number(idle.intensity || 0);
  if (idle.type === "none" || intensity <= 0) {
    return { dx: 0, dy: 0, scale: 1, rotDeg: 0 };
  }

  const bpm = Math.max(45, Math.min(200, Number(slideSpec.bpm || 80)));
  const beatFreq = bpm / 60;

  switch (idle.type) {
    case "slow-push": {
      const dur = Math.max(2, slideSpec.totalDurationSec || 4.5);
      const progress = clamp01(timeSec / dur);
      return {
        dx: 0,
        dy: -8 * intensity * progress,
        scale: 1 + 0.065 * intensity * progress,
        rotDeg: 0
      };
    }
    case "gentle-zoom-in": {
      const dur = Math.max(2, slideSpec.totalDurationSec || 4.5);
      const progress = clamp01(timeSec / dur);
      const eased = 1 - Math.pow(1 - progress, 1.35);
      return {
        dx: 0,
        dy: 0,
        scale: 1 + 0.26 * intensity * eased,
        rotDeg: 0,
        trackingDelta: 0
      };
    }
    case "gentle-zoom-out": {
      const dur = Math.max(2, slideSpec.totalDurationSec || 4.5);
      const progress = clamp01(timeSec / dur);
      const eased = 1 - Math.pow(1 - progress, 1.35);
      return {
        dx: 0,
        dy: 0,
        scale: 1 + 0.26 * intensity * (1 - eased),
        rotDeg: 0,
        trackingDelta: 0
      };
    }
    case "slow-breathe": {
      // Slow ~4s breathing cycle (smooth, never twitches)
      const wave = Math.sin(timeSec * 1.55);
      return {
        dx: 0,
        dy: 0,
        scale: 1 + wave * 0.025 * intensity,
        rotDeg: 0,
        trackingDelta: 0
      };
    }
    case "gentle-sway": {
      // Soft pendulum sway with subtle horizontal drift
      const wave = Math.sin(timeSec * 1.1);
      return {
        dx: wave * 8 * intensity,
        dy: 0,
        scale: 1,
        rotDeg: wave * 1.35 * intensity,
        trackingDelta: 0
      };
    }
    case "tracking-expand": {
      const dur = Math.max(2, slideSpec.totalDurationSec || 4.5);
      const progress = clamp01(timeSec / dur);
      const eased = 1 - Math.pow(1 - progress, 1.25);
      return {
        dx: 0,
        dy: 0,
        scale: 1,
        rotDeg: 0,
        trackingDelta: 12 * intensity * eased
      };
    }
    case "wiggle": {
      // Smooth multi-octave organic AE wiggle (no high-frequency twitch)
      const f = 1.15;
      const dx =
        (Math.sin(timeSec * f * 1.9) * 0.65 + Math.sin(timeSec * f * 3.1 + 1.3) * 0.35) *
        11 *
        intensity;
      const dy =
        (Math.cos(timeSec * f * 1.6 + 0.5) * 0.65 + Math.sin(timeSec * f * 2.7 + 2.1) * 0.35) *
        8 *
        intensity;
      const rotDeg = Math.sin(timeSec * f * 1.2 + 0.8) * 1.1 * intensity;
      return { dx, dy, scale: 1, rotDeg };
    }
    case "beat-pulse": {
      // C1-continuous smooth beat breath (zero 1-frame snap/twitch at beatPhase=0)
      const beatPhase = ((timeSec * beatFreq) % 1 + 1) % 1;
      const shaped = Math.sin(Math.PI * Math.pow(beatPhase, 0.42));
      const pulse = shaped * shaped * 0.036 * intensity;
      return { dx: 0, dy: 0, scale: 1 + pulse, rotDeg: 0 };
    }
    case "float-drift": {
      const dx = Math.sin(timeSec * 0.85) * 12 * intensity;
      const dy = Math.cos(timeSec * 0.65) * 9 * intensity;
      return { dx, dy, scale: 1 + Math.sin(timeSec * 0.5) * 0.015 * intensity, rotDeg: 0 };
    }
    default:
      return { dx: 0, dy: 0, scale: 1, rotDeg: 0 };
  }
}

/**
 * Compute per-word entrance state (position offset, scale, alpha, tracking delta, clip, blur).
 */
function computeEntranceState(slideSpec, itemStart, timeSec, wordIndex, customDurSec = null) {
  const anim = slideSpec.animation || {};
  const type = anim.entranceType || "blur-rise";
  const dur = Math.max(0.15, Number(customDurSec || anim.animDurationSec || 0.6));

  if (isLegacyPresetEntrance(type)) {
    const easingName = anim.easing || "snappy-pop";
    const legacyState = evalLegacyPresetEntrance(type, itemStart, timeSec, dur, (t) =>
      evalEasing(t, easingName, anim.cubicBezier)
    );
    if (legacyState) return legacyState;
  }

  const rawT = (timeSec - itemStart) / dur;
  if (rawT <= 0) {
    return { visible: false, alpha: 0, dx: 0, dy: 0, scaleX: 1, scaleY: 1, rotDeg: 0, trackingDelta: 0, blurPx: 0, clipRatio: 0, velocity: 0 };
  }

  const p = evalEasing(rawT, anim.easing || "snappy-pop", anim.cubicBezier);
  const inv = 1 - p;
  const invPos = Math.max(0, inv);
  const velocity = rawT < 1 ? Math.pow(1 - clamp01(rawT), 2) : 0;

  switch (type) {
    case "pop-slam":
      return {
        visible: true,
        alpha: clamp01(rawT * 3.5),
        dx: 0,
        dy: inv * 24,
        scaleX: 0.45 + 0.55 * p,
        scaleY: 0.45 + 0.55 * p,
        rotDeg: 0,
        trackingDelta: 0,
        blurPx: velocity * 6,
        clipRatio: 1,
        velocity
      };
    case "perspective-slam":
      return {
        visible: true,
        alpha: clamp01(rawT * 4.2),
        dx: (wordIndex % 2 === 0 ? -1 : 1) * inv * 65,
        dy: inv * -28,
        scaleX: 1.85 - 0.85 * p,
        scaleY: 1.55 - 0.55 * p,
        rotDeg: (wordIndex % 2 === 0 ? -7 : 7) * inv,
        trackingDelta: inv * 16,
        blurPx: velocity * 14,
        clipRatio: 1,
        velocity
      };
    case "track-matte-up":
      return {
        visible: true,
        alpha: clamp01(rawT * 4),
        dx: 0,
        dy: inv * 95,
        scaleX: 1,
        scaleY: 1,
        rotDeg: 0,
        trackingDelta: 0,
        blurPx: velocity * 5,
        clipRatio: clamp01(p),
        velocity
      };
    case "track-matte-split":
      return {
        visible: true,
        alpha: clamp01(rawT * 3.5),
        dx: (wordIndex % 2 === 0 ? -1 : 1) * inv * 110,
        dy: 0,
        scaleX: 1,
        scaleY: 1,
        rotDeg: 0,
        trackingDelta: 0,
        blurPx: velocity * 6,
        clipRatio: clamp01(p),
        velocity
      };
    case "tracking-contract":
      return {
        visible: true,
        alpha: clamp01(p * 1.25),
        dx: 0,
        dy: inv * 18,
        scaleX: 1 + inv * 0.08,
        scaleY: 1,
        rotDeg: 0,
        trackingDelta: inv * 34,
        blurPx: velocity * 8,
        clipRatio: 1,
        velocity
      };
    case "turbulent-morph":
      return {
        visible: true,
        alpha: clamp01(rawT * 2.8),
        dx: 0,
        dy: inv * 14,
        scaleX: 1 + inv * 0.14,
        scaleY: 1 - inv * 0.08,
        rotDeg: 0,
        trackingDelta: inv * 6,
        blurPx: velocity * 7,
        clipRatio: 1,
        velocity,
        turbulenceProgress: invPos
      };
    case "cross-dissolve":
      return {
        visible: true,
        alpha: clamp01(p),
        dx: 0,
        dy: inv * 12,
        scaleX: 1,
        scaleY: 1,
        rotDeg: 0,
        trackingDelta: inv * 3,
        blurPx: invPos * 4,
        clipRatio: 1,
        velocity: velocity * 0.3
      };
    case "kinetic-slide-left":
      return {
        visible: true,
        alpha: clamp01(rawT * 3.5),
        dx: inv * 150,
        dy: 0,
        scaleX: 1,
        scaleY: 1,
        rotDeg: 0,
        trackingDelta: 0,
        blurPx: velocity * 10,
        clipRatio: 1,
        velocity
      };
    case "echo-expand":
      return {
        visible: true,
        alpha: clamp01(rawT * 2.8),
        dx: 0,
        dy: 0,
        scaleX: 0.86 + 0.14 * p,
        scaleY: 0.86 + 0.14 * p,
        rotDeg: 0,
        trackingDelta: inv * 18,
        blurPx: velocity * 6,
        clipRatio: 1,
        velocity,
        echoSpread: p
      };
    case "char-stretch-snap":
      return {
        visible: true,
        alpha: clamp01(rawT * 3.8),
        dx: 0,
        dy: inv * -18,
        scaleX: 0.78 + 0.22 * p,
        scaleY: 2.35 - 1.35 * p,
        rotDeg: 0,
        trackingDelta: inv * -4,
        blurPx: velocity * 10,
        clipRatio: 1,
        velocity
      };
    case "char-rack-focus": {
      const randDelay = ((wordIndex * 37) % 10) * 0.025;
      const adjT = clamp01((timeSec - (itemStart + randDelay)) / dur);
      const ap = evalEasing(adjT, anim.easing || "smooth-cinema");
      const ainv = 1 - ap;
      const ainvPos = Math.max(0, ainv);
      return {
        visible: adjT > 0,
        alpha: clamp01(ap * 1.15),
        dx: 0,
        dy: ainv * 10,
        scaleX: 1.08 - 0.08 * ap,
        scaleY: 1.08 - 0.08 * ap,
        rotDeg: 0,
        trackingDelta: ainv * 8,
        blurPx: ainvPos * 24,
        clipRatio: 1,
        velocity: ainvPos * 0.4
      };
    }
    case "outline-ignite":
      return {
        visible: true,
        alpha: clamp01(rawT * 4.5),
        dx: 0,
        dy: inv * 14,
        scaleX: 0.92 + 0.08 * p,
        scaleY: 0.92 + 0.08 * p,
        rotDeg: 0,
        trackingDelta: inv * 12,
        blurPx: velocity * 6,
        clipRatio: 1,
        velocity,
        outlineOnlyPhase: rawT < 0.46 ? 1 - rawT / 0.46 : 0
      };
    case "glitch-block-reveal":
      return {
        visible: true,
        alpha: clamp01(rawT * 5),
        dx: rawT < 0.35 ? Math.sin(wordIndex * 19 + timeSec * 70) * 18 * inv : 0,
        dy: 0,
        scaleX: 1,
        scaleY: 1,
        rotDeg: 0,
        trackingDelta: 0,
        blurPx: 0,
        clipRatio: 1,
        velocity,
        glitchPhase: rawT < 0.42 ? 1 - rawT / 0.42 : 0
      };
    case "italic-expand":
      return {
        visible: true,
        alpha: clamp01(rawT * 3.2),
        dx: inv * -26,
        dy: 0,
        scaleX: 0.36 + 0.64 * p,
        scaleY: 1,
        rotDeg: 0,
        trackingDelta: inv * 30,
        blurPx: velocity * 6,
        clipRatio: 1,
        velocity
      };
    // ── Resolume V2 Frame-by-Frame Entrances (15) ──
    case "word-fade-clean":
      return {
        visible: true,
        alpha: clamp01(p),
        dx: 0,
        dy: 0,
        scaleX: 1,
        scaleY: 1,
        rotDeg: 0,
        trackingDelta: 0,
        blurPx: 0,
        clipRatio: 1,
        velocity: rawT < 1 ? velocity * 0.25 : 0
      };
    case "flip-y-swap": {
      const flipProgress = clamp01(rawT * 1.15);
      const sxFlip = Math.max(0.06, Math.abs(Math.sin(flipProgress * Math.PI * 0.5)));
      return {
        visible: true,
        alpha: clamp01(rawT * 4.5),
        dx: 0,
        dy: 0,
        scaleX: sxFlip,
        scaleY: 1 + (1 - sxFlip) * 0.08,
        rotDeg: 0,
        trackingDelta: 0,
        blurPx: (1 - sxFlip) * 5,
        clipRatio: 1,
        velocity
      };
    }
    case "slit-scan-waterfall":
      return {
        visible: true,
        alpha: clamp01(rawT * 5.0),
        dx: 0,
        dy: inv * -42,
        scaleX: 1,
        scaleY: 1 + invPos * 1.85,
        rotDeg: 0,
        trackingDelta: 0,
        blurPx: velocity * 4,
        clipRatio: 1,
        velocity,
        slitScanPhase: rawT < 0.65 ? 1 - rawT / 0.65 : 0
      };
    case "rgb-scanline-stretch":
      return {
        visible: true,
        alpha: clamp01(rawT * 4.8),
        dx: rawT < 0.48 ? Math.sin(wordIndex * 11 + timeSec * 52) * 20 * invPos : 0,
        dy: 0,
        scaleX: rawT < 0.52 ? 1.45 - 0.45 * p : 1,
        scaleY: rawT < 0.52 ? 0.55 + 0.45 * p : 1,
        rotDeg: 0,
        trackingDelta: inv * 14,
        blurPx: velocity * 5,
        clipRatio: 1,
        velocity,
        scanlineStretchPhase: rawT < 0.58 ? 1 - rawT / 0.58 : 0
      };
    case "camera-slam-zoom": {
      const slamScale = 1 + invPos * 2.45;
      return {
        visible: true,
        alpha: clamp01(rawT * 5.2),
        dx: 0,
        dy: 0,
        scaleX: slamScale,
        scaleY: slamScale,
        rotDeg: 0,
        trackingDelta: inv * 10,
        blurPx: velocity * 10,
        clipRatio: 1,
        velocity
      };
    }
    case "wireframe-slit-mask":
      return {
        visible: true,
        alpha: clamp01(rawT * 3.8),
        dx: 0,
        dy: 0,
        scaleX: 1,
        scaleY: 1,
        rotDeg: 0,
        trackingDelta: inv * 8,
        blurPx: velocity * 3,
        clipRatio: 1,
        velocity,
        wireframeSlitPhase: rawT < 0.58 ? 1 - rawT / 0.58 : 0
      };
    case "bubble-pop-grow":
      return {
        visible: true,
        alpha: clamp01(rawT * 5.5),
        dx: 0,
        dy: inv * 8,
        scaleX: Math.max(0.28, 0.35 + 0.65 * p),
        scaleY: Math.max(0.28, 0.35 + 0.65 * p),
        rotDeg: 0,
        trackingDelta: 0,
        blurPx: 0,
        clipRatio: 1,
        velocity
      };
    case "brush-sweep-accent":
      return {
        visible: true,
        alpha: clamp01(rawT * 3.6),
        dx: inv * -18,
        dy: 0,
        scaleX: 1,
        scaleY: 1,
        rotDeg: 0,
        trackingDelta: 0,
        blurPx: velocity * 2.5,
        clipRatio: 1,
        velocity,
        brushSweepPhase: rawT < 0.92 ? 1 - rawT / 0.92 : 0
      };
    case "z-tunnel-zoom": {
      const zScale = rawT < 1 ? 0.25 + 0.75 * p : 1;
      return {
        visible: true,
        alpha: clamp01(rawT * 3.2),
        dx: 0,
        dy: 0,
        scaleX: zScale,
        scaleY: zScale,
        rotDeg: 0,
        trackingDelta: 0,
        blurPx: velocity * 14,
        clipRatio: 1,
        velocity
      };
    }
    case "diagonal-shatter-in":
      return {
        visible: true,
        alpha: clamp01(rawT * 4.0),
        dx: (wordIndex % 2 === 0 ? -1 : 1) * inv * 44,
        dy: (wordIndex % 2 === 0 ? -1 : 1) * inv * 18,
        scaleX: 1 + inv * 0.08,
        scaleY: 1 + inv * 0.08,
        rotDeg: (wordIndex % 2 === 0 ? -4 : 4) * inv,
        trackingDelta: 0,
        blurPx: velocity * 5,
        clipRatio: 1,
        velocity,
        shatterPhase: rawT < 0.65 ? 1 - rawT / 0.65 : 0
      };
    case "diamond-wire-ring":
      return {
        visible: true,
        alpha: clamp01(rawT * 5.0),
        dx: 0,
        dy: 0,
        scaleX: 0.75 + 0.25 * p,
        scaleY: 0.75 + 0.25 * p,
        rotDeg: 0,
        trackingDelta: inv * 12,
        blurPx: velocity * 2,
        clipRatio: 1,
        velocity,
        outlineOnlyPhase: rawT < 0.78 ? 1 - rawT / 0.78 : 0,
        diamondRingPhase: rawT < 1.15 ? 1 - Math.min(1, rawT / 1.15) : 0
      };
    case "inverted-box-strobe":
      return {
        visible: true,
        alpha: 1,
        dx: 0,
        dy: 0,
        scaleX: 1,
        scaleY: 1,
        rotDeg: 0,
        trackingDelta: 0,
        blurPx: 0,
        clipRatio: 1,
        velocity: 0,
        strobePhase: Math.abs(Math.sin(timeSec * Math.PI * 2.1)) > 0.88 ? 1 : 0
      };
    case "cel-swoosh-type":
      return {
        visible: true,
        alpha: clamp01(rawT * 5.5),
        dx: 0,
        dy: inv * 12,
        scaleX: 0.82 + 0.18 * p,
        scaleY: 0.82 + 0.18 * p,
        rotDeg: 0,
        trackingDelta: 0,
        blurPx: 0,
        clipRatio: 1,
        velocity
      };
    case "outline-wave-fill":
      return {
        visible: true,
        alpha: clamp01(rawT * 4.2),
        dx: 0,
        dy: 0,
        scaleX: 0.96 + 0.04 * p,
        scaleY: 0.96 + 0.04 * p,
        rotDeg: 0,
        trackingDelta: inv * 6,
        blurPx: velocity * 3,
        clipRatio: 1,
        velocity,
        outlineOnlyPhase: rawT < 0.56 ? 1 - rawT / 0.56 : 0
      };
    case "saber-particle-outline":
      return {
        visible: true,
        alpha: clamp01(rawT * 4.5),
        dx: 0,
        dy: 0,
        scaleX: 0.94 + 0.06 * p,
        scaleY: 0.94 + 0.06 * p,
        rotDeg: 0,
        trackingDelta: 0,
        blurPx: velocity * 4,
        clipRatio: 1,
        velocity,
        outlineOnlyPhase: rawT < 0.9 ? 0.85 : 0,
        saberBeamPhase: rawT < 1.2 ? 1 - rawT / 1.2 : 0.35
      };
    case "blur-rise":
    default:
      return {
        visible: true,
        alpha: clamp01(p * 1.15),
        dx: 0,
        dy: inv * 46,
        scaleX: 0.94 + 0.06 * p,
        scaleY: 0.94 + 0.06 * p,
        rotDeg: 0,
        trackingDelta: inv * 5,
        blurPx: invPos * 16,
        clipRatio: 1,
        velocity
      };
  }
}

/**
 * Draw a single styled word with AE effects (Echo Stack, RGB Split, Deep Glow, Stroke, Sheen).
 */
function drawStyledWord(ctx, wordText, x, y, opts) {
  const {
    font,
    color,
    tracking,
    strokeWidth,
    strokeColor,
    glowIntensity,
    glowColor,
    rgbSplit,
    shadowBlur,
    shadowOpacity,
    echoCount,
    echoSpread,
    echoAlpha = 1,
    echoDirection = "both",
    echoMode = "vertical",
    echoTwinkle = 0,
    lineHeightPx,
    motionBlur,
    velocity,
    sheenIntensity,
    timeSec,
    turbulencePx,
    outlineOnlyPhase = 0,
    glitchPhase = 0,
    gradientSweep = 0,
    secondaryColor = "",
    rgbSplitY = 0,
    rgbSplitBurstOnly = false,
    hollowOutline = false,
    doubleOutline = false,
    grungeBoil = 0,
    colorBreath = false,
    accentSweepColor = "",
    slitScanPhase = 0,
    scanlineStretchPhase = 0,
    wireframeSlitPhase = 0,
    brushSweepPhase = 0,
    shatterPhase = 0,
    diamondRingPhase = 0,
    strobePhase = 0,
    saberBeamPhase = 0
  } = opts;

  ctx.font = font;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // Helper: deterministic pseudo-random in [0, 1)
  const hash01 = (n) => {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  };

  // Optional warm temperature color breathing (Serukan Namanya signature)
  let effectiveColor = color;
  if (colorBreath) {
    const bPhase = (Math.sin(timeSec * 1.45) + 1) * 0.5;
    if (bPhase < 0.33) effectiveColor = "#f8c8a8";
    else if (bPhase < 0.66) effectiveColor = "#fff6ee";
    else effectiveColor = "#f8d488";
  }

  // Optional inverted white-box strobe (Allahku Dahsyat Tag signature)
  if (strobePhase > 0.5) {
    const gw = Math.max(90, measureTrackedText(ctx, wordText, tracking) + 48);
    const gh = Math.max(40, lineHeightPx * 0.96);
    ctx.save();
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x - gw / 2, y - gh / 2, gw, gh);
    ctx.fillStyle = "#08080a";
    drawTrackedText(ctx, wordText, x, y, tracking, "fill");
    ctx.restore();
    return;
  }

  // 0. Vertical Slit-Scan Waterfall Drop (Terpujilah Chorus signature)
  if (slitScanPhase > 0.08) {
    const gw = Math.max(80, measureTrackedText(ctx, wordText, tracking));
    const gh = Math.max(28, lineHeightPx * 1.9);
    const bars = 9;
    const barW = gw / bars;
    ctx.save();
    for (let b = 0; b < bars; b++) {
      const bx = x - gw / 2 + b * barW;
      const bh = gh * (0.45 + 0.55 * hash01(b + Math.floor(timeSec * 24)));
      const by = y - bh * 0.5 - slitScanPhase * bh * 0.3;
      ctx.globalAlpha = 0.72 * slitScanPhase;
      ctx.fillStyle = b % 3 === 0 ? "#ff2a55" : b % 3 === 1 ? "#00e5ff" : "#ffffff";
      ctx.fillRect(bx - 1, by, barW * 0.72, bh);
    }
    ctx.restore();
  }

  // 0.1 Horizontal RGB Scanline Stretch (Terpujilah Verse signature)
  if (scanlineStretchPhase > 0.08) {
    const gw = Math.max(100, measureTrackedText(ctx, wordText, tracking));
    const gh = Math.max(24, lineHeightPx * 0.72);
    ctx.save();
    for (let b = 0; b < 4; b++) {
      const by = y - gh / 2 + (b * gh) / 4;
      const bw = gw * (0.95 + scanlineStretchPhase * 1.15);
      const bx = x - bw / 2 + Math.sin(timeSec * 45 + b * 2.3) * 26 * scanlineStretchPhase;
      ctx.globalAlpha = 0.7 * scanlineStretchPhase;
      ctx.fillStyle = b === 0 ? "#ff2a55" : b === 2 ? "#00e5ff" : "#ffffff";
      ctx.fillRect(bx, by, bw, Math.max(3, gh / 4 - 2));
    }
    ctx.restore();
    if (scanlineStretchPhase > 0.62) return;
  }

  // 0.2 Wireframe Slit-Mask Construction (Pilihanku PreChorus signature)
  if (wireframeSlitPhase > 0.08) {
    const gw = Math.max(60, measureTrackedText(ctx, wordText, tracking));
    const gh = Math.max(26, lineHeightPx * 0.76);
    const sticks = Math.max(4, Math.min(14, wordText.length * 2));
    ctx.save();
    ctx.fillStyle = effectiveColor;
    ctx.globalAlpha = 0.85 * wireframeSlitPhase;
    for (let s = 0; s < sticks; s++) {
      const sx = x - gw / 2 + (s / Math.max(1, sticks - 1)) * gw;
      const sh = gh * (0.5 + 0.5 * hash01(s + 3));
      ctx.fillRect(sx, y - sh / 2, Math.max(2, gh * 0.045), sh);
    }
    ctx.restore();
    if (wireframeSlitPhase > 0.55) return;
  }

  // 0.3 Diamond Wireframe Ring Echo (Bakar 18f signature)
  if (diamondRingPhase > 0.05) {
    const ringScale = 1 + (1 - diamondRingPhase) * 1.15;
    ctx.save();
    ctx.globalAlpha *= 0.55 * diamondRingPhase;
    ctx.strokeStyle = glowColor || "#e2e8f0";
    ctx.lineWidth = Math.max(1.5, strokeWidth || 2);
    for (let r = 1; r <= 2; r++) {
      const oy = r * lineHeightPx * 0.72 * ringScale;
      drawTrackedText(ctx, wordText, x, y - oy, tracking, "stroke");
      drawTrackedText(ctx, wordText, x, y + oy, tracking, "stroke");
    }
    ctx.restore();
  }

  // 0.4 Scanline Glitch Block Reveal (horizontal RGB glitch bars before snapping to text)
  if (glitchPhase > 0.05) {
    const gw = Math.max(80, measureTrackedText(ctx, wordText, tracking));
    const gh = Math.max(24, lineHeightPx * 0.72);
    ctx.save();
    for (let b = 0; b < 3; b++) {
      const bx = -gw / 2 + Math.sin(timeSec * 60 + b * 3.1) * 28 * glitchPhase;
      const by = -gh / 2 + (b * gh) / 3;
      const bw = gw * (0.45 + ((b * 29) % 5) * 0.12);
      ctx.fillStyle = b === 0 ? "#00e5ff" : b === 1 ? effectiveColor : "#ff2a55";
      ctx.globalAlpha = 0.75 * glitchPhase;
      ctx.fillRect(bx, by, bw, gh / 3 - 2);
    }
    ctx.restore();
    if (glitchPhase > 0.55) return;
  }

  // 0.5 Outline-to-Solid Ignite / Pure Hollow / Double Outline
  if (outlineOnlyPhase > 0.05 || hollowOutline) {
    ctx.save();
    ctx.strokeStyle = hollowOutline ? effectiveColor : glowColor || effectiveColor;
    ctx.lineWidth = Math.max(2, strokeWidth || 2.5);
    if (glowIntensity > 0) {
      ctx.shadowColor = glowColor || effectiveColor;
      ctx.shadowBlur = Math.max(3, glowIntensity * 0.5);
    }
    if (shadowOpacity > 0 && shadowBlur > 0 && hollowOutline) {
      ctx.shadowColor = `rgba(0, 0, 0, ${clamp01(shadowOpacity)})`;
      ctx.shadowBlur = shadowBlur;
    }
    drawTrackedText(ctx, wordText, x, y, tracking, "stroke");
    if (doubleOutline) {
      ctx.lineWidth = Math.max(1, (strokeWidth || 2.5) * 0.35);
      ctx.strokeStyle = glowColor || "#fb923c";
      drawTrackedText(ctx, wordText, x + 2, y + 1, tracking, "stroke");
    }
    // Saber horizontal energy beam flare across outline (Wo O Oh signature)
    if (saberBeamPhase > 0.05) {
      const gw = Math.max(80, measureTrackedText(ctx, wordText, tracking) + 40);
      ctx.fillStyle = glowColor || "#facc15";
      ctx.globalAlpha = 0.78 * saberBeamPhase;
      ctx.fillRect(x - gw / 2, y - Math.max(3, lineHeightPx * 0.06), gw, Math.max(6, lineHeightPx * 0.12));
    }
    ctx.restore();
    if (hollowOutline || outlineOnlyPhase > 0.05) return;
  }

  // 1. Echo Outline Stack (supports vertical + horizontal + deterministic twinkle!)
  if (echoCount > 0 && echoAlpha > 0.01 && echoDirection !== "none") {
    const spread = (echoSpread ?? 1) * lineHeightPx * 0.88;
    const hSpread = (echoSpread ?? 1) * Math.max(40, measureTrackedText(ctx, wordText, tracking) * 0.42);
    ctx.save();
    ctx.strokeStyle = glowColor || effectiveColor;
    ctx.lineWidth = Math.max(1.5, strokeWidth || 2);
    const prevAlpha = ctx.globalAlpha;
    for (let e = 1; e <= echoCount; e++) {
      const tw = echoTwinkle > 0 ? 0.35 + 0.65 * hash01(e * 17 + Math.floor(timeSec * 12)) : 1;
      const fade = Math.max(0.14, 0.58 - e * 0.14) * echoAlpha * tw;
      ctx.globalAlpha = prevAlpha * fade;
      ctx.shadowColor = glowColor || effectiveColor;
      ctx.shadowBlur = Math.max(2, glowIntensity * 0.28);
      if (echoMode === "horizontal") {
        drawTrackedText(ctx, wordText, x - e * hSpread, y, tracking, "stroke");
        drawTrackedText(ctx, wordText, x + e * hSpread, y, tracking, "stroke");
      } else {
        if (echoDirection === "up" || echoDirection === "both") {
          drawTrackedText(ctx, wordText, x, y - e * spread, tracking, "stroke");
        }
        if (echoDirection === "down" || echoDirection === "both") {
          drawTrackedText(ctx, wordText, x, y + e * spread, tracking, "stroke");
        }
      }
    }
    ctx.globalAlpha = prevAlpha;
    ctx.restore();
  }

  // 2. Directional Motion Blur ghost trails during fast entrance
  if (motionBlur > 0.05 && velocity > 0.08) {
    ctx.save();
    const steps = 3;
    for (let s = 1; s <= steps; s++) {
      ctx.globalAlpha *= 0.22 / s;
      const offset = s * 9 * motionBlur * velocity;
      ctx.fillStyle = effectiveColor;
      drawTrackedText(ctx, wordText, x - offset * 0.4, y + offset, tracking, "fill");
    }
    ctx.restore();
  }

  // 3. RGB Chromatic Aberration (supports diagonal rgbSplitY & burst-only mode!)
  const burstMult = rgbSplitBurstOnly ? Math.min(1, velocity * 1.45) : 1 + velocity * 1.4;
  const activeRgbX = rgbSplit * burstMult;
  const activeRgbY = rgbSplitY * burstMult;
  if (Math.abs(activeRgbX) >= 0.6 || Math.abs(activeRgbY) >= 0.6) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    ctx.globalAlpha *= 0.56;
    ctx.fillStyle = "#ff2a55";
    drawTrackedText(ctx, wordText, x - activeRgbX, y - activeRgbY, tracking, "fill");
    ctx.fillStyle = "#00e5ff";
    drawTrackedText(ctx, wordText, x + activeRgbX, y + activeRgbY, tracking, "fill");
    ctx.restore();
  }

  // 4. Drop Shadow + Multi-pass Deep Glow
  ctx.save();
  if (shadowOpacity > 0 && shadowBlur > 0) {
    ctx.shadowColor = `rgba(0, 0, 0, ${clamp01(shadowOpacity)})`;
    ctx.shadowBlur = shadowBlur;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = Math.round(shadowBlur * 0.25);
  }

  if (strokeWidth > 0) {
    ctx.lineJoin = "round";
    ctx.lineWidth = strokeWidth * 2;
    ctx.strokeStyle = strokeColor || "#000000";
    drawTrackedText(ctx, wordText, x, y, tracking, "stroke");
  }

  // Deep Glow Bloom pass (softened opacity & radius so glow stays subtle)
  if (glowIntensity > 0) {
    ctx.save();
    ctx.globalAlpha *= 0.5;
    ctx.shadowColor = glowColor || effectiveColor;
    ctx.shadowBlur = glowIntensity * 1.05;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    ctx.fillStyle = effectiveColor;
    drawTrackedText(ctx, wordText, x, y, tracking, "fill");
    ctx.restore();
  }

  // Crisp core fill (with accent edge sweep / gradient sweep / turbulent / grunge boil)
  if (brushSweepPhase > 0.04 && accentSweepColor) {
    const gw = Math.max(80, measureTrackedText(ctx, wordText, tracking));
    const edgePos = clamp01(1 - brushSweepPhase);
    const grad = ctx.createLinearGradient(x - gw / 2, y, x + gw / 2, y);
    grad.addColorStop(0, effectiveColor);
    grad.addColorStop(Math.max(0, edgePos - 0.14), effectiveColor);
    grad.addColorStop(edgePos, accentSweepColor);
    grad.addColorStop(Math.min(1, edgePos + 0.06), "rgba(255,255,255,0)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = grad;
  } else if (gradientSweep > 0.05) {
    const gw = Math.max(120, measureTrackedText(ctx, wordText, tracking));
    const shift = Math.sin(timeSec * 1.4) * gw * 0.35;
    const grad = ctx.createLinearGradient(x - gw / 2 + shift, y, x + gw / 2 + shift, y);
    grad.addColorStop(0, effectiveColor);
    grad.addColorStop(0.5, secondaryColor || glowColor || "#fdba74");
    grad.addColorStop(1, effectiveColor);
    ctx.fillStyle = grad;
  } else {
    ctx.fillStyle = effectiveColor;
  }
  // Diagonal shatter split during entry (GIOG Chorus signature)
  if (shatterPhase > 0.08) {
    const sOff = shatterPhase * lineHeightPx * 0.28;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - 1000, y - lineHeightPx, 2000, lineHeightPx);
    ctx.clip();
    drawTrackedText(ctx, wordText, x - sOff, y - sOff * 0.4, tracking, "fill");
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.rect(x - 1000, y, 2000, lineHeightPx);
    ctx.clip();
    drawTrackedText(ctx, wordText, x + sOff, y + sOff * 0.4, tracking, "fill");
    ctx.restore();
  } else if (turbulencePx > 1.2 || grungeBoil > 0.05) {
    const effWave = turbulencePx > 1.2 ? turbulencePx : grungeBoil * 2.4;
    const boilFreq = grungeBoil > 0.05 ? Math.floor(timeSec * 10) * 1.7 : timeSec * 18;
    const slices = 7;
    const bandH = Math.max(10, lineHeightPx / slices);
    for (let i = 0; i < slices; i++) {
      const sy = y - lineHeightPx * 0.6 + i * bandH;
      const wave = Math.sin(i * 1.9 + boilFreq) * effWave;
      ctx.save();
      ctx.beginPath();
      ctx.rect(x - 1000, sy, 2000, bandH + 1);
      ctx.clip();
      drawTrackedText(ctx, wordText, x + wave, y, tracking, "fill");
      ctx.restore();
    }
  } else {
    drawTrackedText(ctx, wordText, x, y, tracking, "fill");
  }
  ctx.restore();

  // 5. Metallic Light Sheen sweep (Jangan Lelah signature effect)
  if (sheenIntensity > 0.05) {
    const w = Math.ceil(measureTrackedText(ctx, wordText, tracking) + 80);
    const h = Math.ceil(lineHeightPx * 1.5);
    const scratch = getScratchCanvas(Math.max(32, w), Math.max(32, h));
    if (scratch) {
      const sctx = scratch.ctx;
      sctx.font = font;
      sctx.textAlign = "center";
      sctx.textBaseline = "middle";
      sctx.fillStyle = "#ffffff";
      drawTrackedText(sctx, wordText, scratch.canvas.width / 2, scratch.canvas.height / 2, tracking, "fill");

      sctx.globalCompositeOperation = "source-atop";
      const sweepPos = ((timeSec * 0.65) % 1.8) - 0.4;
      const gx = sweepPos * scratch.canvas.width;
      const grad = sctx.createLinearGradient(gx - 90, 0, gx + 90, scratch.canvas.height);
      grad.addColorStop(0, "rgba(255,255,255,0)");
      grad.addColorStop(0.5, `rgba(255,255,255,${clamp01(sheenIntensity * 0.78)})`);
      grad.addColorStop(1, "rgba(255,255,255,0)");
      sctx.fillStyle = grad;
      sctx.fillRect(0, 0, scratch.canvas.width, scratch.canvas.height);

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha *= 0.65;
      ctx.drawImage(scratch.canvas, x - scratch.canvas.width / 2, y - scratch.canvas.height / 2);
      ctx.restore();
    }
  }
}

function renderPhraseGroup(ctx, slideSpec, phraseEntries, timeSec, width, height, options, idle) {
  const globalTypo = slideSpec.typography || {};
  const transform = slideSpec.transform || {};
  const effects = slideSpec.effects || {};
  const layoutMode = slideSpec.layoutMode || "centered-hero";
  const scaleGlobal = width / 1920;

  // Flatten phrase entries into visual lines, carrying per-phrase override if `independent` is true
  const visualLines = [];
  phraseEntries.forEach(({ phrase, idx: phraseIdx, exitAlpha, exitProgress = 0 }) => {
    const ov = phrase.independent && phrase.styleOverride ? phrase.styleOverride : null;
    const lineTypo = ov ? { ...globalTypo, ...ov } : globalTypo;
    const lineAnimType = ov?.entranceType || slideSpec.animation?.entranceType || "blur-rise";
    const lineAnimUnit = ov?.unit || slideSpec.animation?.unit || "word";
    const lineEasing = ov?.easing || slideSpec.animation?.easing || "snappy-pop";
    const lineEffects = ov?.effects ? { ...effects, ...ov.effects } : effects;
    // Per-line position offset ALWAYS applies (even when style is linked/Gabung)
    const lineOffsetX = Number(phrase.offsetX ?? phrase.styleOverride?.offsetX ?? 0);
    const lineOffsetY = Number(phrase.offsetY ?? phrase.styleOverride?.offsetY ?? 0);

    const lineMap = new Map();
    (phrase.words || []).forEach((w) => {
      const lIdx = w.lineIndex ?? 0;
      if (!lineMap.has(lIdx)) lineMap.set(lIdx, []);
      lineMap.get(lIdx).push(w);
    });
    const sortedKeys = [...lineMap.keys()].sort((a, b) => a - b);
    sortedKeys.forEach((k) => {
      visualLines.push({
        phraseIdx,
        words: lineMap.get(k),
        exitAlpha,
        exitProgress,
        phraseStart: phrase.startTime ?? 0,
        phraseDuration: phrase.duration ?? 1.2,
        lineTypo,
        lineAnimType,
        lineAnimUnit,
        lineEasing,
        lineEffects,
        lineOffsetX,
        lineOffsetY
      });
    });
  });

  if (visualLines.length === 0) return;

  const safeMaxWidth =
    width * (layoutMode === "editorial-left" || layoutMode === "vertical-list" ? 0.72 : 0.84);

  const lineLayouts = visualLines.map((lineObj, lineIdx) => {
    const typo = lineObj.lineTypo;
    const baseFontSize = Number(typo.fontSize || 96) * scaleGlobal;
    const heroScale = Number(typo.heroScale || 1.45);
    const lineHeightRatio = Number(typo.lineHeight || 1.12);
    const trackingBase = (Number(typo.letterSpacing || 2) + Number(idle.trackingDelta || 0)) * scaleGlobal;

    const hasHero = lineObj.words.some((w) => w.isHero);
    const allHero = lineObj.words.every((w) => w.isHero);

    let lineFontMult = 1;
    if (layoutMode === "centered-hero" && allHero && visualLines.length > 1) {
      lineFontMult = heroScale * 0.92;
    } else if (layoutMode === "anchor-swap" && lineIdx > 0) {
      lineFontMult = heroScale;
    }

    const measuredWords = lineObj.words.map((w) => {
      const displayText = typo.uppercase ? w.text.toUpperCase() : w.text;
      const isHero = Boolean(w.isHero);
      let wSize = baseFontSize * lineFontMult * Number(w.scaleOverride || 1);
      if (isHero && !allHero && layoutMode !== "stacked-poster") {
        wSize *= Math.min(1.45, Math.max(1.05, heroScale * 0.85));
      }
      const weight = isHero ? typo.heroFontWeight || 900 : typo.fontWeight || 600;
      const family =
        isHero && typo.italicHero && typo.secondaryFontFamily
          ? typo.secondaryFontFamily
          : layoutMode === "anchor-swap" && lineIdx > 0 && typo.secondaryFontFamily
          ? typo.secondaryFontFamily
          : typo.fontFamily || "Montserrat";
      const italic = Boolean(isHero && typo.italicHero);
      const font = buildCanvasFont(weight, wSize, family, italic);
      ctx.font = font;
      const lineScaleX = Number(typo.scaleX || 1);
      const wWidth = measureTrackedText(ctx, displayText, trackingBase) * lineScaleX;
      return {
        word: w,
        displayText,
        isHero,
        fontSize: wSize,
        weight,
        family,
        italic,
        font,
        width: wWidth
      };
    });

    const lineScaleX = Number(typo.scaleX || 1);
    const spaceWidth = Math.max(baseFontSize * 0.44, Math.max(0, trackingBase) * 1.8) * lineScaleX;
    let totalLineWidth =
      measuredWords.reduce((sum, mw) => sum + mw.width, 0) +
      Math.max(0, measuredWords.length - 1) * spaceWidth;

    let fitScale = 1;
    if (layoutMode === "stacked-poster" && totalLineWidth > 0) {
      const targetPosterW = width * 0.64;
      fitScale = Math.min(1.55, Math.max(0.55, targetPosterW / totalLineWidth));
    } else if (totalLineWidth > safeMaxWidth && totalLineWidth > 0) {
      fitScale = safeMaxWidth / totalLineWidth;
    }

    const maxWordSize = Math.max(...measuredWords.map((mw) => mw.fontSize)) * fitScale;
    const lineHeightPx = maxWordSize * lineHeightRatio * Number(typo.scaleY || 1);

    return {
      ...lineObj,
      lineIdx,
      hasHero,
      measuredWords,
      spaceWidth: spaceWidth * fitScale,
      totalLineWidth: totalLineWidth * fitScale,
      fitScale,
      maxWordSize,
      lineHeightPx,
      trackingBase
    };
  });

  const totalBlockHeight = lineLayouts.reduce((sum, l) => sum + l.lineHeightPx, 0);
  const groupExitProgress = phraseEntries[0]?.exitProgress || 0;
  const exitDriftY = -28 * evalEasing(groupExitProgress, "smooth-cinema") * scaleGlobal;
  const exitScale = 1 - 0.04 * evalEasing(groupExitProgress, "smooth-cinema");

  ctx.save();
  const centerX = width / 2 + Number(transform.offsetX || 0) * scaleGlobal + idle.dx * scaleGlobal;
  const centerY =
    height / 2 + Number(transform.offsetY || 0) * scaleGlobal + idle.dy * scaleGlobal + exitDriftY;
  ctx.translate(centerX, centerY);
  ctx.rotate(((Number(transform.rotation || 0) + idle.rotDeg) * Math.PI) / 180);
  ctx.scale(idle.scale * exitScale, idle.scale * exitScale);

  // Volumetric Light Rays (CC Light Rays behind text)
  const lightRaysAmt = Number(effects.lightRays || 0);
  if (lightRaysAmt > 0.05) {
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    const rayAngleShift = Math.sin(timeSec * 0.7) * 0.18;
    const rayCount = 12;
    const maxLen = width * 0.48;
    for (let r = 0; r < rayCount; r++) {
      const ang = (r / rayCount) * Math.PI * 2 + rayAngleShift;
      const spread = 0.09 + (r % 3) * 0.03;
      const grad = ctx.createRadialGradient(0, 0, 12, 0, 0, maxLen);
      grad.addColorStop(0, `rgba(255, 250, 235, ${(0.24 * lightRaysAmt).toFixed(3)})`);
      grad.addColorStop(1, "rgba(255, 250, 235, 0)");
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, maxLen, ang - spread, ang + spread);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  const isPushUpMode = slideSpec.phraseMode === "push-up";
  const isSequentialMode = slideSpec.phraseMode === "sequential";
  const pushDurSec = Math.max(
    0.4,
    Math.min(1.6, Number(slideSpec.animation?.linePushDurationSec || 0.85))
  );
  const PUSH_UP_CURVE = [0.35, 0, 0.18, 1];
  const linePushShiftY = new Array(lineLayouts.length).fill(0);

  if (isPushUpMode && lineLayouts.length > 1) {
    // Group adjacent lines when the following line sets pushJoinPrev === true
    const pushGroups = [];
    const lineToGroup = new Array(lineLayouts.length).fill(0);
    lineLayouts.forEach((line, lIdx) => {
      const phrase = slideSpec.phrases?.[line.phraseIdx] || phraseEntries[line.phraseIdx]?.phrase || null;
      const prevLine = lIdx > 0 ? lineLayouts[lIdx - 1] : null;
      const samePhrase = prevLine && prevLine.phraseIdx === line.phraseIdx;
      const joinPrev = lIdx > 0 && (samePhrase || Boolean(phrase?.pushJoinPrev));
      if (lIdx === 0 || !joinPrev) {
        pushGroups.push({
          lines: [lIdx],
          height: line.lineHeightPx,
          lastPhraseIdx: line.phraseIdx
        });
      } else {
        const g = pushGroups[pushGroups.length - 1];
        g.lines.push(lIdx);
        g.height += line.lineHeightPx;
        g.lastPhraseIdx = line.phraseIdx;
      }
      lineToGroup[lIdx] = pushGroups.length - 1;
    });

    const groupProgress = pushGroups.map((g, gIdx) => {
      if (gIdx === pushGroups.length - 1) return 1;
      const phrase = slideSpec.phrases?.[g.lastPhraseIdx] || phraseEntries[g.lastPhraseIdx]?.phrase || null;
      const fallbackTrigger =
        Number(phrase?.startTime ?? 0) +
        Math.max(0.2, Number(phrase?.duration ?? 1.2)) * 0.75;
      const triggerSec = Number.isFinite(Number(phrase?.pushUpAtSec))
        ? Number(phrase.pushUpAtSec)
        : fallbackTrigger;
      const rawP = clamp01((timeSec - triggerSec) / pushDurSec);
      return evalEasing(rawP, "smooth-cinema", PUSH_UP_CURVE);
    });

    // Only preceding groups shift upward; newly entering groups spawn directly at their final settled Y
    const groupShiftDown = new Array(pushGroups.length).fill(0);
    for (let g = 0; g < pushGroups.length; g++) {
      let shift = 0;
      for (let k = g + 1; k < pushGroups.length; k++) {
        shift += (1 - groupProgress[k - 1]) * (pushGroups[k].height / 2);
      }
      groupShiftDown[g] = shift;
    }

    for (let lIdx = 0; lIdx < lineLayouts.length; lIdx++) {
      linePushShiftY[lIdx] = groupShiftDown[lineToGroup[lIdx]];
    }
  }

  let cursorY = -totalBlockHeight / 2;
  let globalWordIdx = 0;

  // Compute when ALL lines in the slide (or active sequential phrase) have finished entering,
  // so Echo Outline Stack waits until all lines are in before expanding outward.
  const echoTimingPhrases = isSequentialMode
    ? phraseEntries.map((e) => e.phrase)
    : Array.isArray(slideSpec.phrases) && slideSpec.phrases.length > 0
      ? slideSpec.phrases
      : phraseEntries.map((e) => e.phrase);
  let allLinesEnteredAt = 0;
  for (const ph of echoTimingPhrases) {
    const phStart = Number(ph?.startTime || 0);
    const phDur = Math.max(0.2, Number(ph?.duration || 1.2));
    let phEnd = phStart + phDur;
    if (Array.isArray(ph?.words) && ph.words.length > 0) {
      let maxWordEnd = 0;
      for (const w of ph.words) {
        const we = Number(w?.endTime || 0);
        if (we > maxWordEnd) maxWordEnd = we;
      }
      if (maxWordEnd > 0) phEnd = Math.max(phEnd, maxWordEnd);
    }
    if (phEnd > allLinesEnteredAt) allLinesEnteredAt = phEnd;
  }
  const echoRawT = clamp01((timeSec - allLinesEnteredAt) / 0.55);
  const echoReveal = 1 - Math.pow(1 - echoRawT, 3);

  lineLayouts.forEach((line, lIdx) => {
    const typo = line.lineTypo;
    const lineY =
      cursorY + line.lineHeightPx / 2 + linePushShiftY[lIdx] + line.lineOffsetY * scaleGlobal;
    cursorY += line.lineHeightPx;

    let lineStartX = -line.totalLineWidth / 2 + line.lineOffsetX * scaleGlobal;
    if (layoutMode === "editorial-left" || layoutMode === "vertical-list") {
      lineStartX = -width * 0.34 + line.lineOffsetX * scaleGlobal;
    } else if (layoutMode === "editorial-right") {
      lineStartX = width * 0.34 - line.totalLineWidth + line.lineOffsetX * scaleGlobal;
    } else if (layoutMode === "stepped-serif") {
      const stepOffset = (lIdx - (lineLayouts.length - 1) / 2) * (width * 0.09);
      lineStartX = -line.totalLineWidth / 2 + stepOffset + line.lineOffsetX * scaleGlobal;
    }

    // Record tight hit-box in normalized 1920x1080 space for direct per-line canvas dragging & transform handles
    if (Array.isArray(options.hitBoxes) || options.boundsOut) {
      const boxCenterX1920 = (centerX + lineStartX + line.totalLineWidth / 2) / scaleGlobal;
      const boxCenterY1920 = (centerY + lineY) / scaleGlobal;
      const visualLineH = ((line.maxWordSize || line.lineHeightPx) * Number(typo.scaleY || 1)) / scaleGlobal;
      const boxW1920 = Math.max(48, line.totalLineWidth / scaleGlobal + 22);
      const boxH1920 = Math.max(32, visualLineH + 14);
      const bx = boxCenterX1920 - boxW1920 / 2;
      const by = boxCenterY1920 - boxH1920 / 2;
      const visibleAtTime = timeSec >= Number(line.phraseStart || 0) - 0.001;
      if (Array.isArray(options.hitBoxes)) {
        options.hitBoxes.push({
          phraseIdx: line.phraseIdx,
          x: bx,
          y: by,
          width: boxW1920,
          height: boxH1920,
          centerX: boxCenterX1920,
          centerY: boxCenterY1920,
          visibleAtTime
        });
      }
      if (options.boundsOut) {
        if (!options.boundsOut.phrases) options.boundsOut.phrases = {};
        const prev = options.boundsOut.phrases[line.phraseIdx];
        const minX = prev ? Math.min(prev.x1920, bx) : bx;
        const minY = prev ? Math.min(prev.y1920, by) : by;
        const maxX = prev ? Math.max(prev.x1920 + prev.w1920, bx + boxW1920) : bx + boxW1920;
        const maxY = prev ? Math.max(prev.y1920 + prev.h1920, by + boxH1920) : by + boxH1920;
        const w1920 = maxX - minX;
        const h1920 = maxY - minY;
        options.boundsOut.phrases[line.phraseIdx] = {
          phraseIdx: line.phraseIdx,
          visibleAtTime: prev ? prev.visibleAtTime || visibleAtTime : visibleAtTime,
          x1920: minX,
          y1920: minY,
          w1920,
          h1920,
          x: minX / 1920,
          y: minY / 1080,
          width: w1920 / 1920,
          height: h1920 / 1080
        };

        if (visibleAtTime) {
          const u = options.boundsOut.union;
          const uMinX = u ? Math.min(u.x1920, minX) : minX;
          const uMinY = u ? Math.min(u.y1920, minY) : minY;
          const uMaxX = u ? Math.max(u.x1920 + u.w1920, maxX) : maxX;
          const uMaxY = u ? Math.max(u.y1920 + u.h1920, maxY) : maxY;
          const uw = uMaxX - uMinX;
          const uh = uMaxY - uMinY;
          options.boundsOut.union = {
            x1920: uMinX,
            y1920: uMinY,
            w1920: uw,
            h1920: uh,
            x: uMinX / 1920,
            y: uMinY / 1080,
            width: uw / 1920,
            height: uh / 1080
          };
        }
      }
    }

    let wordCursorX = lineStartX;
    const animUnit = line.lineAnimUnit || slideSpec.animation?.unit || "word";
    const lineEff = line.lineEffects || effects;
    const lineAnimSpec = {
      ...slideSpec,
      animation: {
        ...slideSpec.animation,
        entranceType: line.lineAnimType,
        easing: line.lineEasing || slideSpec.animation?.easing,
        unit: animUnit
      }
    };
    const legacyPreset = getLegacyPresetByEntranceId(line.lineAnimType);
    const staggerOrder = slideSpec.animation?.staggerOrder || legacyPreset?.enter?.order || "forward";
    const isPreview = Boolean(options.isPreview);

    // Optional Full-Screen Repeat Wall (opt-in via effects.repeatWallRows for V2 Grunge Chorus pack)
    const wallRows = Number(lineEff.repeatWallRows || 0);
    if (wallRows >= 3 && timeSec >= Number(line.phraseStart || 0) + 0.35) {
      const wallT = clamp01((timeSec - (Number(line.phraseStart || 0) + 0.35)) / 0.45);
      const wallEase = 1 - Math.pow(1 - wallT, 3);
      const wallText = line.measuredWords.map((mw) => mw.displayText).join(" ");
      const wallColor = lineEff.repeatWallColor || "#f80878";
      const wallFont = buildCanvasFont(typo.heroFontWeight || 900, line.maxWordSize * 0.92, typo.fontFamily, false);
      const half = Math.floor(wallRows / 2);
      ctx.save();
      ctx.font = wallFont;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = wallColor;
      for (let wr = -half; wr <= half; wr++) {
        if (wr === 0) continue;
        ctx.globalAlpha = clamp01(wallEase * (0.92 - Math.abs(wr) * 0.14) * line.exitAlpha);
        const wy = lineY + wr * line.lineHeightPx * 0.95 * wallEase;
        drawTrackedText(ctx, wallText, 0, wy, line.trackingBase * line.fitScale, "fill");
      }
      ctx.restore();
    }

    // ── UNIFIED PER-LINE RENDERING PATH (whole line transforms together as ONE unit) ──
    if (animUnit === "line") {
      const effectiveAnimDur = Math.max(0.2, line.phraseDuration || 1.0);
      const ent = computeEntranceState(
        lineAnimSpec,
        line.phraseStart,
        timeSec,
        lIdx,
        effectiveAnimDur
      );
      if (!ent.visible || ent.alpha * line.exitAlpha <= 0.01) return;

      const lineCenterX = lineStartX + line.totalLineWidth / 2;
      const lineScaleX = Number(typo.scaleX || 1);
      const lineScaleY = Number(typo.scaleY || 1);
      const finalAlpha = clamp01(ent.alpha * line.exitAlpha);

      ctx.save();
      ctx.globalAlpha = finalAlpha;

      if (
        line.lineAnimType === "track-matte-up" ||
        line.lineAnimType === "track-matte-split" ||
        ent.useClipMask
      ) {
        ctx.beginPath();
        ctx.rect(
          lineStartX - 80,
          lineY - line.lineHeightPx * 0.65,
          line.totalLineWidth + 160,
          line.lineHeightPx * 1.3
        );
        ctx.clip();
      }

      const drawLineX = lineCenterX + ent.dx * scaleGlobal;
      const drawLineY = lineY + ent.dy * scaleGlobal;
      ctx.translate(drawLineX, drawLineY);
      if (ent.rotDeg) ctx.rotate((ent.rotDeg * Math.PI) / 180);
      if (ent.scaleX !== 1 || ent.scaleY !== 1 || lineScaleX !== 1 || lineScaleY !== 1) {
        ctx.scale(lineScaleX * ent.scaleX, lineScaleY * ent.scaleY);
      }

      const effectiveBlur = ent.blurPx * scaleGlobal;
      if (effectiveBlur > 0.6 && typeof ctx.filter !== "undefined") {
        ctx.filter = `blur(${effectiveBlur.toFixed(1)}px)`;
      }

      // Re-measure entire line dynamically at current frame's tracking so letters + spaces expand/contract as ONE unified line from its true center
      const curTracking = line.trackingBase * line.fitScale + ent.trackingDelta * scaleGlobal;
      const safeScaleX = Math.max(0.1, lineScaleX);
      const dynWordEntries = line.measuredWords.map((mw) => {
        const finalFontSize = mw.fontSize * line.fitScale;
        const finalFont = buildCanvasFont(mw.weight, finalFontSize, mw.family, mw.italic);
        ctx.font = finalFont;
        const dynWidthUnscaled = measureTrackedText(ctx, mw.displayText, curTracking);
        return { mw, finalFont, dynWidthUnscaled };
      });

      const baseSpaceUnscaled = line.spaceWidth / safeScaleX;
      const dynSpaceUnscaled = Math.max(
        baseSpaceUnscaled * 0.5,
        baseSpaceUnscaled + ent.trackingDelta * scaleGlobal * 1.4
      );
      const dynTotalLineWUnscaled =
        dynWordEntries.reduce((sum, item) => sum + item.dynWidthUnscaled, 0) +
        Math.max(0, dynWordEntries.length - 1) * dynSpaceUnscaled;

      // Center the entire dynamic line at local X = 0 (or anchor left for left-aligned editorial layouts)
      const isLeftAligned = layoutMode === "editorial-left" || layoutMode === "vertical-list";
      let localCursorX = isLeftAligned
        ? -(line.totalLineWidth / safeScaleX) / 2
        : -dynTotalLineWUnscaled / 2;

      dynWordEntries.forEach(({ mw, finalFont, dynWidthUnscaled }) => {
        const wordLocalCenterX = localCursorX + dynWidthUnscaled / 2;
        localCursorX += dynWidthUnscaled + dynSpaceUnscaled;

        const wordColor =
          mw.word.colorOverride ||
          (mw.isHero ? typo.accentColor || typo.color || "#ffffff" : typo.color || "#ffffff");

        const useEcho =
          (layoutMode === "echo-stack" || (lineEff.echoCount || 0) > 0) &&
          echoReveal > 0.01;
        const echoDirection =
          lineLayouts.length <= 1
            ? "both"
            : lIdx === 0
              ? "up"
              : lIdx === lineLayouts.length - 1
                ? "down"
                : "none";
        const turbulencePx =
          Number(lineEff.turbulenceAmount || 0) * (ent.turbulenceProgress ?? ent.velocity * 0.7) * scaleGlobal;
        const rawGlow = Number(lineEff.glowIntensity || 0) * scaleGlobal * (mw.isHero ? 1.25 : 0.85);

        drawStyledWord(ctx, mw.displayText, wordLocalCenterX, 0, {
          font: finalFont,
          color: wordColor,
          tracking: curTracking,
          strokeWidth: Number(typo.strokeWidth || 0) * scaleGlobal,
          strokeColor: typo.strokeColor || "#6b21a8",
          glowIntensity: rawGlow,
          glowColor: mw.isHero && typo.accentColor ? typo.accentColor : lineEff.glowColor || wordColor,
          rgbSplit: Number(lineEff.rgbSplit || 0) * scaleGlobal,
          rgbSplitY: Number(lineEff.rgbSplitY || 0) * scaleGlobal,
          rgbSplitBurstOnly: Boolean(lineEff.rgbSplitBurstOnly),
          shadowBlur: Number(lineEff.shadowBlur || 0) * scaleGlobal,
          shadowOpacity: Number(lineEff.shadowOpacity || 0),
          echoCount: useEcho ? Number(lineEff.echoCount || 3) : 0,
          echoSpread: echoReveal,
          echoAlpha: echoReveal,
          echoDirection,
          echoMode: lineEff.echoMode || "vertical",
          echoTwinkle: Number(lineEff.echoTwinkle || 0),
          lineHeightPx: line.lineHeightPx,
          motionBlur: Number(lineEff.motionBlur || 0),
          velocity: ent.velocity,
          sheenIntensity: Number(lineEff.sheenIntensity || 0),
          timeSec,
          turbulencePx,
          outlineOnlyPhase: ent.outlineOnlyPhase || 0,
          glitchPhase: ent.glitchPhase || 0,
          gradientSweep: Number(lineEff.gradientSweep || 0),
          secondaryColor: typo.secondaryColor || "",
          hollowOutline: Boolean(lineEff.hollowOutline || (lineEff.mixedOutline && lIdx % 2 === 1)),
          doubleOutline: Boolean(lineEff.doubleOutline),
          grungeBoil: Number(lineEff.grungeBoil || 0),
          colorBreath: Boolean(lineEff.colorBreath),
          accentSweepColor: lineEff.accentSweepColor || "",
          slitScanPhase: ent.slitScanPhase || 0,
          scanlineStretchPhase: ent.scanlineStretchPhase || 0,
          wireframeSlitPhase: ent.wireframeSlitPhase || 0,
          brushSweepPhase: ent.brushSweepPhase || 0,
          shatterPhase: ent.shatterPhase || 0,
          diamondRingPhase: ent.diamondRingPhase || 0,
          strobePhase: ent.strobePhase || 0,
          saberBeamPhase: ent.saberBeamPhase || 0
        });
      });

      ctx.restore();
      return;
    }

    const totalLineChars =
      animUnit === "char"
        ? line.measuredWords.reduce((sum, w) => sum + w.displayText.length, 0)
        : 0;
    let lineCharCursor = 0;

    line.measuredWords.forEach((mw) => {
      const scaledWordW = mw.width * line.fitScale;
      const wordCenterX = wordCursorX + scaledWordW / 2;
      const wordLeftX = wordCursorX;
      wordCursorX += scaledWordW + line.spaceWidth;

      const finalFontSize = mw.fontSize * line.fitScale;
      const finalFont = buildCanvasFont(mw.weight, finalFontSize, mw.family, mw.italic);
      const wordColor =
        mw.word.colorOverride ||
        (mw.isHero ? typo.accentColor || typo.color || "#ffffff" : typo.color || "#ffffff");
      const isPreview = Boolean(options.isPreview);

      // ── PER-CHARACTER RENDERING PATH ──
      if (animUnit === "char" && mw.displayText.length > 0) {
        const chars = Array.from(mw.displayText);
        const lineScaleX = Number(typo.scaleX || 1);
        const lineScaleY = Number(typo.scaleY || 1);
        const scaledTracking = line.trackingBase * line.fitScale;
        ctx.font = finalFont;

        // Measure each glyph width in scaled space so word width matches exactly
        const charWidths = chars.map((ch) => ctx.measureText(ch).width * lineScaleX);
        const rawTotal =
          charWidths.reduce((a, b) => a + b, 0) +
          Math.max(0, chars.length - 1) * scaledTracking * lineScaleX;
        const normFactor = rawTotal > 0 ? scaledWordW / rawTotal : 1;

        let charCursorX = wordLeftX;
        const phraseDur = Math.max(0.25, line.phraseDuration || 1.2);
        const charAnimDur = Math.max(0.18, Math.min(1.1, phraseDur * 0.45));
        const staggerSpan = Math.max(0.05, phraseDur - charAnimDur);

        chars.forEach((ch, cIdx) => {
          const cw = charWidths[cIdx] * normFactor;
          const charCenterX = charCursorX + cw / 2;
          charCursorX += cw + scaledTracking * lineScaleX * normFactor;

          const charGlobalIdx = lineCharCursor++;
          const weight = computeStaggerWeight(charGlobalIdx, totalLineChars, staggerOrder);
          const charStart = line.phraseStart + weight * staggerSpan;

          const ent = computeEntranceState(
            lineAnimSpec,
            charStart,
            timeSec,
            charGlobalIdx,
            charAnimDur
          );
          if (!ent.visible || ent.alpha * line.exitAlpha <= 0.01) return;

          ctx.save();
          ctx.globalAlpha = clamp01(ent.alpha * line.exitAlpha);

          if (
            line.lineAnimType === "track-matte-up" ||
            line.lineAnimType === "track-matte-split" ||
            ent.useClipMask
          ) {
            ctx.beginPath();
            ctx.rect(
              charCenterX - cw * 1.6 - 30,
              lineY - line.lineHeightPx * 0.62,
              cw * 3.2 + 60,
              line.lineHeightPx * 1.24
            );
            ctx.clip();
          }

          const drawX = charCenterX + ent.dx * scaleGlobal;
          const drawY = lineY + ent.dy * scaleGlobal;
          ctx.translate(drawX, drawY);
          if (ent.rotDeg) ctx.rotate((ent.rotDeg * Math.PI) / 180);

          const sx = lineScaleX * ent.scaleX;
          const sy = lineScaleY * ent.scaleY;
          if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);

          const effectiveBlur = ent.blurPx * scaleGlobal;
          if (effectiveBlur > (isPreview ? 2.4 : 0.6) && typeof ctx.filter !== "undefined") {
            const cappedBlur = isPreview ? Math.min(8, effectiveBlur) : effectiveBlur;
            ctx.filter = `blur(${cappedBlur.toFixed(1)}px)`;
          }

          const rawGlow = Number(lineEff.glowIntensity || 0) * scaleGlobal * (mw.isHero ? 1.25 : 0.85);
          drawStyledWord(ctx, ch, 0, 0, {
            font: finalFont,
            color: wordColor,
            tracking: 0,
            strokeWidth: Number(typo.strokeWidth || 0) * scaleGlobal,
            strokeColor: typo.strokeColor || "#6b21a8",
            glowIntensity: rawGlow,
            glowColor: mw.isHero && typo.accentColor ? typo.accentColor : lineEff.glowColor || wordColor,
            rgbSplit: Number(lineEff.rgbSplit || 0) * scaleGlobal,
            rgbSplitY: Number(lineEff.rgbSplitY || 0) * scaleGlobal,
            rgbSplitBurstOnly: Boolean(lineEff.rgbSplitBurstOnly),
            shadowBlur: Number(lineEff.shadowBlur || 0) * scaleGlobal,
            shadowOpacity: Number(lineEff.shadowOpacity || 0),
            echoCount:
              (layoutMode === "echo-stack" || (lineEff.echoCount || 0) > 0) && echoReveal > 0.01
                ? Number(lineEff.echoCount || 3)
                : 0,
            echoSpread: echoReveal,
            echoAlpha: echoReveal,
            echoDirection:
              lineLayouts.length <= 1
                ? "both"
                : lIdx === 0
                  ? "up"
                  : lIdx === lineLayouts.length - 1
                    ? "down"
                    : "none",
            echoMode: lineEff.echoMode || "vertical",
            echoTwinkle: Number(lineEff.echoTwinkle || 0),
            lineHeightPx: line.lineHeightPx,
            motionBlur: Number(lineEff.motionBlur || 0),
            velocity: ent.velocity,
            sheenIntensity: 0,
            timeSec,
            turbulencePx: 0,
            outlineOnlyPhase: ent.outlineOnlyPhase || 0,
            glitchPhase: ent.glitchPhase || 0,
            gradientSweep: Number(lineEff.gradientSweep || 0),
            secondaryColor: typo.secondaryColor || "",
            hollowOutline: Boolean(lineEff.hollowOutline || (lineEff.mixedOutline && lIdx % 2 === 1)),
            doubleOutline: Boolean(lineEff.doubleOutline),
            grungeBoil: Number(lineEff.grungeBoil || 0),
            colorBreath: Boolean(lineEff.colorBreath),
            accentSweepColor: lineEff.accentSweepColor || "",
            slitScanPhase: ent.slitScanPhase || 0,
            scanlineStretchPhase: ent.scanlineStretchPhase || 0,
            wireframeSlitPhase: ent.wireframeSlitPhase || 0,
            brushSweepPhase: ent.brushSweepPhase || 0,
            shatterPhase: ent.shatterPhase || 0,
            diamondRingPhase: ent.diamondRingPhase || 0,
            strobePhase: ent.strobePhase || 0,
            saberBeamPhase: ent.saberBeamPhase || 0
          });

          ctx.restore();
        });
        return;
      }

      // ── PER-WORD / PER-LINE RENDERING PATH ──
      const isLineUnit = animUnit === "line";
      const unitStart = isLineUnit ? line.phraseStart : mw.word.startTime ?? line.phraseStart;
      // Tie entrance animation duration directly to the track bar length (or word duration inside bar)
      const effectiveAnimDur = isLineUnit
        ? Math.max(0.2, line.phraseDuration || 1.0)
        : Math.max(0.18, mw.word.duration || Math.min(1.2, (line.phraseDuration || 1.0) * 0.65));

      const ent = computeEntranceState(
        lineAnimSpec,
        unitStart,
        timeSec,
        globalWordIdx,
        effectiveAnimDur
      );
      globalWordIdx++;

      if (!ent.visible || ent.alpha * line.exitAlpha <= 0.01) return;

      const finalAlpha = clamp01(ent.alpha * line.exitAlpha);

      ctx.save();
      ctx.globalAlpha = finalAlpha;

      if (
        line.lineAnimType === "track-matte-up" ||
        line.lineAnimType === "track-matte-split" ||
        ent.useClipMask
      ) {
        ctx.beginPath();
        ctx.rect(
          wordCenterX - scaledWordW * 0.85 - 60,
          lineY - line.lineHeightPx * 0.62,
          scaledWordW * 1.7 + 120,
          line.lineHeightPx * 1.24
        );
        ctx.clip();
      }

      const drawX = wordCenterX + ent.dx * scaleGlobal;
      const drawY = lineY + ent.dy * scaleGlobal;
      ctx.translate(drawX, drawY);
      if (ent.rotDeg) ctx.rotate((ent.rotDeg * Math.PI) / 180);

      const sx = Number(typo.scaleX || 1) * ent.scaleX;
      const sy = Number(typo.scaleY || 1) * ent.scaleY;
      if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);

      const effectiveBlur = ent.blurPx * scaleGlobal;
      if (effectiveBlur > 0.6 && typeof ctx.filter !== "undefined") {
        ctx.filter = `blur(${effectiveBlur.toFixed(1)}px)`;
      }

      const useEcho =
        (layoutMode === "echo-stack" || (lineEff.echoCount || 0) > 0) &&
        echoReveal > 0.01;
      const echoDirection =
        lineLayouts.length <= 1
          ? "both"
          : lIdx === 0
            ? "up"
            : lIdx === lineLayouts.length - 1
              ? "down"
              : "none";

      const turbulencePx =
        Number(lineEff.turbulenceAmount || 0) * (ent.turbulenceProgress ?? ent.velocity * 0.7) * scaleGlobal;

      const rawGlow = Number(lineEff.glowIntensity || 0) * scaleGlobal * (mw.isHero ? 1.25 : 0.85);

      drawStyledWord(ctx, mw.displayText, 0, 0, {
        font: finalFont,
        color: wordColor,
        tracking: line.trackingBase * line.fitScale + ent.trackingDelta * scaleGlobal,
        strokeWidth: Number(typo.strokeWidth || 0) * scaleGlobal,
        strokeColor: typo.strokeColor || "#6b21a8",
        glowIntensity: isPreview ? Math.min(20, rawGlow) : rawGlow,
        glowColor: mw.isHero && typo.accentColor ? typo.accentColor : lineEff.glowColor || wordColor,
        rgbSplit: Number(lineEff.rgbSplit || 0) * scaleGlobal,
        rgbSplitY: Number(lineEff.rgbSplitY || 0) * scaleGlobal,
        rgbSplitBurstOnly: Boolean(lineEff.rgbSplitBurstOnly),
        shadowBlur: isPreview
          ? Math.min(14, Number(lineEff.shadowBlur || 0) * scaleGlobal)
          : Number(lineEff.shadowBlur || 0) * scaleGlobal,
        shadowOpacity: Number(lineEff.shadowOpacity || 0),
        echoCount: useEcho ? Number(lineEff.echoCount || 3) : 0,
        echoSpread: echoReveal,
        echoAlpha: echoReveal,
        echoDirection,
        echoMode: lineEff.echoMode || "vertical",
        echoTwinkle: Number(lineEff.echoTwinkle || 0),
        lineHeightPx: line.lineHeightPx,
        motionBlur: Number(lineEff.motionBlur || 0),
        velocity: ent.velocity,
        sheenIntensity: Number(lineEff.sheenIntensity || 0),
        timeSec,
        turbulencePx,
        outlineOnlyPhase: ent.outlineOnlyPhase || 0,
        glitchPhase: ent.glitchPhase || 0,
        gradientSweep: Number(lineEff.gradientSweep || 0),
        secondaryColor: typo.secondaryColor || "",
        hollowOutline: Boolean(lineEff.hollowOutline || (lineEff.mixedOutline && lIdx % 2 === 1)),
        doubleOutline: Boolean(lineEff.doubleOutline),
        grungeBoil: Number(lineEff.grungeBoil || 0),
        colorBreath: Boolean(lineEff.colorBreath),
        accentSweepColor: lineEff.accentSweepColor || "",
        slitScanPhase: ent.slitScanPhase || 0,
        scanlineStretchPhase: ent.scanlineStretchPhase || 0,
        wireframeSlitPhase: ent.wireframeSlitPhase || 0,
        brushSweepPhase: ent.brushSweepPhase || 0,
        shatterPhase: ent.shatterPhase || 0,
        diamondRingPhase: ent.diamondRingPhase || 0,
        strobePhase: ent.strobePhase || 0,
        saberBeamPhase: ent.saberBeamPhase || 0
      });

      ctx.restore();
    });
  });

  // Animated Kinetic Energy Accent Sparks swooshing around the text
  const sparksAmt = Number(effects.accentSparks || 0);
  if (sparksAmt > 0.05) {
    ctx.save();
    ctx.lineCap = "round";
    const sparkColor = globalTypo.accentColor || "#facc15";
    for (let s = 0; s < 4; s++) {
      const phase = (timeSec * 0.9 + s * 0.43) % 1.4;
      if (phase > 0.85) continue;
      const alpha = Math.sin((phase / 0.85) * Math.PI) * sparksAmt * 0.85;
      const side = s % 2 === 0 ? 1 : -1;
      const sx = side * (width * (0.18 + (s % 3) * 0.07)) + Math.cos(phase * 3 + s) * 35 * scaleGlobal;
      const sy = (s < 2 ? -1 : 1) * (totalBlockHeight * 0.55 + 24 * scaleGlobal);
      ctx.globalAlpha = clamp01(alpha);
      ctx.strokeStyle = s % 2 === 0 ? "#ffffff" : sparkColor;
      ctx.lineWidth = (4 + (s % 2) * 3) * scaleGlobal;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(
        sx + side * 48 * scaleGlobal,
        sy - 28 * scaleGlobal,
        sx + side * 84 * scaleGlobal * phase,
        sy + 14 * scaleGlobal
      );
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Main deterministic frame renderer.
 * Always leaves background transparent (alpha=0) unless `previewBackground` is passed.
 */
export function renderMotionFrame(ctx, slideSpec, timeSec, width = 1920, height = 1080, options = {}) {
  ctx.clearRect(0, 0, width, height);

  if (options.previewBackground) {
    ctx.fillStyle = options.previewBackground;
    ctx.fillRect(0, 0, width, height);
  }

  if (!slideSpec || !slideSpec.text) return;

  // Optional posterizeTime cadence (e.g., 15fps "on twos" cel animation)
  const pFps = Number(slideSpec.animation?.posterizeFps || 0);
  const effTimeSec = pFps > 0 ? Math.floor(Math.max(0, timeSec) * pFps) / pFps : timeSec;

  const visiblePhrases = resolveVisiblePhrases(slideSpec, effTimeSec);
  if (visiblePhrases.length === 0) return;

  const idle = computeIdleTransform(slideSpec, effTimeSec);

  if (slideSpec.phraseMode === "sequential") {
    // Render each sequential phrase centered independently so exiting phrases never cause vertical jumps
    visiblePhrases.forEach((entry) => {
      renderPhraseGroup(ctx, slideSpec, [entry], effTimeSec, width, height, options, idle);
    });
  } else {
    renderPhraseGroup(ctx, slideSpec, visiblePhrases, effTimeSec, width, height, options, idle);
  }
}
