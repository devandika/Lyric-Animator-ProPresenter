/**
 * Read-Only Adapter bridging all 68 presets from src/lib/animationPresets.js
 * into Motion Studio's deterministic Canvas 2D engine.
 * Zero edits to animationPresets.js; zero preset duplication.
 */

import { ANIMATION_PRESETS, ANIMATION_CATEGORIES } from "../animationPresets.js";

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

/**
 * Accurate cubic-bezier(x1, y1, x2, y2) solver via Newton-Raphson + bisection fallback.
 */
export function solveCubicBezier(x, x1, y1, x2, y2) {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;

  const sampleX = (t) => ((ax * t + bx) * t + cx) * t;
  const sampleY = (t) => ((ay * t + by) * t + cy) * t;
  const sampleDerivX = (t) => (3 * ax * t + 2 * bx) * t + cx;

  let t = x;
  for (let i = 0; i < 6; i++) {
    const err = sampleX(t) - x;
    if (Math.abs(err) < 1e-5) return sampleY(t);
    const d = sampleDerivX(t);
    if (Math.abs(d) < 1e-6) break;
    t -= err / d;
  }
  let lo = 0;
  let hi = 1;
  t = x;
  for (let i = 0; i < 12; i++) {
    const sx = sampleX(t);
    if (Math.abs(sx - x) < 1e-5) break;
    if (x > sx) lo = t;
    else hi = t;
    t = 0.5 * (lo + hi);
  }
  return sampleY(t);
}

export function isLegacyPresetEntrance(entranceType) {
  return typeof entranceType === "string" && entranceType.startsWith("preset:");
}

export function getLegacyPresetByEntranceId(entranceType) {
  if (!isLegacyPresetEntrance(entranceType)) return null;
  const key = entranceType.slice("preset:".length);
  return ANIMATION_PRESETS[key] || null;
}

export function mapLegacyTargetToUnit(target) {
  if (target === "per-character") return "char";
  if (target === "per-line" || target === "whole") return "line";
  return "word";
}

/**
 * Returns all 68 legacy presets grouped cleanly by ANIMATION_CATEGORIES for UI <optgroup>.
 */
export function getGroupedLegacyEntrances() {
  const groups = [];
  for (const cat of ANIMATION_CATEGORIES) {
    const items = Object.values(ANIMATION_PRESETS)
      .filter((p) => p && p.category === cat.id)
      .map((p) => ({
        id: `preset:${p.id}`,
        presetId: p.id,
        label: p.name,
        defaultUnit: mapLegacyTargetToUnit(p.target)
      }));
    if (items.length > 0) {
      groups.push({
        categoryId: cat.id,
        categoryLabel: cat.label,
        items
      });
    }
  }
  return groups;
}

/**
 * Compute stagger index weight [0..1] for unit `idx` out of `total` based on preset staggerOrder.
 */
export function computeStaggerWeight(idx, total, order = "forward") {
  if (total <= 1) return 0;
  const norm = idx / (total - 1);
  switch (order) {
    case "reverse":
      return 1 - norm;
    case "center": {
      const mid = (total - 1) / 2;
      return Math.abs(idx - mid) / Math.max(1, mid);
    }
    case "edges": {
      const mid = (total - 1) / 2;
      return 1 - Math.abs(idx - mid) / Math.max(1, mid);
    }
    case "random": {
      const hashed = Math.sin((idx + 1) * 12.9898) * 43758.5453;
      return hashed - Math.floor(hashed);
    }
    case "simultaneous":
      return 0;
    case "forward":
    default:
      return norm;
  }
}

/**
 * Deterministic Canvas 2D entrance evaluator for any preset in ANIMATION_PRESETS.
 */
