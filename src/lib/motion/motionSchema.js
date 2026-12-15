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
  { id: "repeat-wall", label: "Solid Neon Repeat Wall" },
  { id: "inline-contrast", label: "Inline Light + Bold" },
  { id: "anchor-swap", label: "Anchor + Hero Contrast" },
  { id: "playful-tilt", label: "Playful Organic Tilt" },
  { id: "vertical-list", label: "Vertical Condensed Stack" },
  { id: "split-matte", label: "Track Matte Split" }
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
    phraseMode: "build-up", // "build-up" | "sequential"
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
      glowIntensity: 24,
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
