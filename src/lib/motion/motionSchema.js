/**
 * Data schema and helpers for Motion Lyric Studio (isolated sub-app).
 * Completely independent from legacy ProPresenterLiveApp configs.
 */

export const MOTION_SCHEMA_VERSION = 1;

export function normalizeLyricText(text) {
  return String(text || "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .trim();
}

export function normalizeLyricMatchKey(text) {
  return normalizeLyricText(text)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function formatSectionShortCode(groupName = "") {
  const raw = String(groupName || "").trim();
  if (!raw) return "S";
  const lower = raw.toLowerCase();
  const numMatch = lower.match(/(\d+)/);
  const num = numMatch ? numMatch[1] : "";

  if (/pre[\s-]*chorus|pre[\s-]*reff/.test(lower)) return `PC${num}`;
  if (/chorus|reff|refrain/.test(lower)) return `C${num}`;
  if (/verse|bait/.test(lower)) return `V${num}`;
  if (/bridge|jembatan/.test(lower)) return `B${num}`;
  if (/tag/.test(lower)) return `Tag${num}`;
  if (/intro/.test(lower)) return `Intro${num}`;
  if (/outro|ending/.test(lower)) return `Outro${num}`;
  if (/interlude/.test(lower)) return `Int${num}`;
  return raw.replace(/[<>:"/\\|?*\x00-\x1F]/g, " ").replace(/\s+/g, " ").trim().slice(0, 12) || "S";
}

export function formatSlideMovFileBaseName(slide, allSlides = [], slideIndex = 0) {
  const sanitize = (str, fb) =>
    String(str || "")
      .replace(/[<>:"/\\|?*\x00-\x1F]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .replace(/\.+$/g, "")
      .slice(0, 56) || fb;

  const makeBase = (s, idx) => {
    const code = formatSectionShortCode(s?.groupName);
    const firstLine =
      normalizeLyricText(s?.text)
        .split("\n")
        .map((l) => l.trim())
        .find(Boolean) || `Slide ${idx + 1}`;
    return `${code}_${sanitize(firstLine, `Slide ${idx + 1}`)}`;
  };

  const base = makeBase(slide, slideIndex);
  if (!Array.isArray(allSlides) || allSlides.length === 0) return base;

  let dupCount = 0;
  for (let i = 0; i < slideIndex; i++) {
    if (makeBase(allSlides[i], i).toLowerCase() === base.toLowerCase()) {
      dupCount++;
    }
  }
  return dupCount > 0 ? `${base}_${dupCount + 1}` : base;
}

/**
 * Fast deterministic FNV-1a 32-bit hash for lyric change detection & render cache keys.
 */
export function computeTextHash(text) {
  const input = normalizeLyricText(text);
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export function computeSlideSpecHash(slideSpec) {
  if (!slideSpec) return "00000000";
  const clone = {
    text: slideSpec.text,
    stylePackId: slideSpec.stylePackId,
    layoutMode: slideSpec.layoutMode,
    phraseMode: slideSpec.phraseMode,
    bpm: slideSpec.bpm,
    seed: slideSpec.seed,
    totalDurationSec: slideSpec.totalDurationSec,
    holdDurationSec: slideSpec.holdDurationSec,
    fps: slideSpec.fps,
    typography: slideSpec.typography,
    transform: slideSpec.transform,
    animation: slideSpec.animation,
    effects: slideSpec.effects,
    idle: slideSpec.idle,
    phrases: slideSpec.phrases
  };
  return computeTextHash(JSON.stringify(clone));
}

export const LAYOUT_MODES = [
  { id: "centered-hero", label: "Centered Hero Word" },
  { id: "editorial-left", label: "Editorial Rata Kiri" },
  { id: "stacked-poster", label: "Stacked Poster Auto-Fit" },
  { id: "stepped-serif", label: "Stepped Editorial Serif" },
  { id: "echo-stack", label: "Echo Outline Stack" },
  { id: "inline-contrast", label: "Inline Light + Bold" },
  { id: "anchor-swap", label: "Anchor + Hero Contrast" },
  { id: "playful-tilt", label: "Playful Organic Tilt" },
  { id: "vertical-list", label: "Vertical Condensed Stack" },
  { id: "split-matte", label: "Track Matte Split" },
  { id: "editorial-right", label: "Editorial Rata Kanan" }
];

export const ENTRANCE_TYPES = [
  { id: "blur-rise", label: "Cinema Blur & Rise" },
  { id: "pop-slam", label: "Kinetic Pop Slam" },
  { id: "track-matte-up", label: "Track Matte Reveal Up" },
  { id: "track-matte-split", label: "Track Matte Center Split" },
  { id: "tracking-contract", label: "Tracking Contract" },
  { id: "turbulent-morph", label: "Liquid Turbulent Displace" },
  { id: "cross-dissolve", label: "Editorial Cross Dissolve" },
  { id: "kinetic-slide-left", label: "Editorial Slide Left" },
  { id: "perspective-slam", label: "3D Perspective Slam" },
  { id: "echo-expand", label: "Echo Outline Expand" },
  { id: "char-stretch-snap", label: "Vertical Stretch Snap" },
  { id: "char-rack-focus", label: "Random Rack-Focus Blur" },
  { id: "outline-ignite", label: "Outline to Solid Ignite" },
  { id: "glitch-block-reveal", label: "Scanline Glitch Block" },
  { id: "italic-expand", label: "Italic Squash Expand" }
];

export const RESOLUME_V2_ENTRANCE_TYPES = [
  { id: "word-fade-clean", label: "Clean Linear Fade" },
  { id: "flip-y-swap", label: "3D Y-Flip Word Swap" },
  { id: "slit-scan-waterfall", label: "Slit-Scan Waterfall Drop" },
  { id: "rgb-scanline-stretch", label: "RGB Scanline Stretch" },
  { id: "camera-slam-zoom", label: "Camera Slam 3.5x → 1x" },
  { id: "wireframe-slit-mask", label: "Wireframe Slit Mask" },
  { id: "bubble-pop-grow", label: "Bubble Pop Grow" },
  { id: "brush-sweep-accent", label: "Accent Edge Sweep Fill" },
  { id: "z-tunnel-zoom", label: "3D Z-Tunnel Zoom" },
  { id: "diagonal-shatter-in", label: "Diagonal Shatter In" },
  { id: "diamond-wire-ring", label: "Diamond Wireframe Ring" },
  { id: "inverted-box-strobe", label: "Inverted Box Strobe" },
  { id: "cel-swoosh-type", label: "Cel Swoosh Type-On" },
  { id: "outline-wave-fill", label: "Outline to Fill Wave" },
  { id: "saber-particle-outline", label: "Neon Outline & Beam Flare" }
];

export const EASING_TYPES = [
  { id: "snappy-pop", label: "Snappy Pop" },
  { id: "expo-out", label: "Expo Out" },
  { id: "elastic-overshoot", label: "Overshoot Bounce" },
  { id: "smooth-cinema", label: "Cinema Smooth" },
  { id: "punch-back", label: "Punch Back" }
];

export const IDLE_TYPES = [
  { id: "none", label: "Diam (Static)" },
  { id: "slow-push", label: "Slow Camera Push-In" },
  { id: "gentle-zoom-in", label: "Zoom In Pelan (Gentle)" },
  { id: "gentle-zoom-out", label: "Slow Zoom Out (Pull-Back)" },
  { id: "slow-breathe", label: "Breathing (Napas Halus)" },
  { id: "gentle-sway", label: "Gentle Sway (Ayun Halus)" },
  { id: "tracking-expand", label: "Slow Tracking Expand" },
  { id: "wiggle", label: "Organic Wiggle" },
  { id: "beat-pulse", label: "Beat Pulse (BPM)" },
  { id: "float-drift", label: "Worship Float Drift" }
];

export function createDefaultSlideSpec({
  slideId = "",
  slideUuid = "",
  index = 0,
  groupName = "Verse",
  label = "",
  text = ""
} = {}) {
  const cleanText = normalizeLyricText(text);
  return {
    slideId: slideId || slideUuid || `slide-${index + 1}`,
    slideUuid: String(slideUuid || "").toLowerCase(),
    index,
    groupName: String(groupName || "").trim() || "Verse",
    label: String(label || "").trim(),
    text: cleanText,
    textHash: computeTextHash(cleanText),
    stylePackId: "worship-cinema-glow",
    layoutMode: "centered-hero",
    phraseMode: "build-up", // "build-up" | "sequential" | "push-up"
    bpm: 76,
    seed: (index + 1) * 1337,
    totalDurationSec: 4.5,
    holdDurationSec: 1.8,
    fps: 30,
    typography: {
      fontFamily: "Montserrat",
      secondaryFontFamily: "Oswald",
      fontWeight: 600,
      heroFontWeight: 900,
      fontSize: 96,
      heroScale: 1.48,
      scaleX: 1,
      scaleY: 1,
      letterSpacing: 4,
      lineHeight: 1.12,
      uppercase: true,
      italicHero: false,
      color: "#ffffff",
      accentColor: "#ffd166",
      secondaryColor: "#e2e8f0",
      strokeWidth: 0,
      strokeColor: "#6d28d9"
    },
    transform: {
      offsetX: 0,
      offsetY: 0,
      rotation: 0
    },
    animation: {
      entranceType: "blur-rise",
      unit: "word", // "word" | "line" | "char"
      easing: "snappy-pop",
      staggerSec: 0.12,
      animDurationSec: 0.65
    },
    effects: {
      glowIntensity: 10,
      glowColor: "#ffffff",
      rgbSplit: 2.5,
      turbulenceAmount: 0,
      motionBlur: 0.25,
      sheenIntensity: 0,
      echoCount: 0,
      lightRays: 0,
      accentSparks: 0,
      gradientSweep: 0,
      repeatWallColor: "#ec4899",
      shadowBlur: 18,
      shadowOpacity: 0.55
    },
    idle: {
      type: "slow-push",
      intensity: 0.35
    },
    phrases: [],
    renderState: {
      status: "draft", // "draft" | "rendered" | "stale" | "rendering" | "error"
      webmPath: "",
      movPath: "",
      renderedSpecHash: "",
      renderedAt: null,
      error: ""
    }
  };
}

/**
 * Normalize a ProPresenter section/group name to its base section type
 * so "Verse 1", "Verse 2", "Bait 1", "Bait 2" all map to "verse".
 */
export function getBaseSectionGroupKey(groupName = "") {
  const lower = String(groupName || "").trim().toLowerCase();
  if (!lower) return "section";
  if (/pre[\s-]*chorus|pre[\s-]*reff/.test(lower)) return "pre-chorus";
  if (/chorus|reff|refrain/.test(lower)) return "chorus";
  if (/verse|bait/.test(lower)) return "verse";
  if (/bridge|jembatan/.test(lower)) return "bridge";
  if (/tag/.test(lower)) return "tag";
  if (/intro/.test(lower)) return "intro";
  if (/outro|ending/.test(lower)) return "outro";
  if (/interlude/.test(lower)) return "interlude";
  return lower.replace(/\s*\d+\s*$/, "").trim() || lower;
}

/**
 * Finds all slides at the same relative position inside other sections of the same type.
 * Example: Slide #1 of "Verse 1" -> returns Slide #1 of "Verse 2", Slide #1 of "Verse 3", etc.
 */
export function findMatchingVersePositionSlides(slides = [], sourceIdx = 0) {
  if (!Array.isArray(slides) || slides.length === 0 || sourceIdx < 0 || sourceIdx >= slides.length) {
    return {
      sourceGroupName: "",
      posInGroup: 1,
      baseType: "",
      targetIndices: [],
      targetGroupNames: []
    };
  }

  const runs = [];
  for (let i = 0; i < slides.length; i++) {
    const rawName = String(slides[i]?.groupName || "Verse").trim() || "Verse";
    const normName = rawName.toLowerCase();
    const prev = runs[runs.length - 1];
    if (prev && prev.normName === normName) {
      prev.indices.push(i);
    } else {
      runs.push({
        groupName: rawName,
        normName,
        baseType: getBaseSectionGroupKey(rawName),
        indices: [i]
      });
    }
  }

  const sourceRunIdx = runs.findIndex((r) => r.indices.includes(sourceIdx));
  if (sourceRunIdx < 0) {
    return {
      sourceGroupName: "",
      posInGroup: 1,
      baseType: "",
      targetIndices: [],
      targetGroupNames: []
    };
  }

  const sourceRun = runs[sourceRunIdx];
  const posInRun = sourceRun.indices.indexOf(sourceIdx);
  const targetIndices = [];
  const targetGroupNames = [];

  for (let rIdx = 0; rIdx < runs.length; rIdx++) {
    if (rIdx === sourceRunIdx) continue;
    const run = runs[rIdx];
    if (run.baseType !== sourceRun.baseType) continue;
    if (posInRun < run.indices.length) {
      targetIndices.push(run.indices[posInRun]);
      targetGroupNames.push(run.groupName);
    }
  }

  return {
    sourceGroupName: sourceRun.groupName,
    posInGroup: posInRun + 1,
    baseType: sourceRun.baseType,
    targetIndices,
    targetGroupNames
  };
}

function cloneStyleOverride(ov) {
  if (!ov || typeof ov !== "object") return {};
  return {
    ...ov,
    ...(ov.typography ? { typography: { ...ov.typography } } : {}),
    ...(ov.animation ? { animation: { ...ov.animation } } : {}),
    ...(ov.effects ? { effects: { ...ov.effects } } : {}),
    ...(ov.transform ? { transform: { ...ov.transform } } : {})
  };
}

function remapWordsTiming(words, startTime, duration) {
  if (!Array.isArray(words) || words.length === 0) return [];
  const safeStart = Math.max(0, Number(startTime) || 0);
  const safeDur = Math.max(0.2, Number(duration) || 1.2);
  const step = safeDur / Math.max(1, words.length);
  const wordAnimDur = Math.max(0.18, Math.min(safeDur, words.length === 1 ? safeDur : safeDur * 0.48));
  return words.map((w, idx) => ({
    ...w,
    startTime: Number((safeStart + idx * step * 0.72).toFixed(3)),
    duration: Number(wordAnimDur.toFixed(3)),
    endTime: Number((safeStart + Math.min(safeDur, (idx + 1) * step)).toFixed(3))
  }));
}

/**
 * Copies style settings (and optionally timeline durations, phrase startTimes,
 * and per-line "Sendiri" overrides) from sourceSlide to targetSlide while
 * preserving targetSlide's lyrics, hero words, identifiers, and audioStartSec.
 */
export function applySlideSettingsToTarget(sourceSlide, targetSlide, { includeTimeline = true } = {}) {
  if (!sourceSlide || !targetSlide) return targetSlide;

  const srcPhrases = Array.isArray(sourceSlide.phrases) ? sourceSlide.phrases : [];
  const tgtPhrases = Array.isArray(targetSlide.phrases) ? targetSlide.phrases : [];
  const fallbackDur = Number(
    srcPhrases[srcPhrases.length - 1]?.duration ?? 1.2
  );

  let cursorTime = 0;
  const nextPhrases = tgtPhrases.map((ph, idx) => {
    const srcPh = srcPhrases[idx] || null;
    const hasSrcOverride = Boolean(srcPh?.independent);
    const nextOverride = hasSrcOverride ? cloneStyleOverride(srcPh.styleOverride) : {};
    const srcOffX = srcPh ? Number(srcPh.offsetX ?? srcPh.styleOverride?.offsetX) : NaN;
    const srcOffY = srcPh ? Number(srcPh.offsetY ?? srcPh.styleOverride?.offsetY) : NaN;
    const nextOffsetX = srcPh ? (Number.isFinite(srcOffX) ? srcOffX : 0) : Number(ph.offsetX ?? 0);
    const nextOffsetY = srcPh ? (Number.isFinite(srcOffY) ? srcOffY : 0) : Number(ph.offsetY ?? 0);
    const nextPushJoinPrev =
      srcPh && typeof srcPh.pushJoinPrev === "boolean"
        ? srcPh.pushJoinPrev
        : Boolean(ph.pushJoinPrev);
    const nextPushUpAtSec =
      srcPh && Number.isFinite(Number(srcPh.pushUpAtSec))
        ? Number(srcPh.pushUpAtSec)
        : ph.pushUpAtSec;

    if (!includeTimeline) {
      return {
        ...ph,
        offsetX: nextOffsetX,
        offsetY: nextOffsetY,
        independent: hasSrcOverride,
        styleOverride: nextOverride,
        ...(typeof srcPh?.pushJoinPrev === "boolean" || typeof ph.pushJoinPrev === "boolean"
          ? { pushJoinPrev: nextPushJoinPrev }
          : {})
      };
    }

    let nextStart;
    let nextDur;
    if (srcPh) {
      nextStart = Math.max(0, Number(srcPh.startTime ?? 0));
      nextDur = Math.max(0.2, Number(srcPh.duration ?? fallbackDur));
    } else {
      nextStart = Number(cursorTime.toFixed(2));
      nextDur = Math.max(0.2, fallbackDur);
    }
    cursorTime = Math.max(cursorTime, nextStart + nextDur);

    return {
      ...ph,
      startTime: Number(nextStart.toFixed(2)),
      duration: Number(nextDur.toFixed(2)),
      endSec: Number((nextStart + nextDur).toFixed(2)),
      words: remapWordsTiming(ph.words, nextStart, nextDur),
      offsetX: nextOffsetX,
      offsetY: nextOffsetY,
      independent: hasSrcOverride,
      styleOverride: nextOverride,
      ...(typeof srcPh?.pushJoinPrev === "boolean" || typeof ph.pushJoinPrev === "boolean"
        ? { pushJoinPrev: nextPushJoinPrev }
        : {}),
      ...(Number.isFinite(Number(nextPushUpAtSec))
        ? { pushUpAtSec: Number(nextPushUpAtSec) }
        : {})
    };
  });

  const merged = {
    ...targetSlide,
    stylePackId: sourceSlide.stylePackId || targetSlide.stylePackId,
    layoutMode: sourceSlide.layoutMode || targetSlide.layoutMode,
    phraseMode: sourceSlide.phraseMode || targetSlide.phraseMode,
    ...(includeTimeline
      ? {
          totalDurationSec: Number(sourceSlide.totalDurationSec ?? targetSlide.totalDurationSec ?? 4.5),
          holdDurationSec: Number(sourceSlide.holdDurationSec ?? targetSlide.holdDurationSec ?? 1.6)
        }
      : {}),
    typography: { ...(sourceSlide.typography || {}) },
    transform: { ...(sourceSlide.transform || { offsetX: 0, offsetY: 0, rotation: 0 }) },
    animation: { ...(sourceSlide.animation || {}) },
    effects: { ...(sourceSlide.effects || {}) },
    idle: { ...(sourceSlide.idle || { type: "none", intensity: 0 }) },
    phrases: nextPhrases
  };

  const newHash = computeSlideSpecHash(merged);
  const isStale =
    merged.renderState?.status === "rendered" &&
    merged.renderState?.renderedSpecHash &&
    merged.renderState.renderedSpecHash !== newHash;

  return {
    ...merged,
    renderState: {
      ...merged.renderState,
      status: isStale ? "stale" : merged.renderState?.status || "draft"
    }
  };
}

/**
 * Returns true when a slide needs to be rendered to the live .webm cache
 * (draft, stale, error, missing webmPath, or renderedSpecHash mismatch).
 * Leaves computeSlideSpecHash untouched and guards empty legacy hashes.
 */
export function isSlidePendingWebmSave(slide) {
  if (!slide) return false;
  const rs = slide.renderState || {};
  const status = rs.status || "draft";
  if (status !== "rendered") return true;
  if (!rs.webmPath) return true;
  if (rs.renderedSpecHash && rs.renderedSpecHash !== computeSlideSpecHash(slide)) {
    return true;
  }
  return false;
}