export function evalLegacyPresetEntrance(entranceType, itemStart, timeSec, durSec, easingFn = null) {
  const preset = getLegacyPresetByEntranceId(entranceType);
  if (!preset || !preset.enter) return null;

  const enter = preset.enter;
  const dur = Math.max(0.15, Number(durSec || (enter.durationMs ? enter.durationMs / 1000 : 0.65)));
  const rawT = (timeSec - itemStart) / dur;
  if (rawT <= 0) {
    return {
      visible: false,
      alpha: 0,
      dx: 0,
      dy: 0,
      scaleX: 1,
      scaleY: 1,
      rotDeg: 0,
      trackingDelta: 0,
      blurPx: 0,
      clipRatio: 0,
      velocity: 0
    };
  }

  const clampedT = clamp01(rawT);
  const easingArr = Array.isArray(enter.easing) && enter.easing.length === 4
    ? enter.easing
    : [0.16, 1, 0.3, 1];
  const p =
    typeof easingFn === "function"
      ? easingFn(clampedT)
      : solveCubicBezier(clampedT, easingArr[0], easingArr[1], easingArr[2], easingArr[3]);
  const velocity = clampedT < 1 ? Math.pow(1 - clampedT, 2) : 0;

  const from = enter.from || {};
  const to = enter.to || {};
  const extraKeyframes = Array.isArray(enter.extraKeyframes) && enter.extraKeyframes.length > 0
    ? enter.extraKeyframes
    : null;

  // Resolve active keyframe segment (supports multi-stop extraKeyframes from VanoWorship presets)
  let segFrom = from;
  let segTo = to;
  let segP = p;
  if (extraKeyframes) {
    const stops = [
      { offset: 0, ...from },
      ...extraKeyframes
        .filter((k) => k && typeof k === "object" && Number.isFinite(Number(k.offset)))
        .map((k) => ({ ...k, offset: clamp01(Number(k.offset)) }))
        .sort((a, b) => a.offset - b.offset),
      { offset: 1, ...to }
    ];
    let segIdx = 0;
    for (let i = 0; i < stops.length - 1; i++) {
      if (clampedT >= stops[i].offset && clampedT <= stops[i + 1].offset) {
        segIdx = i;
        break;
      }
    }
    segFrom = stops[segIdx];
    segTo = stops[segIdx + 1];
    const span = Math.max(1e-4, segTo.offset - segFrom.offset);
    const localT = clamp01((clampedT - segFrom.offset) / span);
    segP =
      typeof easingFn === "function"
        ? easingFn(localT)
        : solveCubicBezier(localT, easingArr[0], easingArr[1], easingArr[2], easingArr[3]);
  }

  const pickNum = (obj, fallbackObj, key, defVal) => {
    if (obj && obj[key] !== undefined && Number.isFinite(Number(obj[key]))) return Number(obj[key]);
    if (fallbackObj && fallbackObj[key] !== undefined && Number.isFinite(Number(fallbackObj[key]))) return Number(fallbackObj[key]);
    return defVal;
  };

  // Approximate 3D translateZ depth via scale factor (perspective ~760px)
  const fromZ = pickNum(segFrom, from, "z", 0);
  const toZ = pickNum(segTo, to, "z", 0);
  const curZ = lerp(fromZ, toZ, segP);
  const zScale = Math.max(0.2, Math.min(2.6, 760 / Math.max(160, 760 - curZ)));

  const fromScale = pickNum(segFrom, from, "scale", 1);
  const toScale = pickNum(segTo, to, "scale", 1);
  const baseScale = lerp(fromScale, toScale, segP) * zScale;

  const scaleX = lerp(
    pickNum(segFrom, from, "scaleX", 1),
    pickNum(segTo, to, "scaleX", 1),
    segP
  ) * baseScale;

  const scaleY = lerp(
    pickNum(segFrom, from, "scaleY", 1),
    pickNum(segTo, to, "scaleY", 1),
    segP
  ) * baseScale;

  const fromOpacity = pickNum(segFrom, from, "opacity", 0);
  const toOpacity = pickNum(segTo, to, "opacity", 1);
  // Ensure smooth lead-in fade even if preset sets from.opacity=1 (mirrors WAAPI micro-fade)
  const rawAlpha = lerp(fromOpacity, toOpacity, clamp01(segP));
  const alpha = fromOpacity >= 0.99 && !extraKeyframes
    ? Math.min(rawAlpha, clamp01(clampedT * 4.5))
    : clamp01(rawAlpha);

  const dx = lerp(pickNum(segFrom, from, "x", 0), pickNum(segTo, to, "x", 0), segP) * 2.2;
  const dy = lerp(pickNum(segFrom, from, "y", 0), pickNum(segTo, to, "y", 0), segP) * 2.2;
  const rotDeg = lerp(pickNum(segFrom, from, "rotate", 0), pickNum(segTo, to, "rotate", 0), segP);
  const blurPx = Math.max(0, lerp(pickNum(segFrom, from, "blur", 0), pickNum(segTo, to, "blur", 0), clamp01(segP)));
  const trackingDelta = lerp(
    pickNum(segFrom, from, "letterSpacing", 0),
    pickNum(segTo, to, "letterSpacing", 0),
    segP
  );

  return {
    visible: true,
    alpha,
    dx,
    dy,
    scaleX,
    scaleY,
    rotDeg,
    trackingDelta,
    blurPx,
    clipRatio: clamp01(p),
    velocity,
    useClipMask: Boolean(preset.maskClip || preset.clipMask || enter.maskSpread !== undefined || from.maskSpread !== undefined)
  };
}
