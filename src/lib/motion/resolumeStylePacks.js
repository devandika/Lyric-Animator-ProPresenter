/**
 * 35 Built-In Resolume V2 Motion-Lyric Style Packs
 * Empirically derived from full frame-by-frame analysis of 117 lyric videos
 * (33,197 frames, 432 phrase cycles, 11,001 VFX-tracked frames).
 *
 * Strictly SEPARATE from the original 16 MOTION_STYLE_PACKS in stylePacks.js
 * and uses zero song-specific names.
 * Breakdown: 30 main lyric styles + 5 special ad-lib/hit effects.
 */

const BASE_EFFECTS = {
  glowIntensity: 0,
  glowColor: "#ffffff",
  rgbSplit: 0,
  rgbSplitY: 0,
  rgbSplitBurstOnly: false,
  turbulenceAmount: 0,
  motionBlur: 0,
  sheenIntensity: 0,
  echoCount: 0,
  echoMode: "vertical",
  echoTwinkle: 0,
  lightRays: 0,
  accentSparks: 0,
  gradientSweep: 0,
  repeatWallRows: 0,
  repeatWallColor: "#f80878",
  hollowOutline: false,
  doubleOutline: false,
  mixedOutline: false,
  grungeBoil: 0,
  colorBreath: false,
  accentSweepColor: "",
  shadowBlur: 0,
  shadowOpacity: 0
};

function makePack(def) {
  return {
    collection: "v2-resolume",
    lockEntrance: true,
    exactVfx: true,
    ...def,
    effects: {
      ...BASE_EFFECTS,
      ...(def.effects || {})
    }
  };
}

export const RESOLUME_V2_STYLE_PACKS = [
  // ── V2 · Clean & Shadow (6) ───────────────────────────────────────────────
  makePack({
    id: "v2-cond-shadow-stagger",
    name: "Cond Shadow Stagger",
    category: "V2 · Clean & Shadow",
    description: "Ultra-condensed tegak murni shadow hitam lembut, fade per kata 100 ms tanpa glow, hold statis.",
    previewAccent: "#e2e8f0",
    defaultBpm: 120,
    typography: {
      fontFamily: "Bebas Neue",
      secondaryFontFamily: "Oswald",
      fontWeight: 700,
      heroFontWeight: 700,
      fontSize: 132,
      heroScale: 1.18,
      scaleX: 0.92,
      scaleY: 1.08,
      letterSpacing: 3,
      lineHeight: 1.12,
      uppercase: true,
      italicHero: false,
      color: "#f8f8f8",
      accentColor: "#ffffff",
      secondaryColor: "#cbd5e1",
      strokeWidth: 0,
      strokeColor: "#000000"
    },
    animation: {
      entranceType: "word-fade-clean",
      unit: "word",
      easing: "expo-out",
      cubicBezier: [0.097, 1.174, 0.541, 0.973],
      staggerOrder: "forward",
      staggerSec: 0.1,
      animDurationSec: 0.34
    },
    effects: {
      shadowBlur: 34,
      shadowOpacity: 0.65
    },
    idle: { type: "none", intensity: 0 },
    sectionLayouts: {
      verse: ["editorial-left", "centered-hero"],
      prechorus: ["centered-hero"],
      chorus: ["centered-hero"],
      bridge: ["editorial-left"],
      tag: ["centered-hero"]
    }
  }),
  makePack({
    id: "v2-cond-flip-anchor",
    name: "Cond 3D Flip Anchor",
    category: "V2 · Clean & Shadow",
    description: "Baris anchor kondensasi dengan swap kata flip-Y 3D, pure shadow hitam, dan slow camera push.",
    previewAccent: "#cbd5e1",
    defaultBpm: 126,
    typography: {
      fontFamily: "Bebas Neue",
      secondaryFontFamily: "Barlow Condensed",
      fontWeight: 400,
      heroFontWeight: 700,
      fontSize: 144,
      heroScale: 1.24,
      scaleX: 0.88,
      scaleY: 1.12,
      letterSpacing: 3,
      lineHeight: 1.08,
      uppercase: true,
      italicHero: false,
      color: "#f8f8f8",
      accentColor: "#ffffff",
      secondaryColor: "#e2e8f0",
      strokeWidth: 0,
      strokeColor: "#000000"
    },
    animation: {
      entranceType: "flip-y-swap",
      unit: "word",
      easing: "expo-out",
      cubicBezier: [0.104, 1.242, 0.515, 0.965],
      staggerOrder: "forward",
      staggerSec: 0.2,
      animDurationSec: 0.35
    },
    effects: {
      shadowBlur: 32,
      shadowOpacity: 0.62
    },
    idle: { type: "slow-push", intensity: 0.45 },
    sectionLayouts: {
      verse: ["anchor-swap", "centered-hero"],
      prechorus: ["anchor-swap"],
      chorus: ["anchor-swap", "centered-hero"],
      bridge: ["anchor-swap"],
      tag: ["centered-hero"]
    }
  }),
  makePack({
    id: "v2-italic-zoomout-clean",
    name: "Italic Zoom-Out Clean",
    category: "V2 · Clean & Shadow",
    description: "Sans geometris miring +10° dengan fade per huruf halus, shadow lembut, dan slow zoom-out.",
    previewAccent: "#f1f5f9",
    defaultBpm: 96,
    typography: {
      fontFamily: "Montserrat",
      secondaryFontFamily: "Montserrat",
      fontWeight: 700,
      heroFontWeight: 800,
      fontSize: 96,
      heroScale: 1.16,
      scaleX: 1.02,
      scaleY: 1,
      letterSpacing: 12,
      lineHeight: 1.38,
      uppercase: true,
      italicHero: true,
      color: "#f8f8f8",
      accentColor: "#ffffff",
      secondaryColor: "#e2e8f0",
      strokeWidth: 0,
      strokeColor: "#000000"
    },
    animation: {
      entranceType: "word-fade-clean",
      unit: "char",
      easing: "smooth-cinema",
      cubicBezier: [0.236, 0.648, 0.502, 0.874],
      staggerOrder: "forward",
      staggerSec: 0.083,
      animDurationSec: 0.47
    },
    effects: {
      shadowBlur: 18,
      shadowOpacity: 0.56
    },
    idle: { type: "gentle-zoom-out", intensity: 0.22 },
    sectionLayouts: {
      verse: ["centered-hero"],
      prechorus: ["centered-hero"],
      chorus: ["centered-hero"],
      bridge: ["centered-hero"],
      tag: ["centered-hero"]
    }
  }),
  makePack({
    id: "v2-dual-accent-sweep",
    name: "Dual Script Accent Sweep",
    category: "V2 · Clean & Shadow",
    description: "Kombinasi bold sans & script tulis tangan dengan sapuan tepi aksen merah ke putih bersih.",
    previewAccent: "#ef4444",
    defaultBpm: 100,
    typography: {
      fontFamily: "Montserrat",
      secondaryFontFamily: "Caveat",
      fontWeight: 800,
      heroFontWeight: 700,
      fontSize: 102,
      heroScale: 1.28,
      scaleX: 1,
      scaleY: 1,
      letterSpacing: 6,
      lineHeight: 1.22,
      uppercase: true,
      italicHero: true,
      color: "#f8f8f8",
      accentColor: "#ef4444",
      secondaryColor: "#ffffff",
      strokeWidth: 0,
      strokeColor: "#000000"
    },
    animation: {
      entranceType: "brush-sweep-accent",
      unit: "word",
      easing: "smooth-cinema",
      staggerOrder: "forward",
      staggerSec: 0.24,
      animDurationSec: 0.55
    },
    effects: {
      accentSweepColor: "#ef4444",
      shadowBlur: 16,
      shadowOpacity: 0.52
    },
    idle: { type: "none", intensity: 0 },
    sectionLayouts: {
      verse: ["anchor-swap", "centered-hero"],
      prechorus: ["centered-hero"],
      chorus: ["anchor-swap", "centered-hero"],
      bridge: ["centered-hero"],
      tag: ["centered-hero"]
    }
  }),
  makePack({
    id: "v2-bubble-sheen-static",
    name: "Bubble Sheen Static",
    category: "V2 · Clean & Shadow",
    description: "Rounded tebal dengan pop-grow lembut stagger 233 ms, kilau metalik diagonal, dan hold 100% statis.",
    previewAccent: "#e2e8f0",
    defaultBpm: 124,
    typography: {
      fontFamily: "Fredoka",
      secondaryFontFamily: "Rubik",
      fontWeight: 700,
      heroFontWeight: 700,
      fontSize: 118,
      heroScale: 1.22,
      scaleX: 1,
      scaleY: 1,
      letterSpacing: 2,
      lineHeight: 1.11,
      uppercase: true,
      italicHero: false,
      color: "#f8f8f8",
      accentColor: "#ffffff",
      secondaryColor: "#e2e8f0",
      strokeWidth: 0,
      strokeColor: "#000000"
    },
    animation: {
      entranceType: "bubble-pop-grow",
      unit: "word",
      easing: "expo-out",
      cubicBezier: [0.041, 0.861, 0.191, 1.039],
      staggerOrder: "forward",
      staggerSec: 0.233,
      animDurationSec: 0.28
    },
    effects: {
      sheenIntensity: 0.82,
      shadowBlur: 26,
      shadowOpacity: 0.62
    },
    idle: { type: "none", intensity: 0 },
    sectionLayouts: {
      verse: ["centered-hero"],
      prechorus: ["centered-hero"],
      chorus: ["centered-hero", "stacked-poster"],
      bridge: ["centered-hero"],
      tag: ["centered-hero"]
    }
  }),
  makePack({
    id: "v2-poster-clean-fade",
    name: "Poster Clean Linear Fade",
    category: "V2 · Clean & Shadow",
    description: "Ultra-condensed putih murni tanpa glow/shadow, fade linier per kata 167 ms, rata kiri/tengah/kanan.",
    previewAccent: "#ffffff",
    defaultBpm: 132,
    typography: {
      fontFamily: "Bebas Neue",
      secondaryFontFamily: "Oswald",
      fontWeight: 700,
      heroFontWeight: 700,
      fontSize: 132,
      heroScale: 1.14,
      scaleX: 0.96,
      scaleY: 1.08,
      letterSpacing: 3,
      lineHeight: 1.23,
      uppercase: true,
      italicHero: false,
      color: "#f8f8f8",
      accentColor: "#ffffff",
      secondaryColor: "#f8f8f8",
      strokeWidth: 0,
      strokeColor: "#000000"
    },
    animation: {
      entranceType: "word-fade-clean",
      unit: "word",
      easing: "smooth-cinema",
      cubicBezier: [0.361, 0.476, 0.0, 0.399],
      staggerOrder: "forward",
      staggerSec: 0.167,
      animDurationSec: 0.3
    },
    effects: {},
    idle: { type: "none", intensity: 0 },
    sectionLayouts: {
      verse: ["editorial-left", "editorial-right", "centered-hero"],
      prechorus: ["editorial-right", "centered-hero"],
      chorus: ["centered-hero", "editorial-left"],
      bridge: ["editorial-right"],
      tag: ["centered-hero"]
    }
  }),

  // ── V2 · Cinema & Glow (7) ────────────────────────────────────────────────
  makePack({
    id: "v2-char-drop-glow",
    name: "Cond Char Drop Bloom",
    category: "V2 · Cinema & Glow",
    description: "Teks tebal kondensasi masuk cepat per huruf dengan motion blur vertikal, bloom putih, dan float halus.",
    previewAccent: "#e0f2fe",
    defaultBpm: 76,
    typography: {
      fontFamily: "Anton",
      secondaryFontFamily: "Oswald",
      fontWeight: 800,
      heroFontWeight: 900,
      fontSize: 142,
      heroScale: 1.16,
      scaleX: 0.94,
      scaleY: 1.06,
      letterSpacing: 3,
      lineHeight: 1.04,
      uppercase: true,
      italicHero: false,
      color: "#f8f8f8",
      accentColor: "#ffffff",
      secondaryColor: "#e2e8f0",
      strokeWidth: 0,
      strokeColor: "#000000"
    },
    animation: {
      entranceType: "blur-rise",
      unit: "char",
      easing: "expo-out",
      cubicBezier: [0.083, 1.12, 0.088, 0.927],
      staggerOrder: "forward",
      staggerSec: 0.05,
      animDurationSec: 0.27
    },
    effects: {
      glowIntensity: 15,
      glowColor: "#f8f8f8",
      motionBlur: 0.55
    },
    idle: { type: "float-drift", intensity: 0.25 },
    sectionLayouts: {
      verse: ["centered-hero", "stacked-poster"],
      prechorus: ["centered-hero"],
      chorus: ["centered-hero", "stacked-poster"],
      bridge: ["centered-hero"],
      tag: ["centered-hero"]
    }
  }),
  makePack({
    id: "v2-cond-tilt-zoomout",
    name: "Cond Bloom Zoom-Out",
    category: "V2 · Cinema & Glow",
    description: "Rack-focus per huruf dengan white bloom pekat dan tarikan kamera slow zoom-out.",
    previewAccent: "#f1f5f9",
    defaultBpm: 74,
    typography: {
      fontFamily: "Anton",
      secondaryFontFamily: "Oswald",
      fontWeight: 800,
      heroFontWeight: 900,
      fontSize: 138,
      heroScale: 1.15,
      scaleX: 0.96,
      scaleY: 1.04,
      letterSpacing: 4,
      lineHeight: 1.05,
      uppercase: true,
      italicHero: false,
      color: "#f8f8f8",
      accentColor: "#ffffff",
      secondaryColor: "#e2e8f0",
      strokeWidth: 0,
      strokeColor: "#000000"
    },
    animation: {
      entranceType: "char-rack-focus",
      unit: "char",
      easing: "expo-out",
      staggerOrder: "forward",
      staggerSec: 0.05,
      animDurationSec: 0.34
    },
    effects: {
      glowIntensity: 16,
      glowColor: "#ffffff",
      motionBlur: 0.35
    },
    idle: { type: "gentle-zoom-out", intensity: 0.24 },
    sectionLayouts: {
      verse: ["centered-hero"],
      prechorus: ["centered-hero"],
      chorus: ["centered-hero"],
      bridge: ["centered-hero"],
      tag: ["centered-hero"]
    }
  }),
  makePack({
    id: "v2-outline-shatter-bloom",
    name: "Diagonal Shatter Bloom",
    category: "V2 · Cinema & Glow",
    description: "Pecahan diagonal menyatu tajam dengan bloom putih tebal dan dorongan kamera slow-push.",
    previewAccent: "#ffffff",
    defaultBpm: 80,
    typography: {
      fontFamily: "Anton",
      secondaryFontFamily: "Oswald",
      fontWeight: 900,
      heroFontWeight: 900,
      fontSize: 146,
      heroScale: 1.18,
      scaleX: 0.94,
      scaleY: 1.06,
      letterSpacing: 3,
      lineHeight: 1.04,
      uppercase: true,
      italicHero: false,
      color: "#f8f8f8",
      accentColor: "#ffffff",
      secondaryColor: "#e2e8f0",
      strokeWidth: 0,
      strokeColor: "#000000"
    },
    animation: {
      entranceType: "diagonal-shatter-in",
      unit: "word",
      easing: "expo-out",
      staggerOrder: "forward",
      staggerSec: 0.1,
      animDurationSec: 0.42
    },
    effects: {
      glowIntensity: 17,
      glowColor: "#ffffff",
      motionBlur: 0.3
    },
    idle: { type: "slow-push", intensity: 0.4 },
    sectionLayouts: {
      verse: ["centered-hero"],
      prechorus: ["stacked-poster"],
      chorus: ["centered-hero", "stacked-poster"],
      bridge: ["centered-hero"],
      tag: ["centered-hero"]
    }
  }),
  makePack({
    id: "v2-rays-zoomthrough",
    name: "God Rays Zoom-Through",
    category: "V2 · Cinema & Glow",
    description: "Build-up dramatis dari Z-tunnel zoom disertai volumetric god rays masif dan slow zoom-in.",
    previewAccent: "#fef3c7",
    defaultBpm: 72,
    typography: {
      fontFamily: "Anton",
      secondaryFontFamily: "Oswald",
      fontWeight: 900,
      heroFontWeight: 900,
      fontSize: 152,
      heroScale: 1.2,
      scaleX: 0.95,
      scaleY: 1.06,
      letterSpacing: 3,
      lineHeight: 1.02,
      uppercase: true,
      italicHero: false,
      color: "#f8f8f8",
      accentColor: "#ffffff",
      secondaryColor: "#fef3c7",
      strokeWidth: 0,
      strokeColor: "#000000"
    },
    animation: {
      entranceType: "z-tunnel-zoom",
      unit: "word",
      easing: "expo-out",
      staggerOrder: "forward",
      staggerSec: 0.24,
      animDurationSec: 0.65
    },
    effects: {
      glowIntensity: 18,
      glowColor: "#ffffff",
      lightRays: 0.78
    },
    idle: { type: "gentle-zoom-in", intensity: 0.36 },
    sectionLayouts: {
      verse: ["centered-hero"],
      prechorus: ["centered-hero"],
      chorus: ["centered-hero", "stacked-poster"],
      bridge: ["centered-hero"],
      tag: ["centered-hero"]
    }
  }),
  makePack({
    id: "v2-warm-sunset-expand",
    name: "Warm Sunset Expand",
    category: "V2 · Cinema & Glow",
    description: "Glow peach hangat bernapas (peach ↔ putih ↔ emas) dengan blur-in per huruf dan tracking mengembang.",
    previewAccent: "#f8b888",
    defaultBpm: 118,
    typography: {
      fontFamily: "Montserrat",
      secondaryFontFamily: "Outfit",
      fontWeight: 700,
      heroFontWeight: 800,
      fontSize: 108,
      heroScale: 1.2,
      scaleX: 1.04,
      scaleY: 1,
      letterSpacing: 10,
      lineHeight: 1.18,
      uppercase: true,
      italicHero: false,
      color: "#f8e8d8",
      accentColor: "#f8d488",
      secondaryColor: "#f8b888",
      strokeWidth: 0,
      strokeColor: "#000000"
    },
    animation: {
      entranceType: "blur-rise",
      unit: "char",
      easing: "expo-out",
      cubicBezier: [0.257, 0.734, 0.181, 0.932],
      staggerOrder: "forward",
      staggerSec: 0.033,
      animDurationSec: 0.3
    },
    effects: {
      glowIntensity: 17,
      glowColor: "#f8b888",
      colorBreath: true
    },
    idle: { type: "tracking-expand", intensity: 0.55 },
    sectionLayouts: {
      verse: ["centered-hero", "stepped-serif"],
      prechorus: ["centered-hero"],
      chorus: ["centered-hero"],
      bridge: ["centered-hero"],
      tag: ["centered-hero"]
    }
  }),
  makePack({
    id: "v2-warm-echo-5row",
    name: "Sunset 5-Row Echo Stack",
    category: "V2 · Cinema & Glow",
    description: "Baris tengah hangat diapit 2 echo outline atas + 2 bawah (5 baris) dengan color-temp breathing.",
    previewAccent: "#fb923c",
    defaultBpm: 118,
    typography: {
      fontFamily: "Montserrat",
      secondaryFontFamily: "Outfit",
      fontWeight: 800,
      heroFontWeight: 900,
      fontSize: 106,
      heroScale: 1.16,
      scaleX: 1.02,
      scaleY: 1,
      letterSpacing: 16,
      lineHeight: 1.18,
      uppercase: true,
      italicHero: false,
      color: "#f8e8d8",
      accentColor: "#f8c898",
      secondaryColor: "#f8b888",
      strokeWidth: 2,
      strokeColor: "#f8b888"
    },
    animation: {
      entranceType: "echo-expand",
      unit: "line",
      easing: "expo-out",
      staggerOrder: "simultaneous",
      staggerSec: 0.04,
      animDurationSec: 0.42
    },
    effects: {
      glowIntensity: 16,
      glowColor: "#f8b888",
      echoCount: 2,
      echoMode: "vertical",
      colorBreath: true
    },
    idle: { type: "tracking-expand", intensity: 0.48 },
    sectionLayouts: {
      verse: ["centered-hero"],
      prechorus: ["echo-stack"],
      chorus: ["echo-stack"],
      bridge: ["echo-stack"],
      tag: ["echo-stack"]
    }
  }),
  makePack({
    id: "v2-outline-ember-ignite",
    name: "Ember Outline Ignite",
    category: "V2 · Cinema & Glow",
    description: "Italic lebar muncul sebagai hollow outline lalu menyala solid dengan warm orange flare dan shadow.",
    previewAccent: "#fb923c",
    defaultBpm: 128,
    typography: {
      fontFamily: "Archivo Black",
      secondaryFontFamily: "Montserrat",
      fontWeight: 800,
      heroFontWeight: 900,
      fontSize: 104,
      heroScale: 1.24,
      scaleX: 1.08,
      scaleY: 0.96,
      letterSpacing: 6,
      lineHeight: 1.18,
      uppercase: true,
      italicHero: true,
      color: "#f8f8f8",
      accentColor: "#ffedd5",
      secondaryColor: "#fb923c",
      strokeWidth: 2.5,
      strokeColor: "#fb923c"
    },
    animation: {
      entranceType: "outline-ignite",
      unit: "word",
      easing: "snappy-pop",
      cubicBezier: [0.365, 0.76, 0.279, 0.929],
      staggerOrder: "random",
      staggerSec: 0.042,
      animDurationSec: 0.55
    },
    effects: {
      glowIntensity: 14,
      glowColor: "#fb923c",
      gradientSweep: 0.45,
      shadowBlur: 22,
      shadowOpacity: 0.55
    },
    idle: { type: "slow-push", intensity: 0.35 },
    sectionLayouts: {
      verse: ["centered-hero"],
      prechorus: ["centered-hero"],
      chorus: ["centered-hero"],
      bridge: ["centered-hero"],
      tag: ["centered-hero"]
    }
  }),

  // ── V2 · Kinetic & Glitch (7) ─────────────────────────────────────────────
  makePack({
    id: "v2-cond-bar-pulse",
    name: "Cond Bar Mask Beat-Pulse",
    category: "V2 · Kinetic & Glitch",
    description: "Dual-weight condensed dengan reveal track-matte, RGB split persisten 12 px, dan beat-pulse.",
    previewAccent: "#38bdf8",
    defaultBpm: 124,
    typography: {
      fontFamily: "Barlow Condensed",
      secondaryFontFamily: "Oswald",
      fontWeight: 700,
      heroFontWeight: 800,
      fontSize: 132,
      heroScale: 1.18,
      scaleX: 0.96,
      scaleY: 1.04,
      letterSpacing: 3,
      lineHeight: 1.13,
      uppercase: true,
      italicHero: false,
      color: "#f8f8f8",
      accentColor: "#ffffff",
      secondaryColor: "#bae6fd",
      strokeWidth: 0,
      strokeColor: "#000000"
    },
    animation: {
      entranceType: "track-matte-up",
      unit: "word",
      easing: "expo-out",
      staggerOrder: "forward",
      staggerSec: 0.067,
      animDurationSec: 0.45
    },
    effects: {
      glowIntensity: 10,
      glowColor: "#e0f2fe",
      rgbSplit: 12
    },
    idle: { type: "beat-pulse", intensity: 0.65 },
    sectionLayouts: {
      verse: ["inline-contrast", "centered-hero"],
      prechorus: ["centered-hero"],
      chorus: ["centered-hero"],
      bridge: ["centered-hero"],
      tag: ["centered-hero"]
    }
  }),
  makePack({
    id: "v2-wireframe-slit-rgb",
    name: "Wireframe Slit RGB",
    category: "V2 · Kinetic & Glitch",
    description: "Condensed tipis dibangun dari garis vertikal slit-mask terlebih dulu dengan RGB split 12 px.",
    previewAccent: "#bae6fd",
    defaultBpm: 124,
    typography: {
      fontFamily: "Barlow Condensed",
      secondaryFontFamily: "Barlow Condensed",
      fontWeight: 300,
      heroFontWeight: 400,
      fontSize: 126,
      heroScale: 1.12,
      scaleX: 0.96,
      scaleY: 1.04,
      letterSpacing: 8,
      lineHeight: 1.32,
      uppercase: true,
      italicHero: false,
      color: "#f8f8f8",
      accentColor: "#ffffff",
      secondaryColor: "#cbd5e1",
      strokeWidth: 0,
      strokeColor: "#000000"
    },
    animation: {
      entranceType: "wireframe-slit-mask",
      unit: "word",
      easing: "expo-out",
      staggerOrder: "random",
      staggerSec: 0.06,
      animDurationSec: 0.52
    },
    effects: {
      glowIntensity: 10,
      glowColor: "#e0f2fe",
      rgbSplit: 12
    },
    idle: { type: "float-drift", intensity: 0.25 },
    sectionLayouts: {
      verse: ["centered-hero"],
      prechorus: ["centered-hero", "split-matte"],
      chorus: ["centered-hero"],
      bridge: ["centered-hero"],
      tag: ["centered-hero"]
    }
  }),
  makePack({
    id: "v2-camera-slam-rgb",
    name: "Camera Slam 3.5x RGB",
    category: "V2 · Kinetic & Glitch",
    description: "Hentakan kamera zoom-down raksasa 3.5× → 1× dalam 400 ms dengan RGB split persisten 14 px.",
    previewAccent: "#f472b6",
    defaultBpm: 128,
    typography: {
      fontFamily: "Barlow Condensed",
      secondaryFontFamily: "Oswald",
      fontWeight: 800,
      heroFontWeight: 900,
      fontSize: 138,
      heroScale: 1.2,
      scaleX: 0.96,
      scaleY: 1.06,
      letterSpacing: 3,
      lineHeight: 1.12,
      uppercase: true,
      italicHero: false,
      color: "#f8f8f8",
      accentColor: "#ffffff",
      secondaryColor: "#fbd0ff",
      strokeWidth: 0,
      strokeColor: "#000000"
    },
    animation: {
      entranceType: "camera-slam-zoom",
      unit: "line",
      easing: "expo-out",
      cubicBezier: [0.275, 1.359, 0.0, 0.877],
      staggerOrder: "simultaneous",
      staggerSec: 0.06,
      animDurationSec: 0.4
    },
    effects: {
      glowIntensity: 13,
      glowColor: "#f5d0fe",
      rgbSplit: 14,
      motionBlur: 0.45
    },
    idle: { type: "slow-push", intensity: 0.38 },
    sectionLayouts: {
      verse: ["centered-hero"],
      prechorus: ["stacked-poster"],
      chorus: ["centered-hero", "stacked-poster"],
      bridge: ["centered-hero"],
      tag: ["centered-hero"]
    }
  }),
  makePack({
    id: "v2-rgb-scanline-verse",
    name: "RGB Scanline Stretch",
    category: "V2 · Kinetic & Glitch",
    description: "Balok scanline RGB horizontal meregang sebelum mengunci ke teks bersih (RGB burst-only 16 px).",
    previewAccent: "#38bdf8",
    defaultBpm: 126,
    typography: {
      fontFamily: "Montserrat",
      secondaryFontFamily: "Space Grotesk",
      fontWeight: 700,
      heroFontWeight: 800,
      fontSize: 88,
      heroScale: 1.18,
      scaleX: 1,
      scaleY: 1,
      letterSpacing: 10,
      lineHeight: 1.22,
      uppercase: true,
      italicHero: false,
      color: "#f8f8f8",
      accentColor: "#ffffff",
      secondaryColor: "#bae6fd",
      strokeWidth: 0,
      strokeColor: "#000000"
    },
    animation: {
      entranceType: "rgb-scanline-stretch",
      unit: "line",
      easing: "snappy-pop",
      staggerOrder: "simultaneous",
      staggerSec: 0.04,
      animDurationSec: 0.5
    },
    effects: {
      glowIntensity: 12,
      glowColor: "#e0f2fe",
      rgbSplit: 16,
      rgbSplitBurstOnly: true
    },
    idle: { type: "none", intensity: 0 },
    sectionLayouts: {
      verse: ["centered-hero", "editorial-left"],
      prechorus: ["centered-hero"],
      chorus: ["centered-hero"],
      bridge: ["centered-hero"],
      tag: ["centered-hero"]
    }
  }),
  makePack({
    id: "v2-slitscan-waterfall-rgb",
    name: "Slit-Scan Waterfall RGB",
    category: "V2 · Kinetic & Glitch",
    description: "Tirai kolom slit-scan vertikal dengan burst RGB 20 px yang langsung terkunci bersih saat hold.",
    previewAccent: "#00e5ff",
    defaultBpm: 130,
    typography: {
      fontFamily: "Space Grotesk",
      secondaryFontFamily: "Montserrat",
      fontWeight: 700,
      heroFontWeight: 800,
      fontSize: 118,
      heroScale: 1.28,
      scaleX: 1.02,
      scaleY: 1,
      letterSpacing: 5,
      lineHeight: 1.12,
      uppercase: true,
      italicHero: false,
      color: "#f8f8f8",
      accentColor: "#ffffff",
      secondaryColor: "#bae6fd",
      strokeWidth: 0,
      strokeColor: "#000000"
    },
    animation: {
      entranceType: "slit-scan-waterfall",
      unit: "line",
      easing: "expo-out",
      cubicBezier: [0.175, 1.401, 0.0, 0.917],
      staggerOrder: "simultaneous",
      staggerSec: 0.04,
      animDurationSec: 0.43
    },
    effects: {
      glowIntensity: 11,
      glowColor: "#bae6fd",
      rgbSplit: 20,
      rgbSplitBurstOnly: true
    },
    idle: { type: "none", intensity: 0 },
    sectionLayouts: {
      verse: ["centered-hero"],
      prechorus: ["centered-hero"],
      chorus: ["centered-hero", "anchor-swap"],
      bridge: ["centered-hero"],
      tag: ["centered-hero"]
    }
  }),
  makePack({
    id: "v2-cel-twos-swoosh",
    name: "Cel 15fps Swoosh Gold",
    category: "V2 · Kinetic & Glitch",
    description: "Animasi 'on twos' 15 fps ala cel-animation dengan warna emas-putih dan RGB diagonal.",
    previewAccent: "#facc15",
    defaultBpm: 130,
    typography: {
      fontFamily: "Archivo Black",
      secondaryFontFamily: "Montserrat",
      fontWeight: 900,
      heroFontWeight: 900,
      fontSize: 102,
      heroScale: 1.22,
      scaleX: 1.06,
      scaleY: 0.96,
      letterSpacing: 3,
      lineHeight: 1.16,
      uppercase: true,
      italicHero: false,
      color: "#facc15",
      accentColor: "#ffffff",
      secondaryColor: "#60a5fa",
      strokeWidth: 0,
      strokeColor: "#000000"
    },
    animation: {
      entranceType: "cel-swoosh-type",
      unit: "char",
      easing: "expo-out",
      posterizeFps: 15,
      staggerOrder: "forward",
      staggerSec: 0.067,
      animDurationSec: 0.25
    },
    effects: {
      rgbSplit: 10,
      rgbSplitY: -8,
      shadowBlur: 20,
      shadowOpacity: 0.55
    },
    idle: { type: "none", intensity: 0 },
    sectionLayouts: {
      verse: ["centered-hero"],
      prechorus: ["centered-hero"],
      chorus: ["centered-hero", "stacked-poster"],
      bridge: ["centered-hero"],
      tag: ["centered-hero"]
    }
  }),
  makePack({
    id: "v2-echo-twinkle-diag-rgb",
    name: "Echo Twinkle Diagonal RGB",
    category: "V2 · Kinetic & Glitch",
    description: "Echo outline vertikal berkedip acak per baris dengan chromatic split diagonal persisten (12, -9 px).",
    previewAccent: "#e2e8f0",
    defaultBpm: 128,
    typography: {
      fontFamily: "Montserrat",
      secondaryFontFamily: "Montserrat",
      fontWeight: 800,
      heroFontWeight: 900,
      fontSize: 100,
      heroScale: 1.18,
      scaleX: 1.04,
      scaleY: 0.98,
      letterSpacing: 4,
      lineHeight: 1.2,
      uppercase: true,
      italicHero: false,
      color: "#f8f8f8",
      accentColor: "#facc15",
      secondaryColor: "#cbd5e1",
      strokeWidth: 2,
      strokeColor: "#e2e8f0"
    },
    animation: {
      entranceType: "blur-rise",
      unit: "line",
      easing: "expo-out",
      staggerOrder: "simultaneous",
      staggerSec: 0.04,
      animDurationSec: 0.38
    },
    effects: {
      glowIntensity: 6,
      glowColor: "#e2e8f0",
      rgbSplit: 12,
      rgbSplitY: -9,
      echoCount: 2,
      echoMode: "vertical",
      echoTwinkle: 0.85,
      shadowBlur: 24,
      shadowOpacity: 0.58
    },
    idle: { type: "slow-push", intensity: 0.3 },
    sectionLayouts: {
      verse: ["echo-stack", "centered-hero"],
      prechorus: ["echo-stack"],
      chorus: ["echo-stack"],
      bridge: ["echo-stack"],
      tag: ["centered-hero"]
    }
  }),

  // ── V2 · Grunge & Poster (4) ──────────────────────────────────────────────
  makePack({
    id: "v2-grunge-purple-boil",
    name: "Grunge Stroke Boil",
    category: "V2 · Grunge & Poster",
    description: "Tipografi lebar ekstra tebal ber-stroke ungu #480848, wipe cepat dengan texture boil statis.",
    previewAccent: "#9333ea",
    defaultBpm: 128,
    typography: {
      fontFamily: "Archivo Black",
      secondaryFontFamily: "Archivo Black",
      fontWeight: 900,
      heroFontWeight: 900,
      fontSize: 100,
      heroScale: 1.18,
      scaleX: 1.1,
      scaleY: 0.94,
      letterSpacing: 3,
      lineHeight: 1.11,
      uppercase: true,
      italicHero: false,
      color: "#f8f8f8",
      accentColor: "#f5d0fe",
      secondaryColor: "#e9d5ff",
      strokeWidth: 7,
      strokeColor: "#480848"
    },
    animation: {
      entranceType: "turbulent-morph",
      unit: "line",
      easing: "snappy-pop",
      cubicBezier: [0.289, 0.4, 0.243, 0.952],
      staggerOrder: "simultaneous",
      staggerSec: 0.04,
      animDurationSec: 0.37
    },
    effects: {
      grungeBoil: 0.72
    },
    idle: { type: "none", intensity: 0 },
    sectionLayouts: {
      verse: ["stacked-poster", "centered-hero"],
      prechorus: ["stacked-poster"],
      chorus: ["stacked-poster"],
      bridge: ["stacked-poster"],
      tag: ["centered-hero"]
    }
  }),
  makePack({
    id: "v2-grunge-outline-purple",
    name: "Grunge Hollow Outline",
    category: "V2 · Grunge & Poster",
    description: "Versi hollow outline ber-stroke ungu tua dengan tekstur boil tipis tanpa glow dan hold statis.",
    previewAccent: "#a855f7",
    defaultBpm: 128,
    typography: {
      fontFamily: "Archivo Black",
      secondaryFontFamily: "Montserrat",
      fontWeight: 700,
      heroFontWeight: 800,
      fontSize: 104,
      heroScale: 1.16,
      scaleX: 1.04,
      scaleY: 0.98,
      letterSpacing: 4,
      lineHeight: 1.16,
      uppercase: true,
      italicHero: false,
      color: "#f8f8f8",
      accentColor: "#e9d5ff",
      secondaryColor: "#d8b4fe",
      strokeWidth: 4,
      strokeColor: "#480848"
    },
    animation: {
      entranceType: "word-fade-clean",
      unit: "line",
      easing: "snappy-pop",
      staggerOrder: "simultaneous",
      staggerSec: 0.05,
      animDurationSec: 0.35
    },
    effects: {
      hollowOutline: true,
      grungeBoil: 0.45
    },
    idle: { type: "none", intensity: 0 },
    sectionLayouts: {
      verse: ["centered-hero"],
      prechorus: ["centered-hero"],
      chorus: ["centered-hero"],
      bridge: ["centered-hero"],
      tag: ["centered-hero"]
    }
  }),
  makePack({
    id: "v2-magenta-repeat-wall",
    name: "Magenta 7-Row Repeat Wall",
    category: "V2 · Grunge & Poster",
    description: "Teks putih stroke ungu yang meledak menjadi dinding repetisi 7 baris magenta neon #f80878.",
    previewAccent: "#f80878",
    defaultBpm: 130,
    typography: {
      fontFamily: "Archivo Black",
      secondaryFontFamily: "Archivo Black",
      fontWeight: 900,
      heroFontWeight: 900,
      fontSize: 96,
      heroScale: 1.1,
      scaleX: 1.08,
      scaleY: 0.94,
      letterSpacing: 3,
      lineHeight: 1.05,
      uppercase: true,
      italicHero: false,
      color: "#f8f8f8",
      accentColor: "#f80878",
      secondaryColor: "#f472b6",
      strokeWidth: 5,
      strokeColor: "#480848"
    },
    animation: {
      entranceType: "pop-slam",
      unit: "line",
      easing: "snappy-pop",
      staggerOrder: "simultaneous",
      staggerSec: 0.04,
      animDurationSec: 0.34
    },
    effects: {
      repeatWallRows: 7,
      repeatWallColor: "#f80878",
      grungeBoil: 0.4
    },
    idle: { type: "none", intensity: 0 },
    sectionLayouts: {
      verse: ["stacked-poster"],
      prechorus: ["stacked-poster"],
      chorus: ["centered-hero", "stacked-poster"],
      bridge: ["centered-hero"],
      tag: ["centered-hero"]
    }
  }),
  makePack({
    id: "v2-double-outline-vamp",
    name: "Double Outline Ember Vamp",
    category: "V2 · Grunge & Poster",
    description: "Pure hollow double-stroke outline italic sepanjang klip dengan flicker rim oranye dan shadow.",
    previewAccent: "#fb923c",
    defaultBpm: 128,
    typography: {
      fontFamily: "Archivo Black",
      secondaryFontFamily: "Montserrat",
      fontWeight: 800,
      heroFontWeight: 900,
      fontSize: 108,
      heroScale: 1.18,
      scaleX: 1.08,
      scaleY: 0.96,
      letterSpacing: 8,
      lineHeight: 1.18,
      uppercase: true,
      italicHero: true,
      color: "#ffffff",
      accentColor: "#fb923c",
      secondaryColor: "#fdba74",
      strokeWidth: 3,
      strokeColor: "#ffffff"
    },
    animation: {
      entranceType: "word-fade-clean",
      unit: "word",
      easing: "smooth-cinema",
      staggerOrder: "forward",
      staggerSec: 0.12,
      animDurationSec: 0.4
    },
    effects: {
      hollowOutline: true,
      doubleOutline: true,
      glowIntensity: 7,
      glowColor: "#fb923c",
      shadowBlur: 20,
      shadowOpacity: 0.6
    },
    idle: { type: "slow-push", intensity: 0.25 },
    sectionLayouts: {
      verse: ["centered-hero"],
      prechorus: ["centered-hero"],
      chorus: ["centered-hero"],
      bridge: ["centered-hero"],
      tag: ["centered-hero"]
    }
  }),

  // ── V2 · Editorial & Serif (6) ────────────────────────────────────────────
  makePack({
    id: "v2-stepped-serif-shadow",
    name: "Stepped Roman Serif",
    category: "V2 · Editorial & Serif",
    description: "Serif klasik tinggi menjorok tangga, fade lembut tanpa glow, shadow halus, dan slow-push.",
    previewAccent: "#e2e8f0",
    defaultBpm: 68,
    typography: {
      fontFamily: "Cinzel",
      secondaryFontFamily: "Cormorant Garamond",
      fontWeight: 400,
      heroFontWeight: 600,
      fontSize: 104,
      heroScale: 1.18,
      scaleX: 1,
      scaleY: 1,
      letterSpacing: 6,
      lineHeight: 1.3,
      uppercase: true,
      italicHero: false,
      color: "#f8f8f8",
      accentColor: "#ffffff",
      secondaryColor: "#e2e8f0",
      strokeWidth: 0,
      strokeColor: "#000000"
    },
    animation: {
      entranceType: "cross-dissolve",
      unit: "word",
      easing: "smooth-cinema",
      cubicBezier: [0.365, 0.483, 0.301, 0.599],
      staggerOrder: "forward",
      staggerSec: 0.133,
      animDurationSec: 0.68
    },
    effects: {
      shadowBlur: 30,
      shadowOpacity: 0.58
    },
    idle: { type: "slow-push", intensity: 0.32 },
    sectionLayouts: {
      verse: ["stepped-serif"],
      prechorus: ["stepped-serif"],
      chorus: ["stepped-serif", "centered-hero"],
      bridge: ["stepped-serif"],
      tag: ["centered-hero"]
    }
  }),
  makePack({
    id: "v2-serif-god-rays",
    name: "Serif Volumetric God Rays",
    category: "V2 · Editorial & Serif",
    description: "Roman serif berjarak lega dengan sorotan volumetric god rays penuh berputar halus di belakang.",
    previewAccent: "#fef3c7",
    defaultBpm: 68,
    typography: {
      fontFamily: "Cinzel",
      secondaryFontFamily: "Cormorant Garamond",
      fontWeight: 400,
      heroFontWeight: 600,
      fontSize: 128,
      heroScale: 1.2,
      scaleX: 1,
      scaleY: 1,
      letterSpacing: 14,
      lineHeight: 1.25,
      uppercase: true,
      italicHero: false,
      color: "#f8f8f8",
      accentColor: "#fef3c7",
      secondaryColor: "#ffffff",
      strokeWidth: 0,
      strokeColor: "#000000"
    },
    animation: {
      entranceType: "cross-dissolve",
      unit: "line",
      easing: "smooth-cinema",
      staggerOrder: "simultaneous",
      staggerSec: 0.08,
      animDurationSec: 0.85
    },
    effects: {
      glowIntensity: 18,
      glowColor: "#ffffff",
      lightRays: 0.95
    },
    idle: { type: "slow-breathe", intensity: 0.25 },
    sectionLayouts: {
      verse: ["centered-hero"],
      prechorus: ["centered-hero"],
      chorus: ["centered-hero"],
      bridge: ["centered-hero"],
      tag: ["centered-hero"]
    }
  }),
  makePack({
    id: "v2-serif-rack-focus",
    name: "Serif Random Rack-Focus",
    category: "V2 · Editorial & Serif",
    description: "Rack-focus Gaussian blur acak per huruf (13–18 px → 0 px) lembut 700 ms dengan slow-push.",
    previewAccent: "#f1f5f9",
    defaultBpm: 68,
    typography: {
      fontFamily: "Cinzel",
      secondaryFontFamily: "Playfair Display",
      fontWeight: 500,
      heroFontWeight: 600,
      fontSize: 112,
      heroScale: 1.22,
      scaleX: 1,
      scaleY: 1,
      letterSpacing: 7,
      lineHeight: 1.22,
      uppercase: true,
      italicHero: false,
      color: "#f8f8f8",
      accentColor: "#ffffff",
      secondaryColor: "#e2e8f0",
      strokeWidth: 0,
      strokeColor: "#000000"
    },
    animation: {
      entranceType: "char-rack-focus",
      unit: "char",
      easing: "smooth-cinema",
      staggerOrder: "random",
      staggerSec: 0.042,
      animDurationSec: 0.7
    },
    effects: {
      glowIntensity: 7,
      glowColor: "#ffffff",
      shadowBlur: 24,
      shadowOpacity: 0.48
    },
    idle: { type: "slow-push", intensity: 0.3 },
    sectionLayouts: {
      verse: ["centered-hero"],
      prechorus: ["centered-hero"],
      chorus: ["centered-hero", "stepped-serif"],
      bridge: ["centered-hero"],
      tag: ["centered-hero"]
    }
  }),
  makePack({
    id: "v2-italic-blur-trackexpand",
    name: "Italic Fast Blur Expand",
    category: "V2 · Editorial & Serif",
    description: "Sans miring tajam dengan rack-focus acak cepat 300 ms, shadow hitam pekat, dan tracking expand.",
    previewAccent: "#e2e8f0",
    defaultBpm: 126,
    typography: {
      fontFamily: "Montserrat",
      secondaryFontFamily: "Montserrat",
      fontWeight: 700,
      heroFontWeight: 800,
      fontSize: 98,
      heroScale: 1.18,
      scaleX: 1.06,
      scaleY: 0.96,
      letterSpacing: 8,
      lineHeight: 1.27,
      uppercase: true,
      italicHero: true,
      color: "#f8f8f8",
      accentColor: "#ffffff",
      secondaryColor: "#cbd5e1",
      strokeWidth: 0,
      strokeColor: "#000000"
    },
    animation: {
      entranceType: "char-rack-focus",
      unit: "char",
      easing: "snappy-pop",
      staggerOrder: "random",
      staggerSec: 0.033,
      animDurationSec: 0.3
    },
    effects: {
      shadowBlur: 32,
      shadowOpacity: 0.68
    },
    idle: { type: "tracking-expand", intensity: 0.35 },
    sectionLayouts: {
      verse: ["centered-hero"],
      prechorus: ["centered-hero"],
      chorus: ["centered-hero"],
      bridge: ["centered-hero"],
      tag: ["centered-hero"]
    }
  }),
  makePack({
    id: "v2-gold-outline-wave",
    name: "Gold Outline Wave RGB",
    category: "V2 · Editorial & Serif",
    description: "Gelombang huruf kuning emas dari outline ke solid fill dengan RGB split diagonal (9, -9 px).",
    previewAccent: "#facc15",
    defaultBpm: 130,
    typography: {
      fontFamily: "Montserrat",
      secondaryFontFamily: "Archivo Black",
      fontWeight: 800,
      heroFontWeight: 900,
      fontSize: 112,
      heroScale: 1.2,
      scaleX: 1.04,
      scaleY: 0.98,
      letterSpacing: 4,
      lineHeight: 1.18,
      uppercase: true,
      italicHero: false,
      color: "#facc15",
      accentColor: "#fef08a",
      secondaryColor: "#eab308",
      strokeWidth: 3,
      strokeColor: "#facc15"
    },
    animation: {
      entranceType: "outline-wave-fill",
      unit: "char",
      easing: "expo-out",
      staggerOrder: "forward",
      staggerSec: 0.083,
      animDurationSec: 0.28
    },
    effects: {
      glowColor: "#facc15",
      rgbSplit: 9,
      rgbSplitY: -9,
      shadowBlur: 20,
      shadowOpacity: 0.55
    },
    idle: { type: "none", intensity: 0 },
    sectionLayouts: {
      verse: ["centered-hero"],
      prechorus: ["centered-hero"],
      chorus: ["centered-hero"],
      bridge: ["centered-hero"],
      tag: ["centered-hero"]
    }
  }),
  makePack({
    id: "v2-gold-mixed-outline",
    name: "Gold Mixed Solid + Outline",
    category: "V2 · Editorial & Serif",
    description: "Kontras baris solid dan hollow outline kuning emas dengan reveal huruf acak dan tracking expand.",
    previewAccent: "#eab308",
    defaultBpm: 128,
    typography: {
      fontFamily: "Montserrat",
      secondaryFontFamily: "Archivo Black",
      fontWeight: 800,
      heroFontWeight: 900,
      fontSize: 102,
      heroScale: 1.16,
      scaleX: 1.04,
      scaleY: 0.98,
      letterSpacing: 10,
      lineHeight: 1.2,
      uppercase: true,
      italicHero: false,
      color: "#eab308",
      accentColor: "#fef08a",
      secondaryColor: "#facc15",
      strokeWidth: 3,
      strokeColor: "#eab308"
    },
    animation: {
      entranceType: "word-fade-clean",
      unit: "char",
      easing: "expo-out",
      staggerOrder: "random",
      staggerSec: 0.05,
      animDurationSec: 0.25
    },
    effects: {
      mixedOutline: true,
      shadowBlur: 22,
      shadowOpacity: 0.55
    },
    idle: { type: "tracking-expand", intensity: 0.3 },
    sectionLayouts: {
      verse: ["centered-hero"],
      prechorus: ["centered-hero"],
      chorus: ["centered-hero"],
      bridge: ["centered-hero"],
      tag: ["centered-hero"]
    }
  }),

  // ── V2 · Ad-Lib & Hit Special Effects (5) ─────────────────────────────────
  makePack({
    id: "v2-hit-inverted-strobe",
    name: "Inverted Box Strobe Hit",
    category: "V2 · Ad-Lib & Hit",
    description: "Efek hentakan Tag/Ending: kotak putih menyala periodik dengan teks hitam kontras terbalik.",
    previewAccent: "#ffffff",
    defaultBpm: 132,
    typography: {
      fontFamily: "Bebas Neue",
      secondaryFontFamily: "Anton",
      fontWeight: 700,
      heroFontWeight: 700,
      fontSize: 172,
      heroScale: 1.14,
      scaleX: 0.94,
      scaleY: 1.08,
      letterSpacing: 4,
      lineHeight: 1.02,
      uppercase: true,
      italicHero: false,
      color: "#e2e8f0",
      accentColor: "#ffffff",
      secondaryColor: "#0f172a",
      strokeWidth: 0,
      strokeColor: "#000000"
    },
    animation: {
      entranceType: "inverted-box-strobe",
      unit: "line",
      easing: "snappy-pop",
      staggerOrder: "simultaneous",
      staggerSec: 0.04,
      animDurationSec: 0.15
    },
    effects: {},
    idle: { type: "none", intensity: 0 },
    sectionLayouts: {
      verse: ["centered-hero"],
      prechorus: ["centered-hero"],
      chorus: ["centered-hero"],
      bridge: ["centered-hero"],
      tag: ["centered-hero"]
    }
  }),
  makePack({
    id: "v2-hit-saber-outline",
    name: "Neon Outline Beam Hit",
    category: "V2 · Ad-Lib & Hit",
    description: "Efek ad-lib outline neon menyala dengan bilah cahaya horizontal & kilatan partikel energi.",
    previewAccent: "#facc15",
    defaultBpm: 120,
    typography: {
      fontFamily: "Anton",
      secondaryFontFamily: "Anton",
      fontWeight: 900,
      heroFontWeight: 900,
      fontSize: 196,
      heroScale: 1.1,
      scaleX: 0.92,
      scaleY: 1.12,
      letterSpacing: 8,
      lineHeight: 1.0,
      uppercase: true,
      italicHero: false,
      color: "#ffffff",
      accentColor: "#facc15",
      secondaryColor: "#f472b6",
      strokeWidth: 4,
      strokeColor: "#ffffff"
    },
    animation: {
      entranceType: "saber-particle-outline",
      unit: "line",
      easing: "expo-out",
      staggerOrder: "simultaneous",
      staggerSec: 0.04,
      animDurationSec: 0.25
    },
    effects: {
      hollowOutline: true,
      glowIntensity: 17,
      glowColor: "#facc15",
      accentSparks: 0.85
    },
    idle: { type: "none", intensity: 0 },
    sectionLayouts: {
      verse: ["centered-hero"],
      prechorus: ["centered-hero"],
      chorus: ["centered-hero"],
      bridge: ["centered-hero"],
      tag: ["centered-hero"]
    }
  }),
  makePack({
    id: "v2-hit-diamond-wireframe",
    name: "Wireframe Echo Ring Hit",
    category: "V2 · Ad-Lib & Hit",
    description: "Hentakan pendek 0.6s: huruf wireframe outline mengembang jadi cincin echo simetris + RGB tipis.",
    previewAccent: "#38bdf8",
    defaultBpm: 132,
    typography: {
      fontFamily: "Montserrat",
      secondaryFontFamily: "Space Grotesk",
      fontWeight: 800,
      heroFontWeight: 900,
      fontSize: 152,
      heroScale: 1.1,
      scaleX: 1.04,
      scaleY: 1,
      letterSpacing: 12,
      lineHeight: 1.08,
      uppercase: true,
      italicHero: false,
      color: "#e2e8f0",
      accentColor: "#38bdf8",
      secondaryColor: "#f472b6",
      strokeWidth: 3,
      strokeColor: "#e2e8f0"
    },
    animation: {
      entranceType: "diamond-wire-ring",
      unit: "line",
      easing: "expo-out",
      staggerOrder: "simultaneous",
      staggerSec: 0.04,
      animDurationSec: 0.6
    },
    effects: {
      hollowOutline: true,
      glowIntensity: 10,
      glowColor: "#38bdf8",
      rgbSplit: 6,
      rgbSplitBurstOnly: true
    },
    idle: { type: "none", intensity: 0 },
    sectionLayouts: {
      verse: ["centered-hero"],
      prechorus: ["centered-hero"],
      chorus: ["centered-hero"],
      bridge: ["centered-hero"],
      tag: ["centered-hero"]
    }
  }),
  makePack({
    id: "v2-hit-hero-gradient-pulse",
    name: "Giant Gradient Pulse Hero",
    category: "V2 · Ad-Lib & Hit",
    description: "Overlay kata raksasa dengan sapuan gradien sunset hangat dan kedip stepped 15 fps.",
    previewAccent: "#f89858",
    defaultBpm: 118,
    typography: {
      fontFamily: "Montserrat",
      secondaryFontFamily: "Archivo Black",
      fontWeight: 900,
      heroFontWeight: 900,
      fontSize: 210,
      heroScale: 1.08,
      scaleX: 1.02,
      scaleY: 1,
      letterSpacing: 10,
      lineHeight: 1.02,
      uppercase: true,
      italicHero: false,
      color: "#f8d8c8",
      accentColor: "#f89858",
      secondaryColor: "#f89858",
      strokeWidth: 0,
      strokeColor: "#000000"
    },
    animation: {
      entranceType: "word-fade-clean",
      unit: "char",
      easing: "smooth-cinema",
      posterizeFps: 15,
      staggerOrder: "simultaneous",
      staggerSec: 0.04,
      animDurationSec: 0.36
    },
    effects: {
      glowIntensity: 18,
      glowColor: "#f8b888",
      gradientSweep: 0.9,
      colorBreath: true
    },
    idle: { type: "none", intensity: 0 },
    sectionLayouts: {
      verse: ["centered-hero"],
      prechorus: ["centered-hero"],
      chorus: ["centered-hero"],
      bridge: ["centered-hero"],
      tag: ["centered-hero"]
    }
  }),
  makePack({
    id: "v2-hit-z-tunnel-zoom",
    name: "3D Z-Tunnel Glitch Hit",
    category: "V2 · Ad-Lib & Hit",
    description: "Transisi vokal Bridge: teks meluncur keluar dari terowongan Z disertai RGB glitch burst 16 px.",
    previewAccent: "#38bdf8",
    defaultBpm: 126,
    typography: {
      fontFamily: "Montserrat",
      secondaryFontFamily: "Space Grotesk",
      fontWeight: 800,
      heroFontWeight: 900,
      fontSize: 196,
      heroScale: 1.12,
      scaleX: 1,
      scaleY: 1,
      letterSpacing: 8,
      lineHeight: 1.02,
      uppercase: true,
      italicHero: false,
      color: "#ffffff",
      accentColor: "#bae6fd",
      secondaryColor: "#38bdf8",
      strokeWidth: 0,
      strokeColor: "#000000"
    },
    animation: {
      entranceType: "z-tunnel-zoom",
      unit: "line",
      easing: "expo-out",
      staggerOrder: "simultaneous",
      staggerSec: 0.04,
      animDurationSec: 0.55
    },
    effects: {
      glowIntensity: 13,
      glowColor: "#bae6fd",
      rgbSplit: 16,
      rgbSplitBurstOnly: true,
      motionBlur: 0.45
    },
    idle: { type: "none", intensity: 0 },
    sectionLayouts: {
      verse: ["centered-hero"],
      prechorus: ["centered-hero"],
      chorus: ["centered-hero"],
      bridge: ["centered-hero"],
      tag: ["centered-hero"]
    }
  })
];
