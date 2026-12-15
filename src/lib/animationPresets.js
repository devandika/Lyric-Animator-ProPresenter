import { animate, cubicBezier } from "motion/react";

/**
 * Curated After Effects + Enchanted Media + animate-text Skill Presets (48 total)
 * Categories: 'worship' | 'enchanted' | 'per-character' | 'per-word' | 'per-line' | 'whole'
 */
export const ANIMATION_CATEGORIES = [
  { id: "worship", label: "⭐ Favorit Ibadah" },
  { id: "vanoworship", label: "🎥 VanoWorship Studio (20 Curated)" },
  { id: "enchanted", label: "🎞️ Enchanted Media (20 Essential)" },
  { id: "per-character", label: "✨ Per-Huruf (Letter Reveals)" },
  { id: "per-word", label: "💬 Per-Kata (Word Kinetic)" },
  { id: "per-line", label: "📏 Per-Baris (Line Reveals)" },
  { id: "whole", label: "🎬 Satu Slide Utuh (Whole Phrase)" }
];

export const ANIMATION_PRESETS = {
  // === 1. Original Worship Favorites ===
  "cinematic-blur": {
    id: "cinematic-blur",
    category: "worship",
    name: "Cinematic Blur & Rise (Penyembahan / Slow)",
    target: "per-character",
    enter: {
      durationMs: 700,
      staggerMs: 16,
      easing: [0.16, 1, 0.3, 1],
      from: { opacity: 1, x: 0, y: 28, scale: 0.98, blur: 16 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 420,
      staggerMs: 8,
      easing: [0.45, 0, 0.88, 0.18],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: -28, scale: 0.98, blur: 12 }
    }
  },
  "smooth-fade-slide": {
    id: "smooth-fade-slide",
    category: "worship",
    name: "Smooth Slide Up (Modern Clean)",
    target: "per-word",
    enter: {
      durationMs: 600,
      staggerMs: 24,
      easing: [0.25, 1, 0.5, 1],
      from: { opacity: 1, x: 0, y: 38, scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 380,
      staggerMs: 12,
      easing: [0.42, 0, 0.88, 0.18],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: -34, scale: 1, blur: 0 }
    }
  },
  "dynamic-pop": {
    id: "dynamic-pop",
    category: "worship",
    name: "Dynamic Pop & Bounce (Praise / Fast)",
    target: "per-word",
    enter: {
      durationMs: 650,
      staggerMs: 30,
      easing: [0.34, 1.56, 0.64, 1],
      from: { opacity: 1, x: 0, y: 20, scale: 0, blur: 6 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 360,
      staggerMs: 12,
      easing: [0.36, 0, 0.66, -0.56],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: -22, scale: 0, blur: 4 }
    }
  },
  "cinematic-fade": {
    id: "cinematic-fade",
    category: "worship",
    name: "Ethereal Dissolve (Pure Elegant Fade)",
    target: "per-word",
    allowOpacityFade: true,
    enter: {
      durationMs: 800,
      staggerMs: 20,
      easing: [0.22, 1, 0.36, 1],
      from: { opacity: 0, x: 0, y: 8, scale: 0.96, blur: 20 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 500,
      staggerMs: 10,
      easing: [0.42, 0, 0.85, 0.2],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 0, x: 0, y: -14, scale: 1.02, blur: 15 }
    }
  },

  // === 2. animate-text: Per-Character ===
  "soft-blur-in": {
    id: "soft-blur-in",
    category: "per-character",
    name: "Soft Blur (Apple Hero Reveal)",
    target: "per-character",
    enter: {
      durationMs: 900,
      staggerMs: 25,
      easing: [0.22, 1, 0.36, 1],
      from: { opacity: 1, x: 0, y: 16, scale: 1, blur: 12 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 600,
      staggerMs: 15,
      easing: [0.45, 0, 0.88, 0.18],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: -24, scale: 1, blur: 12 }
    }
  },
  "per-character-rise": {
    id: "per-character-rise",
    category: "per-character",
    name: "Per-Character Rise (Crisp tvOS)",
    target: "per-character",
    enter: {
      durationMs: 700,
      staggerMs: 24,
      easing: [0.2, 0.8, 0.2, 1],
      from: { opacity: 1, x: 0, y: 34, scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 420,
      staggerMs: 14,
      easing: [0.45, 0, 0.88, 0.18],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: -30, scale: 1, blur: 0 }
    }
  },
  "bottom-up-letters": {
    id: "bottom-up-letters",
    category: "per-character",
    name: "Bottom-Up Letters (Tangga Naik)",
    target: "per-character",
    enter: {
      durationMs: 400,
      staggerMs: 88,
      easing: [0.18, 1, 0.32, 1],
      from: { opacity: 1, x: 0, y: 40, scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 300,
      staggerMs: 28,
      easing: [0.45, 0, 0.88, 0.18],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: -34, scale: 1, blur: 0 }
    }
  },
  "top-down-letters": {
    id: "top-down-letters",
    category: "per-character",
    name: "Top-Down Letters (Tangga Turun)",
    target: "per-character",
    enter: {
      durationMs: 400,
      staggerMs: 88,
      easing: [0.18, 1, 0.32, 1],
      from: { opacity: 1, x: 0, y: -40, scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 300,
      staggerMs: 28,
      easing: [0.45, 0, 0.88, 0.18],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: 34, scale: 1, blur: 0 }
    }
  },
  "stagger-from-center": {
    id: "stagger-from-center",
    category: "per-character",
    name: "Stagger from Center (Dari Tengah)",
    target: "per-character",
    staggerMode: "center-out",
    enter: {
      durationMs: 620,
      staggerMs: 22,
      easing: [0.22, 1, 0.36, 1],
      from: { opacity: 1, x: 0, y: 12, scale: 0, blur: 3 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 420,
      staggerMs: 16,
      easing: [0.45, 0, 0.88, 0.18],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: -14, scale: 0, blur: 3 }
    }
  },
  "stagger-from-edges": {
    id: "stagger-from-edges",
    category: "per-character",
    name: "Stagger from Edges (Dari Sisi Luar)",
    target: "per-character",
    staggerMode: "edges-in",
    enter: {
      durationMs: 620,
      staggerMs: 22,
      easing: [0.22, 1, 0.36, 1],
      from: { opacity: 1, x: 0, y: 12, scale: 0, blur: 3 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 420,
      staggerMs: 16,
      easing: [0.45, 0, 0.88, 0.18],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: -14, scale: 0, blur: 3 }
    }
  },
  "typewriter": {
    id: "typewriter",
    category: "per-character",
    name: "Typewriter (Ketik Per Huruf)",
    target: "per-character",
    enter: {
      durationMs: 240,
      staggerMs: 46,
      stepped: true,
      easing: [0, 0, 1, 1],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 260,
      staggerMs: 10,
      stepped: true,
      easing: [0, 0, 1, 1],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    }
  },

  // === 3. animate-text: Per-Word ===
  "per-word-crossfade": {
    id: "per-word-crossfade",
    category: "per-word",
    name: "Per-Word Crossfade (Keynote Lembut)",
    target: "per-word",
    allowOpacityFade: true,
    enter: {
      durationMs: 700,
      staggerMs: 70,
      easing: [0.16, 1, 0.3, 1],
      from: { opacity: 0, x: 0, y: 8, scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 500,
      staggerMs: 40,
      easing: [0.42, 0, 0.88, 0.18],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 0, x: 0, y: -12, scale: 1, blur: 0 }
    }
  },
  "spring-scale-in": {
    id: "spring-scale-in",
    category: "per-word",
    name: "Spring Scale In (Pop Elastis)",
    target: "per-word",
    enter: {
      durationMs: 360,
      staggerMs: 95,
      easing: [0.34, 1.56, 0.64, 1],
      from: { opacity: 1, x: 0, y: 0, scale: 0, blur: 0 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 220,
      staggerMs: 80,
      easing: [0.45, 0, 0.88, 0.18],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: 0, scale: 0, blur: 0 }
    }
  },
  "blur-out-up": {
    id: "blur-out-up",
    category: "per-word",
    name: "Blur Out Up (Melayang Halus)",
    target: "per-word",
    enter: {
      durationMs: 560,
      staggerMs: 28,
      easing: [0.22, 1, 0.36, 1],
      from: { opacity: 1, x: 0, y: 38, scale: 1, blur: 6 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 480,
      staggerMs: 24,
      easing: [0.45, 0, 0.88, 0.18],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: -36, scale: 1, blur: 8 }
    }
  },
  "depth-parallax-words": {
    id: "depth-parallax-words",
    category: "per-word",
    name: "Depth Parallax Words (Kedalaman 3D)",
    target: "per-word",
    enter: {
      durationMs: 700,
      staggerMs: 70,
      easing: [0.22, 1, 0.36, 1],
      from: { opacity: 1, x: 0, y: 18, scale: 0, blur: 3 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 500,
      staggerMs: 45,
      easing: [0.45, 0, 0.88, 0.18],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: -16, scale: 0, blur: 2 }
    }
  },
  "shared-axis-y": {
    id: "shared-axis-y",
    category: "per-word",
    name: "Word Cut Staircase (Muncul Tegas Per Kata)",
    target: "per-word",
    enter: {
      durationMs: 180,
      staggerMs: 78,
      stepped: true,
      easing: [0, 0, 1, 1],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 140,
      staggerMs: 78,
      stepped: true,
      easing: [0, 0, 1, 1],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    }
  },
  "kinetic-center-build": {
    id: "kinetic-center-build",
    category: "per-word",
    name: "Kinetic Center Build (Geser Kanan ke Tengah)",
    target: "per-word",
    enter: {
      durationMs: 520,
      staggerMs: 48,
      easing: [0.2, 0.8, 0.2, 1],
      from: { opacity: 1, x: 44, y: 6, scale: 0.992, blur: 3.5 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 300,
      staggerMs: 16,
      easing: [0.42, 0, 0.88, 0.18],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: -44, y: -10, scale: 0.992, blur: 2.5 }
    }
  },
  "short-slide-right": {
    id: "short-slide-right",
    category: "per-word",
    name: "Short Slide Right (Geser Kiri + Kata Bertahap)",
    target: "per-word",
    customRenderer: "shared-slide-opacity-stage",
    enter: {
      durationMs: 520,
      staggerMs: 92,
      easing: [0.2, 0.8, 0.2, 1],
      from: { opacity: 1, x: -28, y: 0, scale: 1, blur: 1.2 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 320,
      staggerMs: 0,
      easing: [0.42, 0, 0.88, 0.18],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: 40, y: 0, scale: 1, blur: 1 }
    }
  },
  "short-slide-down": {
    id: "short-slide-down",
    category: "per-word",
    name: "Short Slide Down (Jatuh Lembut Dari Atas)",
    target: "per-word",
    enter: {
      durationMs: 520,
      staggerMs: 45,
      easing: [0.2, 0.8, 0.2, 1],
      from: { opacity: 1, x: 0, y: -36, scale: 0.992, blur: 2.4 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 320,
      staggerMs: 15,
      easing: [0.42, 0, 0.88, 0.18],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: 34, scale: 1, blur: 1.2 }
    }
  },

  // === 4. animate-text: Per-Line ===
  "mask-reveal-up": {
    id: "mask-reveal-up",
    category: "per-line",
    name: "Mask Reveal Up (Per Baris Terbuka ke Atas)",
    target: "per-line",
    enter: {
      durationMs: 760,
      staggerMs: 90,
      easing: [0.22, 1, 0.36, 1],
      from: { opacity: 1, x: 0, y: 44, scale: 1, blur: 5 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 520,
      staggerMs: 70,
      easing: [0.45, 0, 0.88, 0.18],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: -38, scale: 1, blur: 5 }
    }
  },
  "line-by-line-slide": {
    id: "line-by-line-slide",
    category: "per-line",
    name: "Line-by-Line Slide (Baris Geser Kiri ke Kanan)",
    target: "per-line",
    maskClip: "horizontal",
    enter: {
      durationMs: 900,
      staggerMs: 120,
      easing: [0.22, 1, 0.36, 1],
      from: { opacity: 1, x: "-108%", y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: "0%", y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 600,
      staggerMs: 80,
      easing: [0.45, 0, 0.88, 0.18],
      from: { opacity: 1, x: "0%", y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: "108%", y: 0, scale: 1, blur: 0 }
    }
  },

  // === 5. animate-text: Whole Phrase ===
  "focus-blur-resolve": {
    id: "focus-blur-resolve",
    category: "whole",
    name: "Focus Blur Resolve (Fokus Kamera Sinematik)",
    target: "whole",
    enter: {
      durationMs: 760,
      staggerMs: 0,
      easing: [0.22, 1, 0.36, 1],
      from: { opacity: 1, x: 0, y: 14, scale: 1.06, blur: 16 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 520,
      staggerMs: 0,
      easing: [0.45, 0, 0.88, 0.18],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: -16, scale: 0.94, blur: 14 }
    }
  },
  "shimmer-sweep": {
    id: "shimmer-sweep",
    category: "whole",
    name: "Shimmer Sweep (Sapuan Halus Kiri-Kanan)",
    target: "whole",
    enter: {
      durationMs: 850,
      staggerMs: 0,
      easing: [0.22, 1, 0.36, 1],
      from: { opacity: 1, x: -24, y: 0, scale: 1, blur: 6, clipPath: "inset(-12% 100% -12% -12%)" },
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0, clipPath: "inset(-12% -12% -12% -12%)" }
    },
    exit: {
      durationMs: 650,
      staggerMs: 0,
      easing: [0.45, 0, 0.88, 0.18],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0, clipPath: "inset(-12% -12% -12% -12%)" },
      to: { opacity: 1, x: 30, y: 0, scale: 1, blur: 6, clipPath: "inset(-12% -12% -12% 100%)" }
    }
  },
  "micro-scale-fade": {
    id: "micro-scale-fade",
    category: "whole",
    name: "Micro Scale Fade (Zoom Halus Minimalis)",
    target: "whole",
    enter: {
      durationMs: 600,
      staggerMs: 0,
      easing: [0.32, 0.72, 0, 1],
      from: { opacity: 1, x: 0, y: 0, scale: 0, blur: 0 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 400,
      staggerMs: 0,
      easing: [0.45, 0, 0.88, 0.18],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: 0, scale: 0, blur: 0 }
    }
  },
  "scale-down-fade": {
    id: "scale-down-fade",
    category: "whole",
    name: "Scale Down Fade (Turun Halus Elegan)",
    target: "whole",
    enter: {
      durationMs: 520,
      staggerMs: 0,
      easing: [0.22, 1, 0.36, 1],
      from: { opacity: 1, x: 0, y: -32, scale: 1.12, blur: 0 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 380,
      staggerMs: 0,
      easing: [0.45, 0, 0.88, 0.18],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: 28, scale: 0.92, blur: 0 }
    }
  },
  "fade-through": {
    id: "fade-through",
    category: "whole",
    name: "Fade Through (Transisi Material Halus)",
    target: "whole",
    allowOpacityFade: true,
    enter: {
      durationMs: 420,
      staggerMs: 0,
      easing: [0.2, 0, 0, 1],
      from: { opacity: 0, x: 0, y: 6, scale: 0.99, blur: 2 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 260,
      staggerMs: 0,
      easing: [0.4, 0, 1, 1],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 0, x: 0, y: -8, scale: 1, blur: 0 }
    }
  },
  "shared-axis-x": {
    id: "shared-axis-x",
    category: "whole",
    name: "Shared Axis X (Geser Horizontal)",
    target: "whole",
    maskClip: "horizontal",
    enter: {
      durationMs: 500,
      staggerMs: 0,
      easing: [0.2, 0, 0, 1],
      from: { opacity: 1, x: "108%", y: 0, scale: 0.98, blur: 0 },
      to: { opacity: 1, x: "0%", y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 360,
      staggerMs: 0,
      easing: [0.4, 0, 1, 1],
      from: { opacity: 1, x: "0%", y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: "-108%", y: 0, scale: 0.98, blur: 0 }
    }
  },
  "shared-axis-z": {
    id: "shared-axis-z",
    category: "whole",
    name: "Shared Axis Z (Zoom Kedalaman)",
    target: "whole",
    enter: {
      durationMs: 520,
      staggerMs: 0,
      easing: [0.2, 0, 0, 1],
      from: { opacity: 1, x: 0, y: 0, scale: 0, blur: 2 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 360,
      staggerMs: 0,
      easing: [0.4, 0, 1, 1],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: 0, scale: 0, blur: 1 }
    }
  },

  // === 6. Enchanted Media — 20 Essential Text Animations ===
  "enchanted-accordion": {
    id: "enchanted-accordion",
    category: "enchanted",
    name: "Accordion (Spasi Membuka Dari Tengah)",
    target: "per-character",
    staggerMode: "center-out",
    customRenderer: "enchanted-accordion",
    enter: {
      durationMs: 820,
      staggerMs: 18,
      easing: [0.16, 1, 0.3, 1],
      from: { opacity: 1, x: 0, y: 0, scaleX: 0, scaleY: 0.94, blur: 2 },
      to: { opacity: 1, x: 0, y: 0, scaleX: 1, scaleY: 1, blur: 0 }
    },
    exit: {
      durationMs: 460,
      staggerMs: 10,
      easing: [0.45, 0, 0.88, 0.18],
      from: { opacity: 1, x: 0, y: 0, scaleX: 1, scaleY: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: 0, scaleX: 0, scaleY: 0.94, blur: 2 }
    }
  },
  "enchanted-bounce": {
    id: "enchanted-bounce",
    category: "enchanted",
    name: "Bounce (Pantul Elastis Per-Huruf)",
    target: "per-character",
    enter: {
      durationMs: 760,
      staggerMs: 22,
      easing: [0.34, 1.56, 0.64, 1],
      from: { opacity: 1, x: 0, y: -54, scaleX: 0, scaleY: 0, blur: 0 },
      to: { opacity: 1, x: 0, y: 0, scaleX: 1, scaleY: 1, blur: 0 }
    },
    exit: {
      durationMs: 400,
      staggerMs: 12,
      easing: [0.36, 0, 0.66, -0.56],
      from: { opacity: 1, x: 0, y: 0, scaleX: 1, scaleY: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: 36, scaleX: 0, scaleY: 0, blur: 0 }
    }
  },
  "enchanted-boxed": {
    id: "enchanted-boxed",
    category: "enchanted",
    name: "Boxed (Kotak Sorot + Pop 3D)",
    target: "per-line",
    customRenderer: "enchanted-boxed",
    enter: {
      durationMs: 780,
      staggerMs: 90,
      easing: [0.22, 1, 0.36, 1],
      from: { opacity: 1, x: 0, y: 0, scale: 0.92, rotateY: 90, blur: 0 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, rotateY: 0, blur: 0 }
    },
    exit: {
      durationMs: 420,
      staggerMs: 60,
      easing: [0.45, 0, 0.88, 0.18],
      from: { opacity: 1, x: 0, y: 0, scale: 1, rotateY: 0, blur: 0 },
      to: { opacity: 1, x: 0, y: 0, scale: 0.92, rotateY: -90, blur: 0 }
    }
  },
  "enchanted-clock": {
    id: "enchanted-clock",
    category: "enchanted",
    name: "Clock (Sapuan Radial 360°)",
    target: "whole",
    customRenderer: "enchanted-clock",
    enter: {
      durationMs: 850,
      staggerMs: 0,
      easing: [0.22, 1, 0.36, 1],
      from: { opacity: 1, x: 0, y: 0, scale: 0.93, blur: 0 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 480,
      staggerMs: 0,
      easing: [0.45, 0, 0.88, 0.18],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: 0, scale: 0.94, blur: 0 }
    }
  },
  "enchanted-conveyor": {
    id: "enchanted-conveyor",
    category: "enchanted",
    name: "Conveyor (Naik Halus Dari Bawah)",
    target: "per-character",
    enter: {
      durationMs: 740,
      staggerMs: 24,
      easing: [0.22, 1, 0.36, 1],
      from: { opacity: 1, x: 0, y: 42, scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 440,
      staggerMs: 14,
      easing: [0.45, 0, 0.88, 0.18],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: -38, scale: 1, blur: 0 }
    }
  },
  "enchanted-elastic": {
    id: "enchanted-elastic",
    category: "enchanted",
    name: "Elastic (Karet Kenyal Acak)",
    target: "per-character",
    staggerMode: "random",
    enter: {
      durationMs: 820,
      staggerMs: 20,
      easing: [0.34, 1.56, 0.64, 1],
      from: { opacity: 1, x: 26, y: 0, scaleX: 0, scaleY: 1.4, blur: 0 },
      to: { opacity: 1, x: 0, y: 0, scaleX: 1, scaleY: 1, blur: 0 }
    },
    exit: {
      durationMs: 420,
      staggerMs: 12,
      easing: [0.45, 0, 0.88, 0.18],
      from: { opacity: 1, x: 0, y: 0, scaleX: 1, scaleY: 1, blur: 0 },
      to: { opacity: 1, x: -26, y: 0, scaleX: 0, scaleY: 1.32, blur: 0 }
    }
  },
  "enchanted-expand": {
    id: "enchanted-expand",
    category: "enchanted",
    name: "Expand (Spasi Huruf Melebar)",
    target: "per-character",
    customRenderer: "enchanted-expand",
    enter: {
      durationMs: 820,
      staggerMs: 20,
      easing: [0.16, 1, 0.3, 1],
      from: { opacity: 1, x: 0, y: 0, scaleX: 0, scaleY: 0.9, blur: 2 },
      to: { opacity: 1, x: 0, y: 0, scaleX: 1, scaleY: 1, blur: 0 }
    },
    exit: {
      durationMs: 460,
      staggerMs: 12,
      easing: [0.45, 0, 0.88, 0.18],
      from: { opacity: 1, x: 0, y: 0, scaleX: 1, scaleY: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: 0, scaleX: 0, scaleY: 0.9, blur: 2 }
    }
  },
  "enchanted-flicker": {
    id: "enchanted-flicker",
    category: "enchanted",
    name: "Flicker (Kedip Neon Acak)",
    target: "per-character",
    staggerMode: "random",
    customRenderer: "enchanted-flicker",
    enter: {
      durationMs: 760,
      staggerMs: 22,
      easing: [0.25, 0.1, 0.25, 1],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 440,
      staggerMs: 14,
      easing: [0.25, 0.1, 0.25, 1],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    }
  },
  "enchanted-flooded": {
    id: "enchanted-flooded",
    category: "enchanted",
    name: "Flooded (Isi Naik Seperti Air)",
    target: "per-line",
    customRenderer: "enchanted-flooded",
    enter: {
      durationMs: 840,
      staggerMs: 100,
      easing: [0.22, 1, 0.36, 1],
      from: { opacity: 1, x: 0, y: 12, scale: 0.98, blur: 0 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 460,
      staggerMs: 70,
      easing: [0.45, 0, 0.88, 0.18],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: -14, scale: 0.98, blur: 0 }
    }
  },
  "enchanted-hangman": {
    id: "enchanted-hangman",
    category: "enchanted",
    name: "Hangman (Acak Huruf Decode)",
    target: "per-character",
    customRenderer: "enchanted-hangman",
    enter: {
      durationMs: 880,
      staggerMs: 24,
      easing: [0.2, 0.8, 0.2, 1],
      from: { opacity: 1, x: 0, y: 6, scale: 0.78, blur: 0 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 420,
      staggerMs: 12,
      easing: [0.45, 0, 0.88, 0.18],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: -10, scale: 0.82, blur: 0 }
    }
  },
  "enchanted-interlock": {
    id: "enchanted-interlock",
    category: "enchanted",
    name: "Interlock (Ganjil-Genap Menyatu)",
    target: "per-character",
    maskClip: true,
    customRenderer: "enchanted-interlock",
    enter: {
      durationMs: 740,
      staggerMs: 16,
      easing: [0.22, 1, 0.36, 1],
      from: { opacity: 1, x: 0, y: "122%", scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: "0%", scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 420,
      staggerMs: 10,
      easing: [0.45, 0, 0.88, 0.18],
      from: { opacity: 1, x: 0, y: "0%", scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: "124%", scale: 1, blur: 0 }
    }
  },
  "enchanted-outline": {
    id: "enchanted-outline",
    category: "enchanted",
    name: "Outline (Garis Bingkai + Putar 3D)",
    target: "per-line",
    customRenderer: "enchanted-outline",
    enter: {
      durationMs: 860,
      staggerMs: 90,
      easing: [0.16, 1, 0.3, 1],
      from: { opacity: 1, x: 0, y: 0, scale: 0.96, rotateY: 90, blur: 0 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, rotateY: 0, blur: 0 }
    },
    exit: {
      durationMs: 460,
      staggerMs: 60,
      easing: [0.45, 0, 0.88, 0.18],
      from: { opacity: 1, x: 0, y: 0, scale: 1, rotateY: 0, blur: 0 },
      to: { opacity: 1, x: 0, y: 0, scale: 0.96, rotateY: -90, blur: 0 }
    }
  },
  "enchanted-peak-up": {
    id: "enchanted-peak-up",
    category: "enchanted",
    name: "Peak Up (Mengintip Miring Dari Bawah)",
    target: "per-character",
    enter: {
      durationMs: 760,
      staggerMs: 22,
      easing: [0.22, 1, 0.36, 1],
      from: { opacity: 1, x: 0, y: 40, scale: 1, rotate: 24, origin: "bottom left", blur: 0 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, rotate: 0, origin: "bottom left", blur: 0 }
    },
    exit: {
      durationMs: 420,
      staggerMs: 14,
      easing: [0.45, 0, 0.88, 0.18],
      from: { opacity: 1, x: 0, y: 0, scale: 1, rotate: 0, origin: "bottom left", blur: 0 },
      to: { opacity: 1, x: 0, y: 36, scale: 1, rotate: -18, origin: "bottom left", blur: 0 }
    }
  },
  "enchanted-radiate": {
    id: "enchanted-radiate",
    category: "enchanted",
    name: "Radiate (Memancar Dari Tengah)",
    target: "per-character",
    staggerMode: "center-out",
    enter: {
      durationMs: 780,
      staggerMs: 22,
      easing: [0.16, 1, 0.3, 1],
      from: { opacity: 1, x: 0, y: 0, scale: 0, blur: 6 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 440,
      staggerMs: 14,
      easing: [0.45, 0, 0.88, 0.18],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: 0, scale: 0, blur: 6 }
    }
  },
  "enchanted-repeat": {
    id: "enchanted-repeat",
    category: "enchanted",
    name: "Repeat (Bayangan Gema Menyatu)",
    target: "per-line",
    customRenderer: "enchanted-repeat",
    enter: {
      durationMs: 820,
      staggerMs: 90,
      easing: [0.22, 1, 0.36, 1],
      from: { opacity: 1, x: 0, y: 12, scale: 0.94, blur: 0 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 440,
      staggerMs: 60,
      easing: [0.45, 0, 0.88, 0.18],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: -16, scale: 0.94, blur: 0 }
    }
  },
  "enchanted-rolling": {
    id: "enchanted-rolling",
    category: "enchanted",
    name: "Rolling (Gulung Odometer Atas-Bawah)",
    target: "per-character",
    maskClip: true,
    staggerMode: "random",
    customRenderer: "enchanted-rolling",
    enter: {
      durationMs: 860,
      staggerMs: 24,
      easing: [0.16, 1, 0.3, 1],
      from: { opacity: 1, x: 0, y: "122%", scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: "0%", scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 460,
      staggerMs: 14,
      easing: [0.45, 0, 0.88, 0.18],
      from: { opacity: 1, x: 0, y: "0%", scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: "124%", scale: 1, blur: 0 }
    }
  },
  "enchanted-shuffle": {
    id: "enchanted-shuffle",
    category: "enchanted",
    name: "Shuffle (Acak Posisi Rapi)",
    target: "per-character",
    staggerMode: "random",
    customRenderer: "enchanted-shuffle",
    enter: {
      durationMs: 780,
      staggerMs: 18,
      easing: [0.22, 1, 0.36, 1],
      from: { opacity: 1, x: 36, y: 22, scale: 0, blur: 0 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 420,
      staggerMs: 12,
      easing: [0.45, 0, 0.88, 0.18],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: 36, y: 24, scale: 0, blur: 0 }
    }
  },
  "enchanted-sliced": {
    id: "enchanted-sliced",
    category: "enchanted",
    name: "Sliced (Belah Horizontal Menyatu)",
    target: "per-line",
    customRenderer: "enchanted-sliced",
    enter: {
      durationMs: 780,
      staggerMs: 90,
      easing: [0.16, 1, 0.3, 1],
      from: { opacity: 1, x: "108%", y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: "0%", y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 440,
      staggerMs: 60,
      easing: [0.45, 0, 0.88, 0.18],
      from: { opacity: 1, x: "0%", y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: "108%", y: 0, scale: 1, blur: 0 }
    }
  },
  "enchanted-springy": {
    id: "enchanted-springy",
    category: "enchanted",
    name: "Springy (Gelombang Pegas Ceria)",
    target: "per-character",
    enter: {
      durationMs: 820,
      staggerMs: 22,
      easing: [0.22, 1.48, 0.36, 1],
      from: { opacity: 1, x: 0, y: 46, scale: 0, rotate: -9, blur: 0 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, rotate: 0, blur: 0 }
    },
    exit: {
      durationMs: 420,
      staggerMs: 14,
      easing: [0.36, 0, 0.66, -0.56],
      from: { opacity: 1, x: 0, y: 0, scale: 1, rotate: 0, blur: 0 },
      to: { opacity: 1, x: 0, y: -32, scale: 0, rotate: 8, blur: 0 }
    }
  },
  "enchanted-uncover": {
    id: "enchanted-uncover",
    category: "enchanted",
    name: "Uncover (Tirai Sapu Kiri ke Kanan)",
    target: "per-line",
    customRenderer: "enchanted-uncover",
    enter: {
      durationMs: 820,
      staggerMs: 100,
      easing: [0.22, 1, 0.36, 1],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 460,
      staggerMs: 70,
      easing: [0.45, 0, 0.88, 0.18],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    }
  },

  // === VanoWorship Studio (20 Curated) ===
  // -- Cinematic & Worship (6) --
  "vano-optical-blur": {
    id: "vano-optical-blur",
    category: "vanoworship",
    durationScale: 2,
    name: "Optical Focus Blur (Vano)",
    target: "per-line",
    allowOpacityFade: true,
    staggerShare: 0.24,
    enter: {
      durationMs: 920,
      staggerMs: 70,
      easing: [0.16, 1, 0.3, 1],
      from: { opacity: 0, x: 0, y: 10, scale: 0.985, blur: 14 },
      extraKeyframes: [
        { offset: 0.55, opacity: 1, blur: 3.5 },
        { offset: 0.82, opacity: 1, blur: 1 }
      ],
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 520,
      staggerMs: 36,
      easing: [0.42, 0, 0.85, 0.2],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      extraKeyframes: [
        { offset: 0.45, opacity: 0.85, blur: 3.5 }
      ],
      to: { opacity: 0, x: 0, y: -10, scale: 1.015, blur: 12 }
    }
  },
  "vano-top-center-fade": {
    id: "vano-top-center-fade",
    category: "vanoworship",
    durationScale: 2,
    name: "Top Center Radial Fade (Vano)",
    target: "per-line",
    allowOpacityFade: true,
    staggerShare: 0.22,
    enter: {
      durationMs: 950,
      staggerMs: 65,
      easing: [0.23, 1, 0.32, 1],
      from: { opacity: 0, x: 0, y: 0, scale: 1, maskSpread: "0%" },
      extraKeyframes: [
        { offset: 0.22, opacity: 1 }
      ],
      to: { opacity: 1, x: 0, y: 0, scale: 1, maskSpread: "220%" }
    },
    exit: {
      durationMs: 480,
      staggerMs: 30,
      easing: [0.42, 0, 0.85, 0.2],
      from: { opacity: 1, x: 0, y: 0, scale: 1, maskSpread: "220%" },
      extraKeyframes: [
        { offset: 0.72, opacity: 0.85 }
      ],
      to: { opacity: 0, x: 0, y: 0, scale: 1, maskSpread: "0%" }
    }
  },
  "vano-anamorphic-focus": {
    id: "vano-anamorphic-focus",
    category: "vanoworship",
    durationScale: 2,
    name: "Anamorphic Lens Focus (Vano)",
    target: "per-line",
    allowOpacityFade: true,
    staggerShare: 0.24,
    enter: {
      durationMs: 880,
      staggerMs: 60,
      easing: [0.16, 1, 0.3, 1],
      from: { opacity: 0, x: 0, y: 0, scaleX: 1.24, scaleY: 0.9, blur: 10 },
      extraKeyframes: [
        { offset: 0.52, opacity: 1, blur: 2.5 }
      ],
      to: { opacity: 1, x: 0, y: 0, scaleX: 1, scaleY: 1, blur: 0 }
    },
    exit: {
      durationMs: 480,
      staggerMs: 32,
      easing: [0.42, 0, 0.85, 0.2],
      from: { opacity: 1, x: 0, y: 0, scaleX: 1, scaleY: 1, blur: 0 },
      to: { opacity: 0, x: 0, y: 0, scaleX: 1.18, scaleY: 0.92, blur: 10 }
    }
  },
  "vano-ethereal-mist": {
    id: "vano-ethereal-mist",
    category: "vanoworship",
    durationScale: 2,
    name: "Ethereal Mist Drift (Vano)",
    target: "per-word",
    allowOpacityFade: true,
    staggerShare: 0.26,
    enter: {
      durationMs: 920,
      staggerMs: 26,
      easing: [0.23, 1, 0.32, 1],
      from: { opacity: 0, x: -12, y: 20, scale: 0.98, blur: 12 },
      extraKeyframes: [
        { offset: 0.58, opacity: 0.9, blur: 2.5 }
      ],
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 500,
      staggerMs: 14,
      easing: [0.42, 0, 0.85, 0.2],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 0, x: 14, y: -16, scale: 1.02, blur: 10 }
    }
  },
  "vano-silk-fade": {
    id: "vano-silk-fade",
    category: "vanoworship",
    durationScale: 2,
    name: "Silk Fade (Vano)",
    target: "per-line",
    allowOpacityFade: true,
    staggerShare: 0.22,
    enter: {
      durationMs: 900,
      staggerMs: 60,
      easing: [0.23, 1, 0.32, 1],
      from: { opacity: 0, x: 0, y: 8, scale: 1, blur: 0 },
      extraKeyframes: [
        { offset: 0.65, opacity: 0.83 }
      ],
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 480,
      staggerMs: 32,
      easing: [0.42, 0, 0.85, 0.2],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      extraKeyframes: [
        { offset: 0.4, opacity: 0.72 }
      ],
      to: { opacity: 0, x: 0, y: -8, scale: 1, blur: 0 }
    }
  },
  "vano-deep-breath": {
    id: "vano-deep-breath",
    category: "vanoworship",
    durationScale: 2,
    name: "Deep Breath Scale (Vano)",
    target: "per-line",
    allowOpacityFade: true,
    staggerShare: 0.24,
    enter: {
      durationMs: 920,
      staggerMs: 65,
      easing: [0.23, 1, 0.32, 1],
      from: { opacity: 0, x: 0, y: 0, scale: 0.92, blur: 0 },
      extraKeyframes: [
        { offset: 0.64, opacity: 1, scale: 1.035 }
      ],
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 480,
      staggerMs: 32,
      easing: [0.42, 0, 0.85, 0.2],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 0, x: 0, y: 0, scale: 0.94, blur: 0 }
    }
  },

  // -- Kinetic & Masking (5) --
  "vano-baseline-masked-rise": {
    id: "vano-baseline-masked-rise",
    category: "vanoworship",
    durationScale: 2,
    name: "Baseline Rise (Vano)",
    target: "per-line",
    allowOpacityFade: true,
    staggerShare: 0.26,
    enter: {
      durationMs: 780,
      staggerMs: 70,
      easing: [0.23, 1, 0.32, 1],
      from: { opacity: 0, x: 0, y: 44, scale: 1, blur: 4 },
      extraKeyframes: [
        { offset: 0.52, opacity: 0.85, blur: 1 }
      ],
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 440,
      staggerMs: 36,
      easing: [0.42, 0, 0.85, 0.2],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 0, x: 0, y: -36, scale: 1, blur: 4 }
    }
  },
  "vano-top-curtain-drop": {
    id: "vano-top-curtain-drop",
    category: "vanoworship",
    durationScale: 2,
    name: "Top Curtain Drop (Vano)",
    target: "per-line",
    allowOpacityFade: true,
    staggerShare: 0.26,
    enter: {
      durationMs: 780,
      staggerMs: 70,
      easing: [0.23, 1, 0.32, 1],
      from: { opacity: 0, x: 0, y: -40, scale: 1, blur: 4 },
      extraKeyframes: [
        { offset: 0.52, opacity: 0.85, blur: 1 }
      ],
      to: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 440,
      staggerMs: 36,
      easing: [0.42, 0, 0.85, 0.2],
      from: { opacity: 1, x: 0, y: 0, scale: 1, blur: 0 },
      to: { opacity: 0, x: 0, y: 36, scale: 1, blur: 4 }
    }
  },
  "vano-diagonal-slash": {
    id: "vano-diagonal-slash",
    category: "vanoworship",
    durationScale: 2,
    name: "Diagonal Slash Wipe (Vano)",
    target: "per-line",
    staggerShare: 0.26,
    enter: {
      durationMs: 780,
      staggerMs: 70,
      easing: [0.23, 1, 0.32, 1],
      from: { opacity: 1, x: 0, y: 0, scale: 1, clipPath: "polygon(-5% -15%, -5% -15%, -25% 115%, -25% 115%)" },
      to: { opacity: 1, x: 0, y: 0, scale: 1, clipPath: "polygon(-5% -15%, 125% -15%, 105% 115%, -25% 115%)" }
    },
    exit: {
      durationMs: 440,
      staggerMs: 36,
      easing: [0.42, 0, 0.85, 0.2],
      from: { opacity: 1, x: 0, y: 0, scale: 1, clipPath: "polygon(-5% -15%, 125% -15%, 105% 115%, -25% 115%)" },
      to: { opacity: 1, x: 0, y: 0, scale: 1, clipPath: "polygon(125% -15%, 125% -15%, 105% 115%, 105% 115%)" }
    }
  },
  "vano-center-split": {
    id: "vano-center-split",
    category: "vanoworship",
    durationScale: 2,
    name: "Center Split Reveal (Vano)",
    target: "per-line",
    staggerShare: 0.24,
    enter: {
      durationMs: 760,
      staggerMs: 65,
      easing: [0.23, 1, 0.32, 1],
      from: { opacity: 1, x: 0, y: 0, scale: 1, clipPath: "inset(-20% 50% -20% 50%)" },
      to: { opacity: 1, x: 0, y: 0, scale: 1, clipPath: "inset(-20% -20% -20% -20%)" }
    },
    exit: {
      durationMs: 440,
      staggerMs: 36,
      easing: [0.42, 0, 0.85, 0.2],
      from: { opacity: 1, x: 0, y: 0, scale: 1, clipPath: "inset(-20% -20% -20% -20%)" },
      to: { opacity: 1, x: 0, y: 0, scale: 1, clipPath: "inset(-20% 50% -20% 50%)" }
    }
  },
  "vano-skewed-cascade": {
    id: "vano-skewed-cascade",
    category: "vanoworship",
    durationScale: 2,
    name: "Skewed Cascade Slide (Vano)",
    target: "per-line",
    allowOpacityFade: true,
    staggerShare: 0.28,
    enter: {
      durationMs: 780,
      staggerMs: 75,
      easing: [0.23, 1, 0.32, 1],
      from: { opacity: 0, x: "-75%", y: 0, scale: 1, skewX: -22 },
      extraKeyframes: [
        { offset: 0.65, opacity: 1, x: "4%", y: 0, scale: 1, skewX: 4 }
      ],
      to: { opacity: 1, x: "0%", y: 0, scale: 1, skewX: 0 }
    },
    exit: {
      durationMs: 440,
      staggerMs: 36,
      easing: [0.42, 0, 0.85, 0.2],
      from: { opacity: 1, x: "0%", y: 0, scale: 1, skewX: 0 },
      to: { opacity: 0, x: "65%", y: 0, scale: 1, skewX: 16 }
    }
  },

  // -- 3D Perspective (5) --
  "vano-3d-pull-back": {
    id: "vano-3d-pull-back",
    category: "vanoworship",
    durationScale: 2,
    name: "3D Camera Pull-Back (Vano)",
    target: "per-line",
    allowOpacityFade: true,
    staggerShare: 0.24,
    enter: {
      durationMs: 920,
      staggerMs: 65,
      easing: [0.16, 1, 0.3, 1],
      from: { opacity: 0, x: 0, y: 0, z: 260, perspective: 820, scale: 1, blur: 6 },
      extraKeyframes: [
        { offset: 0.45, opacity: 1, blur: 1 }
      ],
      to: { opacity: 1, x: 0, y: 0, z: 0, perspective: 820, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 480,
      staggerMs: 32,
      easing: [0.42, 0, 0.85, 0.2],
      from: { opacity: 1, x: 0, y: 0, z: 0, perspective: 820, scale: 1, blur: 0 },
      to: { opacity: 0, x: 0, y: 0, z: -260, perspective: 820, scale: 1, blur: 6 }
    }
  },
  "vano-3d-push-in": {
    id: "vano-3d-push-in",
    category: "vanoworship",
    durationScale: 2,
    name: "3D Camera Push-In (Vano)",
    target: "per-line",
    allowOpacityFade: true,
    staggerShare: 0.24,
    enter: {
      durationMs: 920,
      staggerMs: 65,
      easing: [0.16, 1, 0.3, 1],
      from: { opacity: 0, x: 0, y: 0, z: -420, perspective: 820, scale: 1, blur: 6 },
      extraKeyframes: [
        { offset: 0.48, opacity: 1, blur: 1 }
      ],
      to: { opacity: 1, x: 0, y: 0, z: 0, perspective: 820, scale: 1, blur: 0 }
    },
    exit: {
      durationMs: 480,
      staggerMs: 32,
      easing: [0.42, 0, 0.85, 0.2],
      from: { opacity: 1, x: 0, y: 0, z: 0, perspective: 820, scale: 1, blur: 0 },
      to: { opacity: 0, x: 0, y: 0, z: 240, perspective: 820, scale: 1, blur: 6 }
    }
  },
  "vano-3d-z-slam": {
    id: "vano-3d-z-slam",
    category: "vanoworship",
    durationScale: 2,
    name: "3D Camera Z-Slam (Vano)",
    target: "per-line",
    allowOpacityFade: true,
    staggerShare: 0.22,
    enter: {
      durationMs: 860,
      staggerMs: 60,
      easing: [0.22, 1, 0.36, 1],
      from: { opacity: 0, x: 0, y: 0, z: 340, perspective: 760, scale: 1 },
      extraKeyframes: [
        { offset: 0.62, opacity: 1, x: 0, y: 0, z: -22, perspective: 760, scale: 1 }
      ],
      to: { opacity: 1, x: 0, y: 0, z: 0, perspective: 760, scale: 1 }
    },
    exit: {
      durationMs: 440,
      staggerMs: 28,
      easing: [0.42, 0, 0.85, 0.2],
      from: { opacity: 1, x: 0, y: 0, z: 0, perspective: 760, scale: 1 },
      to: { opacity: 0, x: 0, y: 0, z: -300, perspective: 760, scale: 1 }
    }
  },
  "vano-3d-domino-flip": {
    id: "vano-3d-domino-flip",
    category: "vanoworship",
    durationScale: 2,
    name: "3D Domino Flip Up (Vano)",
    target: "per-word",
    allowOpacityFade: true,
    staggerShare: 0.26,
    enter: {
      durationMs: 860,
      staggerMs: 32,
      easing: [0.22, 1, 0.36, 1],
      from: { opacity: 0, x: 0, y: 20, rotateX: -82, perspective: 580, origin: "50% 100%" },
      extraKeyframes: [
        { offset: 0.68, opacity: 1, x: 0, y: -3, rotateX: 8, perspective: 580 }
      ],
      to: { opacity: 1, x: 0, y: 0, rotateX: 0, perspective: 580, origin: "50% 100%" }
    },
    exit: {
      durationMs: 440,
      staggerMs: 18,
      easing: [0.42, 0, 0.85, 0.2],
      from: { opacity: 1, x: 0, y: 0, rotateX: 0, perspective: 580, origin: "50% 0%" },
      to: { opacity: 0, x: 0, y: -20, rotateX: 80, perspective: 580, origin: "50% 0%" }
    }
  },
  "vano-3d-isometric-tilt": {
    id: "vano-3d-isometric-tilt",
    category: "vanoworship",
    durationScale: 2,
    name: "3D Isometric Tilt (Vano)",
    target: "per-line",
    allowOpacityFade: true,
    staggerShare: 0.24,
    enter: {
      durationMs: 860,
      staggerMs: 65,
      easing: [0.16, 1, 0.3, 1],
      from: { opacity: 0, x: 0, y: 0, rotateX: 52, rotateY: -32, rotate: 14, perspective: 700 },
      to: { opacity: 1, x: 0, y: 0, rotateX: 0, rotateY: 0, rotate: 0, perspective: 700 }
    },
    exit: {
      durationMs: 460,
      staggerMs: 32,
      easing: [0.42, 0, 0.85, 0.2],
      from: { opacity: 1, x: 0, y: 0, rotateX: 0, rotateY: 0, rotate: 0, perspective: 700 },
      to: { opacity: 0, x: 0, y: 0, rotateX: -42, rotateY: 28, rotate: -10, perspective: 700 }
    }
  },

  // -- Impact & Praise (4) --
  "vano-elastic-spring": {
    id: "vano-elastic-spring",
    category: "vanoworship",
    durationScale: 2,
    name: "Elastic Spring Pop (Vano)",
    target: "per-word",
    allowOpacityFade: true,
    staggerShare: 0.24,
    enter: {
      durationMs: 900,
      staggerMs: 28,
      easing: [0.22, 1, 0.36, 1],
      from: { opacity: 0, x: 0, y: 0, scale: 0.78 },
      extraKeyframes: [
        { offset: 0.52, opacity: 1, x: 0, y: 0, scale: 1.07 },
        { offset: 0.78, opacity: 1, x: 0, y: 0, scale: 0.985 }
      ],
      to: { opacity: 1, x: 0, y: 0, scale: 1 }
    },
    exit: {
      durationMs: 420,
      staggerMs: 14,
      easing: [0.42, 0, 0.85, 0.2],
      from: { opacity: 1, x: 0, y: 0, scale: 1 },
      to: { opacity: 0, x: 0, y: 0, scale: 0.76 }
    }
  },
  "vano-whip-pan": {
    id: "vano-whip-pan",
    category: "vanoworship",
    durationScale: 2,
    name: "Whip Pan Motion Blur (Vano)",
    target: "per-line",
    allowOpacityFade: true,
    staggerShare: 0.22,
    enter: {
      durationMs: 820,
      staggerMs: 60,
      easing: [0.22, 1, 0.36, 1],
      from: { opacity: 0, x: "78%", y: 0, scale: 1, skewX: -12, blur: 8 },
      extraKeyframes: [
        { offset: 0.62, opacity: 1, x: "-3%", y: 0, scale: 1, skewX: 3, blur: 1 }
      ],
      to: { opacity: 1, x: "0%", y: 0, scale: 1, skewX: 0, blur: 0 }
    },
    exit: {
      durationMs: 420,
      staggerMs: 30,
      easing: [0.42, 0, 0.85, 0.2],
      from: { opacity: 1, x: "0%", y: 0, scale: 1, skewX: 0, blur: 0 },
      to: { opacity: 0, x: "-78%", y: 0, scale: 1, skewX: 12, blur: 8 }
    }
  },
  "vano-rubber-band": {
    id: "vano-rubber-band",
    category: "vanoworship",
    durationScale: 2,
    name: "Rubber Band Stretch (Vano)",
    target: "per-word",
    allowOpacityFade: true,
    staggerShare: 0.24,
    enter: {
      durationMs: 880,
      staggerMs: 28,
      easing: [0.22, 1, 0.36, 1],
      from: { opacity: 0, x: 0, y: 0, scaleX: 0.86, scaleY: 1.16 },
      extraKeyframes: [
        { offset: 0.5, opacity: 1, x: 0, y: 0, scaleX: 1.1, scaleY: 0.92 },
        { offset: 0.78, opacity: 1, x: 0, y: 0, scaleX: 0.97, scaleY: 1.03 }
      ],
      to: { opacity: 1, x: 0, y: 0, scaleX: 1, scaleY: 1 }
    },
    exit: {
      durationMs: 420,
      staggerMs: 14,
      easing: [0.42, 0, 0.85, 0.2],
      from: { opacity: 1, x: 0, y: 0, scaleX: 1, scaleY: 1 },
      to: { opacity: 0, x: 0, y: 0, scaleX: 0.84, scaleY: 1.16 }
    }
  },
  "vano-drop-bounce": {
    id: "vano-drop-bounce",
    category: "vanoworship",
    durationScale: 2,
    name: "Drop Bounce (Vano)",
    target: "per-word",
    allowOpacityFade: true,
    staggerShare: 0.24,
    enter: {
      durationMs: 880,
      staggerMs: 28,
      easing: [0.22, 1, 0.36, 1],
      from: { opacity: 0, x: 0, y: "-56%", scaleX: 1, scaleY: 1, origin: "50% 100%" },
      extraKeyframes: [
        { offset: 0.54, opacity: 1, x: 0, y: "3%", scaleX: 1.04, scaleY: 0.95 },
        { offset: 0.78, opacity: 1, x: 0, y: "-5%", scaleX: 0.99, scaleY: 1.02 }
      ],
      to: { opacity: 1, x: 0, y: "0%", scaleX: 1, scaleY: 1, origin: "50% 100%" }
    },
    exit: {
      durationMs: 420,
      staggerMs: 14,
      easing: [0.42, 0, 0.85, 0.2],
      from: { opacity: 1, x: 0, y: "0%", scaleX: 1, scaleY: 1, origin: "50% 100%" },
      to: { opacity: 0, x: 0, y: "50%", scaleX: 0.95, scaleY: 1.06, origin: "50% 100%" }
    }
  }
};

const SUPERSCRIPT_CHAR_TO_ASCII = {
  "⁰": "0",
  "¹": "1",
  "²": "2",
  "³": "3",
  "⁴": "4",
  "⁵": "5",
  "⁶": "6",
  "⁷": "7",
  "⁸": "8",
  "⁹": "9"
};

const HAS_SUPERSCRIPT_REGEX = /[⁰¹²³⁴⁵⁶⁷⁸⁹]/;

function appendTextWithSuperscript(parentEl, textStr, hasFollowingText = false) {
  if (!HAS_SUPERSCRIPT_REGEX.test(textStr)) {
    parentEl.textContent = textStr;
    return;
  }
  parentEl.textContent = "";
  const parts = textStr.split(/([⁰¹²³⁴⁵⁶⁷⁸⁹]+)/g);
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (!part) continue;
    if (HAS_SUPERSCRIPT_REGEX.test(part)) {
      const supEl = document.createElement("sup");
      const nextPart = parts.slice(i + 1).join("");
      const followedByNonSpace = nextPart ? !/^\s/.test(nextPart) : hasFollowingText;
      supEl.className = followedByNonSpace ? "lyric-sup lyric-sup-tight" : "lyric-sup";
      supEl.textContent = part.replace(
        /[⁰¹²³⁴⁵⁶⁷⁸⁹]/g,
        (ch) => SUPERSCRIPT_CHAR_TO_ASCII[ch] || ch
      );
      parentEl.appendChild(supEl);
    } else {
      parentEl.appendChild(document.createTextNode(part));
    }
  }
}

function tokenizeCharsPreservingSup(str) {
  if (!HAS_SUPERSCRIPT_REGEX.test(str)) {
    return Array.from(str);
  }
  return str.match(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+|./gu) || [];
}

function appendFxText(parentEl, textStr, effectTarget, fxUnits, lineIdx, baseWordIdx = 0, hasFollowingText = false) {
  if (!textStr) {
    parentEl.textContent = "\u00A0";
    return baseWordIdx;
  }

  if (effectTarget === "per-character") {
    const chars = tokenizeCharsPreservingSup(textStr);
    for (let idx = 0; idx < chars.length; idx++) {
      const ch = chars[idx];
      const fxSpan = document.createElement("span");
      fxSpan.className = "lyric-fx-unit lyric-fx-char";
      fxSpan.dataset.lineIndex = String(lineIdx);
      fxSpan.dataset.wordIndex = String(baseWordIdx);
      appendTextWithSuperscript(fxSpan, ch, idx < chars.length - 1 || hasFollowingText);
      parentEl.appendChild(fxSpan);
      fxUnits.push(fxSpan);
    }
    return baseWordIdx + 1;
  }

  if (effectTarget === "per-word") {
    const fxSpan = document.createElement("span");
    fxSpan.className = "lyric-fx-unit lyric-fx-word";
    fxSpan.dataset.lineIndex = String(lineIdx);
    fxSpan.dataset.wordIndex = String(baseWordIdx);
    appendTextWithSuperscript(fxSpan, textStr, hasFollowingText);
    parentEl.appendChild(fxSpan);
    fxUnits.push(fxSpan);
    return baseWordIdx + 1;
  }

  appendTextWithSuperscript(parentEl, textStr, hasFollowingText);
  return baseWordIdx + 1;
}

function appendFxLineContent(parentEl, line, effectTarget, fxUnits, lineIdx, wordCounter) {
  if (!line) {
    parentEl.textContent = "\u00A0";
    return wordCounter;
  }

  if (!effectTarget || effectTarget === "whole") {
    appendTextWithSuperscript(parentEl, line, false);
    return wordCounter;
  }

  const tokens = line.match(/(\S+|\s+)/g) ?? [];
  for (const token of tokens) {
    if (/^\s+$/.test(token)) {
      const space = document.createElement("span");
      space.className = "lyric-space";
      space.textContent = token.replace(/ /g, "\u00A0");
      parentEl.appendChild(space);
      continue;
    }

    if (effectTarget === "per-character") {
      const wordWrap = document.createElement("span");
      wordWrap.className = "lyric-word-wrap";
      parentEl.appendChild(wordWrap);
      wordCounter = appendFxText(wordWrap, token, "per-character", fxUnits, lineIdx, wordCounter);
    } else {
      wordCounter = appendFxText(parentEl, token, "per-word", fxUnits, lineIdx, wordCounter);
    }
  }
  return wordCounter;
}

function getMaskClipCss(maskMode) {
  if (!maskMode) return "";
  return maskMode === "horizontal"
    ? "inset(-18% -4% -18% -4%)"
    : "inset(-6% -14% -6% -14%)";
}

function applyMaskClipStyle(el, maskMode) {
  if (!el || !maskMode) return;
  el.style.clipPath = getMaskClipCss(maskMode);
  el.style.webkitMaskImage = "";
  el.style.maskImage = "";
}

function clearMaskClipStyle(el) {
  if (!el) return;
  el.style.clipPath = "";
  el.style.webkitMaskImage = "";
  el.style.maskImage = "";
}

function appendLineRows(
  parent,
  lines,
  target,
  units,
  maskClip = false,
  effectTarget = "whole",
  fxUnits = [],
  hasLineBg = false
) {
  let wordCounter = 0;
  const maskAttr = maskClip === "horizontal" ? "horizontal" : maskClip ? "vertical" : "";

  lines.forEach((line, lineIdx) => {
    if (lineIdx > 0) {
      const lineBreak = document.createElement("div");
      lineBreak.className = "lyric-line-break";
      parent.appendChild(lineBreak);
    }

    const lineRow = document.createElement("div");
    lineRow.className = "lyric-line-row";

    const pill = document.createElement("span");
    pill.className = hasLineBg ? "lyric-line-pill has-line-bg" : "lyric-line-pill";
    lineRow.appendChild(pill);
    parent.appendChild(lineRow);

    if (target === "per-line") {
      const lineUnit = document.createElement("span");
      lineUnit.className = "lyric-anim-unit lyric-anim-line";
      wordCounter = appendFxLineContent(lineUnit, line, effectTarget, fxUnits, lineIdx, wordCounter);
      if (maskAttr) {
        lineRow.dataset.maskClip = maskAttr;
        applyMaskClipStyle(lineRow, maskAttr);
      }
      pill.appendChild(lineUnit);
      units.push(pill);
      return;
    }

    if (maskAttr && (target === "per-word" || target === "per-character")) {
      lineRow.dataset.maskClip = maskAttr;
      applyMaskClipStyle(lineRow, maskAttr);
    }

    if (target === "whole") {
      const span = document.createElement("span");
      span.className = "lyric-anim-unit lyric-anim-whole-line";
      wordCounter = appendFxLineContent(span, line, effectTarget, fxUnits, lineIdx, wordCounter);
      pill.appendChild(span);
      return;
    }

    if (target === "per-word") {
      if (!line) {
        const space = document.createElement("span");
        space.className = "lyric-space";
        space.textContent = "\u00A0";
        pill.appendChild(space);
        return;
      }
      const words = line.match(/(\S+|\s+)/g) ?? [];
      words.forEach((token) => {
        if (/^\s+$/.test(token)) {
          const space = document.createElement("span");
          space.className = "lyric-space";
          space.textContent = token.replace(/ /g, "\u00A0");
          pill.appendChild(space);
          return;
        }
        const span = document.createElement("span");
        span.className = "lyric-anim-unit lyric-anim-word";
        wordCounter = appendFxText(span, token, effectTarget, fxUnits, lineIdx, wordCounter);
        pill.appendChild(span);
        units.push(span);
      });
    } else {
      // per-character mode
      if (!line) {
        const space = document.createElement("span");
        space.className = "lyric-space";
        space.textContent = "\u00A0";
        pill.appendChild(space);
        return;
      }
      const words = line.split(" ");
      words.forEach((word, wIdx) => {
        if (wIdx > 0) {
          const space = document.createElement("span");
          space.className = "lyric-space";
          space.innerHTML = "&nbsp;";
          pill.appendChild(space);
        }
        const wordWrap = document.createElement("span");
        wordWrap.className = "lyric-word-wrap";
        pill.appendChild(wordWrap);

        const thisWordIdx = wordCounter++;
        const charTokens = tokenizeCharsPreservingSup(word);
        for (let cIdx = 0; cIdx < charTokens.length; cIdx++) {
          const char = charTokens[cIdx];
          const charSpan = document.createElement("span");
          charSpan.className = "lyric-anim-unit lyric-anim-char";
          appendFxText(
            charSpan,
            char,
            effectTarget,
            fxUnits,
            lineIdx,
            thisWordIdx,
            cIdx < charTokens.length - 1
          );
          wordWrap.appendChild(charSpan);
          units.push(charSpan);
        }
      });
    }
  });
}

export function buildLyricDOM(text, target = "per-word", customClassName = "", options = {}) {
  const container = document.createElement("div");
  container.className = `lyric-phrase-container ${customClassName}`;
  container.setAttribute("aria-label", text);

  const units = [];
  const fxUnits = [];
  const lines = text.split("\n");
  const effectTarget = options.effectTarget || "whole";
  const hasLineBg = Boolean(options.hasLineBg);
  const maskClip = options.maskClip || false;

  const fxWhole = document.createElement("div");
  fxWhole.className = "lyric-fx-whole";

  if (target === "whole") {
    if (maskClip) {
      const maskAttr = maskClip === "horizontal" ? "horizontal" : "vertical";
      container.dataset.maskClip = maskAttr;
      applyMaskClipStyle(container, maskAttr);
    }
    const wholeUnit = document.createElement("div");
    wholeUnit.className = "lyric-whole-unit";
    container.appendChild(wholeUnit);
    wholeUnit.appendChild(fxWhole);
    appendLineRows(fxWhole, lines, "whole", units, false, effectTarget, fxUnits, hasLineBg);
    units.push(wholeUnit);
    return { container, units, fxWhole, fxUnits, effectTarget, animTarget: target };
  }

  container.appendChild(fxWhole);
  appendLineRows(fxWhole, lines, target, units, maskClip, effectTarget, fxUnits, hasLineBg);
  return { container, units, fxWhole, fxUnits, effectTarget, animTarget: target };
}

function computeStaggerRanks(count, mode = "normal") {
  const ranks = new Array(count).fill(0);
  if (count <= 1) return ranks;

  if (mode === "center-out") {
    const center = (count - 1) / 2;
    const indices = Array.from({ length: count }, (_, i) => i).sort((a, b) => {
      const diff = Math.abs(a - center) - Math.abs(b - center);
      return diff !== 0 ? diff : a - b;
    });
    indices.forEach((origIdx, rank) => {
      ranks[origIdx] = rank;
    });
    return ranks;
  }

  if (mode === "edges-in") {
    const order = [];
    let left = 0;
    let right = count - 1;
    while (left <= right) {
      order.push(left);
      if (left !== right) order.push(right);
      left++;
      right--;
    }
    order.forEach((origIdx, rank) => {
      ranks[origIdx] = rank;
    });
    return ranks;
  }

  if (mode === "reverse") {
    for (let i = 0; i < count; i++) ranks[i] = count - 1 - i;
    return ranks;
  }

  if (mode === "random") {
    const indices = Array.from({ length: count }, (_, i) => i).sort((a, b) => {
      const ha = Math.sin((a + 1) * 91.37 + count * 17.13) * 43758.5453;
      const hb = Math.sin((b + 1) * 91.37 + count * 17.13) * 43758.5453;
      return (ha - Math.floor(ha)) - (hb - Math.floor(hb));
    });
    indices.forEach((origIdx, rank) => {
      ranks[origIdx] = rank;
    });
    return ranks;
  }

  for (let i = 0; i < count; i++) ranks[i] = i;
  return ranks;
}

function formatMaskPct(val, fallback = "100%") {
  if (val === undefined || val === null) return fallback;
  if (typeof val === "string") return val.trim() || fallback;
  return `${Number(val)}%`;
}

function hasTransformProps(frame) {
  if (!frame || typeof frame !== "object") return false;
  return (
    frame.x !== undefined ||
    frame.y !== undefined ||
    frame.z !== undefined ||
    frame.scale !== undefined ||
    frame.scaleX !== undefined ||
    frame.scaleY !== undefined ||
    frame.rotate !== undefined ||
    frame.rotateX !== undefined ||
    frame.rotateY !== undefined ||
    frame.skewX !== undefined ||
    frame.skewY !== undefined ||
    frame.perspective !== undefined
  );
}

function buildUnionTransformPeer(frames) {
  const peer = {};
  for (const f of frames) {
    if (!f || typeof f !== "object") continue;
    if (f.perspective !== undefined && peer.perspective === undefined) peer.perspective = f.perspective;
    if (f.z !== undefined && peer.z === undefined) peer.z = f.z;
    if (f.scaleX !== undefined && peer.scaleX === undefined) peer.scaleX = f.scaleX;
    if (f.scaleY !== undefined && peer.scaleY === undefined) peer.scaleY = f.scaleY;
    if (f.rotate !== undefined && peer.rotate === undefined) peer.rotate = f.rotate;
    if (f.rotateX !== undefined && peer.rotateX === undefined) peer.rotateX = f.rotateX;
    if (f.rotateY !== undefined && peer.rotateY === undefined) peer.rotateY = f.rotateY;
    if (f.skewX !== undefined && peer.skewX === undefined) peer.skewX = f.skewX;
    if (f.skewY !== undefined && peer.skewY === undefined) peer.skewY = f.skewY;
  }
  return peer;
}

function formatTransform(frame, peer = {}) {
  const parts = [];
  const hasPersp = Boolean(
    frame.perspective ||
      peer.perspective ||
      frame.z ||
      peer.z ||
      frame.rotateX ||
      frame.rotateY ||
      peer.rotateX ||
      peer.rotateY
  );
  if (hasPersp) {
    const rawPersp = frame.perspective ?? peer.perspective ?? 800;
    const perspCss = typeof rawPersp === "string" ? rawPersp : `${rawPersp}px`;
    parts.push(`perspective(${perspCss})`);
  }
  const x = typeof frame.x === "string" ? frame.x : `${frame.x ?? 0}px`;
  const y = typeof frame.y === "string" ? frame.y : `${frame.y ?? 0}px`;
  const z = typeof frame.z === "string" ? frame.z : `${frame.z ?? 0}px`;
  parts.push(`translate3d(${x}, ${y}, ${z})`);

  const hasScaleXY =
    frame.scaleX !== undefined ||
    frame.scaleY !== undefined ||
    peer.scaleX !== undefined ||
    peer.scaleY !== undefined;
  if (hasScaleXY) {
    const sx = frame.scaleX ?? frame.scale ?? 1;
    const sy = frame.scaleY ?? frame.scale ?? 1;
    parts.push(`scale3d(${sx}, ${sy}, 1)`);
  } else {
    const scale = frame.scale ?? 1;
    parts.push(`scale(${scale})`);
  }

  if (frame.rotate !== undefined || peer.rotate !== undefined) {
    parts.push(`rotate(${frame.rotate ?? 0}deg)`);
  }
  if (frame.rotateX !== undefined || peer.rotateX !== undefined) {
    parts.push(`rotateX(${frame.rotateX ?? 0}deg)`);
  }
  if (frame.rotateY !== undefined || peer.rotateY !== undefined) {
    parts.push(`rotateY(${frame.rotateY ?? 0}deg)`);
  }
  if (frame.skewX !== undefined || peer.skewX !== undefined) {
    parts.push(`skewX(${frame.skewX ?? 0}deg)`);
  }
  if (frame.skewY !== undefined || peer.skewY !== undefined) {
    parts.push(`skewY(${frame.skewY ?? 0}deg)`);
  }
  return parts.join(" ");
}

function buildMultiStopKeyframes({
  from,
  to,
  extraKeyframes,
  unitCount,
  allowOpacityFade,
  hasAnimatedOpacity,
  phase,
  hasBlur,
  hasClipPath,
  hasMaskSpread,
  hasMaskDissolve,
  easingCss = "cubic-bezier(0.22, 1, 0.36, 1)"
}) {
  const validExtras = extraKeyframes
    .filter((k) => k && typeof k === "object" && Number.isFinite(Number(k.offset)))
    .map((k) => ({ ...k, offset: Math.max(0.01, Math.min(0.99, Number(k.offset))) }))
    .sort((a, b) => a.offset - b.offset);

  const unionPeer = buildUnionTransformPeer([from, ...validExtras, to]);

  const startOpacity = allowOpacityFade ? (from.opacity ?? 1) : phase === "enter" ? 0 : 1;
  const endOpacity = allowOpacityFade ? (to.opacity ?? 1) : phase === "enter" ? 1 : 0;

  const startBlur = computeAdaptiveBlur(from.blur, unitCount);
  const endBlur = computeAdaptiveBlur(to.blur, unitCount);

  const startKf = {
    offset: 0,
    easing: easingCss,
    transform: formatTransform(from, unionPeer)
  };
  if (hasBlur) startKf.filter = `blur(${startBlur}px)`;
  if (hasAnimatedOpacity) startKf.opacity = startOpacity;
  if (hasClipPath) startKf.clipPath = from.clipPath || "inset(0% 0% 0% 0%)";
  if (hasMaskSpread) startKf["--mask-spread"] = formatMaskPct(from.maskSpread, phase === "enter" ? "0%" : "220%");
  if (hasMaskDissolve) startKf["--mask-dissolve"] = formatMaskPct(from.maskDissolve, phase === "enter" ? "0%" : "100%");

  const midKfs = validExtras.map((stop) => {
    const kf = {
      offset: stop.offset,
      easing: typeof stop.easing === "string" && stop.easing.trim()
        ? stop.easing.trim()
        : "cubic-bezier(0.42, 0, 0.58, 1)"
    };
    if (hasTransformProps(stop)) {
      kf.transform = formatTransform(stop, unionPeer);
    }
    if (hasBlur && stop.blur !== undefined) {
      kf.filter = `blur(${computeAdaptiveBlur(stop.blur, unitCount)}px)`;
    }
    if (hasAnimatedOpacity && stop.opacity !== undefined) {
      kf.opacity = Number(stop.opacity);
    }
    if (hasClipPath && stop.clipPath !== undefined) {
      kf.clipPath = stop.clipPath;
    }
    if (hasMaskSpread && stop.maskSpread !== undefined) {
      kf["--mask-spread"] = formatMaskPct(stop.maskSpread);
    }
    if (hasMaskDissolve && stop.maskDissolve !== undefined) {
      kf["--mask-dissolve"] = formatMaskPct(stop.maskDissolve);
    }
    return kf;
  });

  const endKf = {
    offset: 1,
    transform: formatTransform(to, unionPeer)
  };
  if (hasBlur) endKf.filter = `blur(${endBlur}px)`;
  if (hasAnimatedOpacity) endKf.opacity = endOpacity;
  if (hasClipPath) endKf.clipPath = to.clipPath || "inset(0% 0% 0% 0%)";
  if (hasMaskSpread) endKf["--mask-spread"] = formatMaskPct(to.maskSpread, phase === "enter" ? "220%" : "0%");
  if (hasMaskDissolve) endKf["--mask-dissolve"] = formatMaskPct(to.maskDissolve, phase === "enter" ? "100%" : "0%");

  return {
    keyframes: [startKf, ...midKfs, endKf],
    fromTransform: startKf.transform,
    toTransform: endKf.transform,
    fromBlurVal: startBlur,
    toBlurVal: endBlur
  };
}

// Progressive micro-fade stops: smoothly builds opacity across enter and
// begins dissolving early across exit so motion glides without abrupt pop-in/cutoff.
const MICRO_FADE_ENTER_OPACITY = [0, 0.42, 0.84, 1];
const MICRO_FADE_EXIT_OPACITY = [1, 0.68, 0.28, 0];

function buildPillFadeAnims(container, units, phase, totalSec, allowOpacityFade = false, isStepped = false) {
  if (isStepped) return [];
  const pills = container
    ? Array.from(container.querySelectorAll(".lyric-line-pill.has-line-bg"))
    : [];
  const pillAnims = [];
  const pillsToAnimate = pills.filter(
    (p) => !units.includes(p) && !units.some((u) => u.contains(p))
  );
  if (pillsToAnimate.length === 0) return pillAnims;

  const enterFrames = allowOpacityFade ? [0, 1] : [0, 0.92, 1];
  const exitFrames = allowOpacityFade ? [1, 0] : [1, 0.88, 0];

  if (phase === "enter") {
    const pillFadeDuration = allowOpacityFade
      ? Math.min(totalSec * 0.75, 0.45)
      : Math.min(totalSec * 0.45, 0.28);
    pillsToAnimate.forEach((pill) => {
      pill.style.opacity = "0";
      const tween = startWaapiTween(
        pill,
        { opacity: enterFrames },
        {
          durationSec: Math.max(0.16, pillFadeDuration),
          easingCss: "cubic-bezier(0.25, 0.1, 0.25, 1)",
          fallbackEase: [0.25, 0.1, 0.25, 1]
        }
      );
      if (tween) pillAnims.push(tween);
    });
  } else {
    pillsToAnimate.forEach((pill) => {
      const tween = startWaapiTween(
        pill,
        { opacity: exitFrames },
        {
          durationSec: totalSec,
          easingCss: "cubic-bezier(0.42, 0, 0.88, 0.18)",
          fallbackEase: [0.42, 0, 0.88, 0.18]
        }
      );
      if (tween) pillAnims.push(tween);
    });
  }
  return pillAnims;
}

function buildHasBgLinePillAnims(units, phase, duration, stagger, allowOpacityFade = false) {
  const anims = [];
  const enterFrames = allowOpacityFade ? [0, 1] : [0, 0.92, 1];
  const exitFrames = allowOpacityFade ? [1, 0] : [1, 0.88, 0];
  units.forEach((pill, index) => {
    if (!pill.classList?.contains("has-line-bg")) return;
    const delay = index * stagger;
    if (phase === "enter") {
      pill.style.opacity = "0";
      const tween = startWaapiTween(
        pill,
        { opacity: enterFrames },
        {
          durationSec: Math.max(0.16, duration * 0.55),
          delaySec: delay,
          easingCss: "cubic-bezier(0.25, 0.1, 0.25, 1)",
          fallbackEase: [0.25, 0.1, 0.25, 1]
        }
      );
      if (tween) anims.push(tween);
    } else {
      const tween = startWaapiTween(
        pill,
        { opacity: exitFrames },
        {
          durationSec: duration,
          delaySec: delay,
          easingCss: "cubic-bezier(0.42, 0, 0.88, 0.18)",
          fallbackEase: [0.42, 0, 0.88, 0.18]
        }
      );
      if (tween) anims.push(tween);
    }
  });
  return anims;
}

function scheduleInstantOpacitySnap(unit, phase, delaySec, durationSec) {
  if (!unit || typeof unit.animate !== "function") return null;
  if (phase === "enter") {
    unit.style.opacity = "0";
    const snap = unit.animate(
      [{ opacity: 0 }, { opacity: 1 }],
      {
        duration: 1,
        delay: Math.max(0, Math.round(delaySec * 1000)),
        easing: "steps(1, end)",
        fill: "forwards"
      }
    );
    snap.finished
      .then(() => {
        unit.style.opacity = "1";
        try {
          snap.cancel();
        } catch (_) {}
      })
      .catch(() => {});
    return snap;
  }

  unit.style.opacity = "1";
  const snapDelayMs = Math.max(0, Math.round((delaySec + durationSec) * 1000) - 1);
  const snap = unit.animate(
    [{ opacity: 1 }, { opacity: 0 }],
    {
      duration: 1,
      delay: snapDelayMs,
      easing: "steps(1, end)",
      fill: "forwards"
    }
  );
  snap.finished
    .then(() => {
      unit.style.opacity = "0";
      try {
        snap.cancel();
      } catch (_) {}
    })
    .catch(() => {});
  return snap;
}

function formatSignedOffset(rawVal, sign, fallbackPx = 52) {
  if (typeof rawVal === "string") {
    const m = rawVal.trim().match(/^(-?\d+(?:\.\d+)?)(.*)$/);
    if (m) {
      const mag = Math.abs(parseFloat(m[1]));
      const unit = m[2] || "px";
      return `${sign * mag}${unit}`;
    }
  }
  const num = Math.abs(Number(rawVal) || fallbackPx);
  return sign * num;
}

function getBaseMetricsPx(el) {
  if (!el || typeof window === "undefined") return { fontSize: 64, letterSpacing: 0 };
  const cs = window.getComputedStyle(el);
  const fontSize = parseFloat(cs.fontSize) || 64;
  const ls = parseFloat(cs.letterSpacing);
  return { fontSize, letterSpacing: Number.isFinite(ls) ? ls : 0 };
}

function runRafTween(durationSec, easingFn, onProgress, isCancelled = () => false) {
  return new Promise((resolve) => {
    const startMs = performance.now();
    const durMs = Math.max(16, durationSec * 1000);
    const tick = (now) => {
      if (isCancelled()) {
        resolve();
        return;
      }
      const raw = Math.min(1, Math.max(0, (now - startMs) / durMs));
      const eased = easingFn ? easingFn(raw) : raw;
      onProgress(eased, raw);
      if (raw < 1) {
        requestAnimationFrame(tick);
      } else {
        resolve();
      }
    };
    requestAnimationFrame(tick);
  });
}

function formatEasingCss(easing, isStepped = false) {
  if (isStepped) return "linear";
  if (Array.isArray(easing) && easing.length === 4) {
    const x1 = Math.max(0, Math.min(1, Number(easing[0]) || 0));
    const y1 = Number(easing[1]) || 0;
    const x2 = Math.max(0, Math.min(1, Number(easing[2]) || 1));
    const y2 = Number(easing[3]) || 1;
    return `cubic-bezier(${x1}, ${y1}, ${x2}, ${y2})`;
  }
  return "cubic-bezier(0.22, 1, 0.36, 1)";
}

function computeAdaptiveBlur(rawBlur, unitCount) {
  const b = Number(rawBlur) || 0;
  if (b <= 0) return 0;
  if (unitCount <= 22) return b;
  // Smoothly scale per-glyph Gaussian blur radius on dense per-character slides
  // so 80+ overlapping characters run at locked 60fps across dual screens without visual difference.
  return Number(Math.max(3.5, b * Math.sqrt(22 / unitCount)).toFixed(2));
}

function isIdentityFrame(frame) {
  if (!frame) return true;
  if (frame.x && frame.x !== "0%" && frame.x !== "0px") return false;
  if (frame.y && frame.y !== "0%" && frame.y !== "0px") return false;
  if (frame.z && frame.z !== "0%" && frame.z !== "0px") return false;
  if (frame.scale !== undefined && frame.scale !== 1) return false;
  if (frame.scaleX !== undefined && frame.scaleX !== 1) return false;
  if (frame.scaleY !== undefined && frame.scaleY !== 1) return false;
  if (frame.rotate || frame.rotateX || frame.rotateY || frame.skewX || frame.skewY) return false;
  return true;
}

function startWaapiTween(el, keyframes, { durationSec, delaySec = 0, easingCss, fallbackEase }) {
  if (el && typeof el.animate === "function") {
    return el.animate(keyframes, {
      duration: Math.max(16, Math.round(durationSec * 1000)),
      delay: Math.max(0, Math.round(delaySec * 1000)),
      easing: easingCss,
      fill: "forwards"
    });
  }
  return animate(el, keyframes, {
    duration: durationSec,
    delay: delaySec,
    ease: fallbackEase || "linear"
  });
}

function finalizeEnteredWaapiUnits(units, waapiAnims, to, toTransform, toBlurVal, toOpacity) {
  const identityEnd = isIdentityFrame(to);
  for (let i = 0; i < units.length; i++) {
    const unit = units[i];
    if (!unit) continue;
    unit.style.transform = identityEnd ? "" : toTransform;
    unit.style.filter = toBlurVal > 0 ? `blur(${toBlurVal}px)` : "";
    unit.style.opacity = String(toOpacity);
    unit.style.clipPath = "";
    unit.classList?.remove?.("lyric-mask-top-center", "lyric-mask-dissolve");
    unit.style.removeProperty?.("--mask-spread");
    unit.style.removeProperty?.("--mask-dissolve");
    unit.style.willChange = "";
  }
  for (let i = 0; i < waapiAnims.length; i++) {
    try {
      waapiAnims[i]?.cancel?.();
    } catch (_) {}
  }
}

async function waitAnimationsWithFallback(animations, totalSec, abortSignal = null) {
  if (abortSignal?.aborted) return;
  const fallbackMs = Math.ceil(totalSec * 1000) + 35;
  let timer = null;
  let onAbort = null;
  let timedOut = false;
  try {
    const races = [
      Promise.all(animations.map((a) => a.finished)).catch(() => {}),
      new Promise((resolve) => {
        timer = setTimeout(() => {
          timedOut = true;
          resolve();
        }, fallbackMs);
      })
    ];
    if (abortSignal) {
      races.push(
        new Promise((resolve) => {
          onAbort = () => resolve();
          abortSignal.addEventListener("abort", onAbort, { once: true });
        })
      );
    }
    await Promise.race(races);
    if (timedOut && !abortSignal?.aborted) {
      for (const a of animations) {
        try {
          a.finish?.();
        } catch (_) {}
      }
    }
  } finally {
    if (timer) clearTimeout(timer);
    if (abortSignal && onAbort) {
      abortSignal.removeEventListener("abort", onAbort);
    }
  }
}

export async function runLyricAnimation({
  container = null,
  units,
  phase = "enter", // "enter" | "exit"
  preset = ANIMATION_PRESETS["cinematic-blur"],
  durationSeconds = 1.0,
  fastExit = false,
  preserveFullExit = false,
  abortSignal = null,
  onFinished = () => {}
}) {
  if (!units || units.length === 0 || abortSignal?.aborted) {
    onFinished();
    return;
  }

  const spec = phase === "enter" ? preset.enter : preset.exit;
  const baseSec = Math.max(0.5, Math.min(5.0, Number(durationSeconds) || 1.0));
  const rawDurationScale =
    typeof spec.durationScale === "number"
      ? spec.durationScale
      : typeof preset.durationScale === "number"
      ? preset.durationScale
      : 1;
  const durationScale = Math.max(0.25, Math.min(4.0, rawDurationScale));
  const clampedSec = Math.max(0.5, Math.min(8.0, baseSec * durationScale));
  const effectiveExitSec = fastExit ? Math.min(0.22, baseSec) : clampedSec;
  const totalSec = phase === "enter" ? clampedSec : effectiveExitSec;

  const from = spec.from || {};
  const to = spec.to || {};
  const allowOpacityFade = Boolean(preset.allowOpacityFade);
  const maskTargets = [];
  if (container) {
    if (container.dataset.maskClip) maskTargets.push(container);
    container.querySelectorAll("[data-mask-clip]").forEach((el) => maskTargets.push(el));
  }

  if (preset.maskClip && maskTargets.length > 0) {
    maskTargets.forEach((el) => {
      applyMaskClipStyle(el, el.dataset.maskClip);
    });
  }

  try {
    // Special layout-aware recipe: shared-slide-opacity-stage (short-slide-right)
    if (preset.customRenderer === "shared-slide-opacity-stage" && container) {
      const ease = cubicBezier(...spec.easing);
      const easingCss = formatEasingCss(spec.easing);
      const fBlur = computeAdaptiveBlur(from.blur, 1);
      const tBlur = computeAdaptiveBlur(to.blur, 1);
      const hasBlur = fBlur > 0 || tBlur > 0;
      if (phase === "enter") {
        container.style.opacity = "1";
        container.style.willChange = hasBlur ? "transform, filter" : "transform";
        container.style.transform = formatTransform(from, to);
        container.style.filter = fBlur > 0 ? `blur(${fBlur}px)` : "";

        const kf = {
          transform: [formatTransform(from, to), formatTransform(to, from)]
        };
        if (hasBlur) {
          kf.filter = [`blur(${fBlur}px)`, `blur(${tBlur}px)`];
        }

        const titleAnim = startWaapiTween(container, kf, {
          durationSec: totalSec * 0.72,
          easingCss,
          fallbackEase: ease
        });

        const wordDur = Math.max(0.14, totalSec * 0.42);
        const wordStagger = units.length > 1 ? (totalSec - wordDur) / (units.length - 1) : 0;
        const wordAnims = units
          .map((u, i) => {
            u.style.opacity = "0";
            u.style.willChange = "opacity";
            return startWaapiTween(
              u,
              { opacity: MICRO_FADE_ENTER_OPACITY },
              {
                durationSec: Math.max(0.14, wordDur * 0.65),
                delaySec: i * wordStagger,
                easingCss: "cubic-bezier(0.22, 1, 0.36, 1)",
                fallbackEase: ease
              }
            );
          })
          .filter(Boolean);

        await waitAnimationsWithFallback([titleAnim, ...wordAnims], totalSec, abortSignal);
        if (!abortSignal?.aborted) {
          container.style.transform = isIdentityFrame(to) ? "" : formatTransform(to, from);
          container.style.filter = tBlur > 0 ? `blur(${tBlur}px)` : "";
          container.style.willChange = "";
          units.forEach((u) => {
            u.style.opacity = "1";
            u.style.willChange = "";
          });
          for (const wa of [titleAnim, ...wordAnims]) {
            try {
              wa?.cancel?.();
            } catch (_) {}
          }
        }
        return;
      }

      // Exit phase: horizontal clip slide out paired with subtle tail micro-fade
      container.style.willChange = hasBlur
        ? "transform, opacity, clip-path, filter"
        : "transform, opacity, clip-path";
      const exitKf = {
        opacity: MICRO_FADE_EXIT_OPACITY,
        clipPath: ["inset(-15% -12% -15% -12%)", "inset(-15% -12% -15% 100%)"],
        transform: [formatTransform(from, to), formatTransform(to, from)]
      };
      if (hasBlur) {
        exitKf.filter = [`blur(${fBlur}px)`, `blur(${tBlur}px)`];
      }
      const exitAnim = startWaapiTween(container, exitKf, {
        durationSec: totalSec,
        easingCss,
        fallbackEase: ease
      });
      await waitAnimationsWithFallback([exitAnim], totalSec, abortSignal);
      return;
    }

    // === Enchanted Media Custom Renderers ===
    if (
      (preset.customRenderer === "enchanted-accordion" ||
        preset.customRenderer === "enchanted-expand") &&
      container
    ) {
      const ease = cubicBezier(...spec.easing);
      const easingCss = formatEasingCss(spec.easing);
      const isAccordion = preset.customRenderer === "enchanted-accordion";
      const staggerShare = units.length > 1 ? 0.34 : 0;
      const duration = totalSec * (1 - staggerShare);
      const stagger = units.length > 1 ? (totalSec * staggerShare) / (units.length - 1) : 0;
      const ranks = computeStaggerRanks(units.length, preset.staggerMode || "normal");
      const pillAnims = buildPillFadeAnims(container, units, phase, totalSec, allowOpacityFade);

      const fromT = formatTransform(from, to);
      const toT = formatTransform(to, from);
      const fBlur = computeAdaptiveBlur(from.blur, units.length);
      const tBlur = computeAdaptiveBlur(to.blur, units.length);
      const hasBlur = fBlur > 0 || tBlur > 0;
      const fromB = `blur(${fBlur}px)`;
      const toB = `blur(${tBlur}px)`;
      const microOpacity = phase === "enter" ? MICRO_FADE_ENTER_OPACITY : MICRO_FADE_EXIT_OPACITY;

      const { fontSize, letterSpacing: baseLs } = getBaseMetricsPx(units[0]);
      const compressedLs = baseLs - fontSize * (isAccordion ? 0.24 : 0.18);
      const startLs = phase === "enter" ? `${compressedLs.toFixed(1)}px` : `${baseLs.toFixed(1)}px`;
      const endLs = phase === "enter" ? `${baseLs.toFixed(1)}px` : `${compressedLs.toFixed(1)}px`;

      const anims = units.map((unit, index) => {
        unit.style.opacity = phase === "enter" ? "0" : "1";
        unit.style.willChange = hasBlur ? "transform, opacity, filter" : "transform, opacity";
        unit.style.transform = fromT;
        unit.style.filter = fBlur > 0 ? fromB : "";
        const kf = {
          transform: [fromT, toT],
          opacity: microOpacity,
          letterSpacing: [startLs, endLs]
        };
        if (hasBlur) {
          kf.filter = [fromB, toB];
        }
        return startWaapiTween(unit, kf, {
          durationSec: duration,
          delaySec: ranks[index] * stagger,
          easingCss,
          fallbackEase: ease
        });
      });

      let containerAnim = null;
      if (isAccordion) {
        containerAnim = startWaapiTween(
          container,
          {
            transform:
              phase === "enter"
                ? ["scale(0.92)", "scale(1)"]
                : ["scale(1)", "scale(0.93)"]
          },
          { durationSec: totalSec, easingCss, fallbackEase: ease }
        );
        anims.push(containerAnim);
      }

      try {
        await waitAnimationsWithFallback([...anims, ...pillAnims], totalSec, abortSignal);
      } finally {
        if (phase === "enter" && !abortSignal?.aborted) {
          units.forEach((u) => {
            u.style.letterSpacing = "";
          });
          container.style.transform = "";
          finalizeEnteredWaapiUnits(units, anims, to, toT, tBlur, 1);
        }
      }
      return;
    }

    if (preset.customRenderer === "enchanted-clock" && container) {
      const ease = cubicBezier(...spec.easing);
      const targetEl = units[0] || container;
      const fromT = formatTransform(from, to);
      const toT = formatTransform(to, from);
      const microOpacity = phase === "enter" ? MICRO_FADE_ENTER_OPACITY : MICRO_FADE_EXIT_OPACITY;
      const scaleAnim = animate(
        targetEl,
        { transform: [fromT, toT], opacity: microOpacity },
        { duration: totalSec, ease }
      );

      try {
        await Promise.all([
          waitAnimationsWithFallback([scaleAnim], totalSec),
          runRafTween(
            totalSec,
            ease,
            (p) => {
              const deg = Math.max(0, Math.min(360, p * 360));
              const edge = Math.min(360, deg + 4.5);
              const grad =
                phase === "enter"
                  ? `conic-gradient(from 0deg at 50% 50%, #000 0deg, #000 ${deg.toFixed(1)}deg, transparent ${edge.toFixed(1)}deg, transparent 360deg)`
                  : `conic-gradient(from 0deg at 50% 50%, transparent 0deg, transparent ${deg.toFixed(1)}deg, #000 ${edge.toFixed(1)}deg, #000 360deg)`;
              container.style.webkitMaskImage = grad;
              container.style.maskImage = grad;
            },
            () => !container.isConnected
          )
        ]);
      } finally {
        if (phase === "enter") {
          container.style.webkitMaskImage = "";
          container.style.maskImage = "";
          targetEl.style.opacity = "1";
        } else {
          container.style.opacity = "0";
        }
      }
      return;
    }

    if (preset.customRenderer === "enchanted-flicker") {
      const staggerShare = units.length > 1 ? 0.42 : 0;
      const duration = totalSec * (1 - staggerShare);
      const stagger = units.length > 1 ? (totalSec * staggerShare) / (units.length - 1) : 0;
      const ranks = computeStaggerRanks(units.length, "random");
      const pillAnims = buildPillFadeAnims(container, units, phase, totalSec, allowOpacityFade, true);

      const animations = units.map((unit, index) => {
        unit.style.opacity = phase === "enter" ? "0" : "1";
        const frames =
          phase === "enter"
            ? [{ opacity: 0 }, { opacity: 1 }, { opacity: 0 }, { opacity: 1 }, { opacity: 0 }, { opacity: 1 }]
            : [{ opacity: 1 }, { opacity: 0 }, { opacity: 1 }, { opacity: 0 }];
        const anim = unit.animate(frames, {
          duration: Math.max(60, Math.round(duration * 1000)),
          delay: Math.max(0, Math.round(ranks[index] * stagger * 1000)),
          easing: "steps(1, end)",
          fill: "forwards"
        });
        anim.finished
          .then(() => {
            unit.style.opacity = phase === "enter" ? "1" : "0";
            try {
              anim.cancel();
            } catch (_) {}
          })
          .catch(() => {});
        return anim;
      });

      await waitAnimationsWithFallback([...animations, ...pillAnims], totalSec);
      return;
    }

    if (preset.customRenderer === "enchanted-hangman") {
      const ease = cubicBezier(...spec.easing);
      const staggerShare = units.length > 1 ? 0.45 : 0;
      const duration = totalSec * (1 - staggerShare);
      const stagger = units.length > 1 ? (totalSec * staggerShare) / (units.length - 1) : 0;
      const pillAnims = buildPillFadeAnims(container, units, phase, totalSec, allowOpacityFade);

      const fromT = formatTransform(from, to);
      const toT = formatTransform(to, from);
      const microOpacity = phase === "enter" ? MICRO_FADE_ENTER_OPACITY : MICRO_FADE_EXIT_OPACITY;
      const hosts = units.map((u) => {
        const host = u.querySelector(".lyric-fx-unit") || u;
        return { unit: u, host, orig: host.textContent || "" };
      });
      const glyphPool = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

      const anims = [];
      hosts.forEach(({ unit }, index) => {
        const delay = index * stagger;
        unit.style.opacity = phase === "enter" ? "0" : "1";
        unit.style.transform = fromT;
        anims.push(
          animate(
            unit,
            { transform: [fromT, toT], opacity: microOpacity },
            { duration, delay, ease }
          )
        );
      });

      let lastFrameTick = 0;
      const scramblePromise = runRafTween(
        totalSec,
        null,
        (_, raw) => {
          const nowMs = raw * totalSec * 1000;
          if (nowMs - lastFrameTick < 36 && raw < 1) return;
          lastFrameTick = nowMs;

          const step = Math.floor(nowMs / 36);
          hosts.forEach(({ host, orig }, idx) => {
            if (!orig || !/[a-zA-Z0-9]/.test(orig)) return;
            const unitStart = (idx * stagger) / totalSec;
            const unitEnd = Math.min(1, unitStart + (duration / totalSec) * 0.85);

            if (phase === "enter") {
              if (raw >= unitEnd) {
                if (host.textContent !== orig) host.textContent = orig;
              } else if (raw >= unitStart) {
                const pick = glyphPool[(idx * 7 + step * 5) % glyphPool.length];
                host.textContent =
                  orig === orig.toLowerCase() && orig !== orig.toUpperCase()
                    ? pick.toLowerCase()
                    : pick;
              }
            } else {
              if (raw >= unitStart && raw < unitEnd) {
                const pick = glyphPool[(idx * 11 + step * 7) % glyphPool.length];
                host.textContent =
                  orig === orig.toLowerCase() && orig !== orig.toUpperCase()
                    ? pick.toLowerCase()
                    : pick;
              }
            }
          });
        },
        () => Boolean(container && !container.isConnected)
      );

      try {
        await Promise.all([
          waitAnimationsWithFallback([...anims, ...pillAnims], totalSec),
          scramblePromise
        ]);
      } finally {
        hosts.forEach(({ unit, host, orig }) => {
          host.textContent = orig;
          if (phase === "enter") unit.style.opacity = "1";
        });
      }
      return;
    }

    if (
      preset.customRenderer === "enchanted-interlock" ||
      preset.customRenderer === "enchanted-rolling" ||
      preset.customRenderer === "enchanted-shuffle"
    ) {
      const ease = cubicBezier(...spec.easing);
      const isRolling = preset.customRenderer === "enchanted-rolling";
      const isShuffle = preset.customRenderer === "enchanted-shuffle";
      const staggerShare = units.length > 1 ? (isRolling ? 0.38 : 0.34) : 0;
      const duration = totalSec * (1 - staggerShare);
      const stagger = units.length > 1 ? (totalSec * staggerShare) / (units.length - 1) : 0;
      const ranks = computeStaggerRanks(
        units.length,
        preset.staggerMode || (isRolling || isShuffle ? "random" : "normal")
      );
      const pillAnims = buildPillFadeAnims(container, units, phase, totalSec, allowOpacityFade);

      const rawY = phase === "enter" ? from.y : to.y;
      const baseX = Math.abs(Number(phase === "enter" ? from.x : to.x) || 36);
      const baseYNum = Math.abs(Number(rawY) || 22);
      const fBlur = computeAdaptiveBlur(from.blur, units.length);
      const tBlur = computeAdaptiveBlur(to.blur, units.length);
      const hasBlur = fBlur > 0 || tBlur > 0;
      const fromB = `blur(${fBlur}px)`;
      const toB = `blur(${tBlur}px)`;
      const easingCss = formatEasingCss(spec.easing);
      const microOpacity = phase === "enter" ? MICRO_FADE_ENTER_OPACITY : MICRO_FADE_EXIT_OPACITY;

      const animations = units.map((unit, index) => {
        const sign = index % 2 === 0 ? -1 : 1;
        let offsetFrame;
        if (isShuffle) {
          const sx = ((index * 3) % 2 === 0 ? 1 : -1) * (baseX * (0.65 + ((index * 13) % 5) * 0.15));
          const sy = sign * (baseYNum * (0.6 + ((index * 7) % 4) * 0.2));
          const rot = sign * (6 + (index % 3) * 3);
          offsetFrame = {
            ...(phase === "enter" ? from : to),
            x: sx,
            y: sy,
            rotate: rot
          };
        } else {
          offsetFrame = {
            ...(phase === "enter" ? from : to),
            y: formatSignedOffset(rawY, sign, 52)
          };
        }
        const restFrame = phase === "enter" ? to : from;
        const startFrame = phase === "enter" ? offsetFrame : restFrame;
        const endFrame = phase === "enter" ? restFrame : offsetFrame;

        const startT = formatTransform(startFrame, endFrame);
        const endT = formatTransform(endFrame, startFrame);
        unit.style.opacity = phase === "enter" ? "0" : "1";
        unit.style.willChange = hasBlur ? "transform, opacity, filter" : "transform, opacity";
        unit.style.transform = startT;
        unit.style.filter = fBlur > 0 ? fromB : "";

        const kf = {
          transform: [startT, endT],
          opacity: microOpacity
        };
        if (hasBlur) {
          kf.filter = [fromB, toB];
        }

        return startWaapiTween(unit, kf, {
          durationSec: duration,
          delaySec: ranks[index] * stagger,
          easingCss,
          fallbackEase: ease
        });
      });

      if (isRolling && container) {
        animations.push(
          startWaapiTween(
            container,
            {
              transform:
                phase === "enter"
                  ? ["scale(0.94)", "scale(1)"]
                  : ["scale(1)", "scale(0.95)"]
            },
            { durationSec: totalSec, easingCss, fallbackEase: ease }
          )
        );
      }

      try {
        await waitAnimationsWithFallback([...animations, ...pillAnims], totalSec, abortSignal);
      } finally {
        if (phase === "enter" && !abortSignal?.aborted) {
          if (isRolling && container) {
            container.style.transform = "";
          }
          finalizeEnteredWaapiUnits(units, animations, to, formatTransform(to, from), tBlur, 1);
        }
      }
      return;
    }

    if (preset.customRenderer === "enchanted-boxed") {
      const ease = cubicBezier(...spec.easing);
      const staggerShare = units.length > 1 ? 0.3 : 0;
      const duration = totalSec * (1 - staggerShare);
      const stagger = units.length > 1 ? (totalSec * staggerShare) / (units.length - 1) : 0;
      const fromT = formatTransform(from, to);
      const toT = formatTransform(to, from);
      const microOpacity = phase === "enter" ? MICRO_FADE_ENTER_OPACITY : MICRO_FADE_EXIT_OPACITY;
      const tempNodes = [];
      const animations = buildHasBgLinePillAnims(units, phase, duration, stagger, allowOpacityFade);

      units.forEach((pill, index) => {
        const lineUnit = pill.querySelector(".lyric-anim-line") || pill;
        pill.style.position = "relative";
        const box = document.createElement("span");
        box.setAttribute("aria-hidden", "true");
        box.style.cssText =
          "position:absolute;inset:-4px -16px;border-radius:6px;pointer-events:none;z-index:0;border:2px solid var(--lyric-color,#ffffff);background:color-mix(in srgb,var(--lyric-color,#ffffff) 22%,transparent);transform-origin:center center;";
        pill.insertBefore(box, pill.firstChild);
        tempNodes.push(box);

        const delay = index * stagger;
        lineUnit.style.position = "relative";
        lineUnit.style.zIndex = "1";
        lineUnit.style.opacity = phase === "enter" ? "0" : "1";
        lineUnit.style.transform = fromT;

        animations.push(
          animate(
            lineUnit,
            { transform: [fromT, toT], opacity: microOpacity },
            { duration, delay, ease }
          ),
          animate(
            box,
            phase === "enter"
              ? {
                  transform: ["scaleX(0)", "scaleX(1.03)", "scaleX(0)"],
                  opacity: [0, 0.9, 0]
                }
              : {
                  transform: ["scaleX(1)", "scaleX(0)"],
                  opacity: [0.9, 0]
                },
            { duration: duration * 1.02, delay, ease }
          )
        );
      });

      try {
        await waitAnimationsWithFallback(animations, totalSec);
      } finally {
        tempNodes.forEach((n) => n.remove());
        if (phase === "enter") {
          units.forEach((pill) => {
            const lineUnit = pill.querySelector(".lyric-anim-line") || pill;
            lineUnit.style.zIndex = "";
            lineUnit.style.opacity = "1";
          });
        }
      }
      return;
    }

    if (preset.customRenderer === "enchanted-outline") {
      const ease = cubicBezier(...spec.easing);
      const staggerShare = units.length > 1 ? 0.28 : 0;
      const duration = totalSec * (1 - staggerShare);
      const stagger = units.length > 1 ? (totalSec * staggerShare) / (units.length - 1) : 0;
      const fromT = formatTransform(from, to);
      const toT = formatTransform(to, from);
      const microOpacity = phase === "enter" ? MICRO_FADE_ENTER_OPACITY : MICRO_FADE_EXIT_OPACITY;
      const tempNodes = [];
      const animations = buildHasBgLinePillAnims(units, phase, duration, stagger, allowOpacityFade);

      units.forEach((pill, index) => {
        const lineUnit = pill.querySelector(".lyric-anim-line") || pill;
        pill.style.position = "relative";
        const svgNS = "http://www.w3.org/2000/svg";
        const svg = document.createElementNS(svgNS, "svg");
        svg.setAttribute("aria-hidden", "true");
        svg.setAttribute("viewBox", "0 0 100 100");
        svg.setAttribute("preserveAspectRatio", "none");
        svg.style.cssText =
          "position:absolute;inset:-6px -16px;width:calc(100% + 32px);height:calc(100% + 12px);pointer-events:none;overflow:visible;z-index:2;";
        const rect = document.createElementNS(svgNS, "rect");
        rect.setAttribute("x", "1");
        rect.setAttribute("y", "1");
        rect.setAttribute("width", "98");
        rect.setAttribute("height", "98");
        rect.setAttribute("rx", "4");
        rect.setAttribute("fill", "none");
        rect.setAttribute("stroke", "var(--lyric-color, #ffffff)");
        rect.setAttribute("stroke-width", "2.5");
        rect.setAttribute("vector-effect", "non-scaling-stroke");
        rect.setAttribute("pathLength", "100");
        rect.style.strokeDasharray = "100";
        rect.style.strokeDashoffset = phase === "enter" ? "100" : "0";
        svg.appendChild(rect);
        pill.appendChild(svg);
        tempNodes.push(svg);

        const delay = index * stagger;
        const { fontSize, letterSpacing: baseLs } = getBaseMetricsPx(lineUnit);
        const wideLs = baseLs + fontSize * 0.14;
        lineUnit.style.opacity = phase === "enter" ? "0" : "1";
        lineUnit.style.transform = fromT;

        animations.push(
          animate(
            lineUnit,
            {
              transform: [fromT, toT],
              opacity: microOpacity,
              letterSpacing:
                phase === "enter"
                  ? [`${wideLs.toFixed(1)}px`, `${baseLs.toFixed(1)}px`]
                  : [`${baseLs.toFixed(1)}px`, `${wideLs.toFixed(1)}px`]
            },
            { duration, delay, ease }
          ),
          animate(
            rect,
            phase === "enter"
              ? { strokeDashoffset: [100, 0, -100], opacity: [0, 1, 0] }
              : { strokeDashoffset: [0, 100], opacity: [1, 0] },
            { duration: duration * 1.04, delay, ease }
          )
        );
      });

      try {
        await waitAnimationsWithFallback(animations, totalSec);
      } finally {
        tempNodes.forEach((n) => n.remove());
        if (phase === "enter") {
          units.forEach((pill) => {
            const lineUnit = pill.querySelector(".lyric-anim-line") || pill;
            lineUnit.style.letterSpacing = "";
            lineUnit.style.opacity = "1";
          });
        }
      }
      return;
    }

    if (preset.customRenderer === "enchanted-flooded") {
      const ease = cubicBezier(...spec.easing);
      const staggerShare = units.length > 1 ? 0.3 : 0;
      const duration = totalSec * (1 - staggerShare);
      const stagger = units.length > 1 ? (totalSec * staggerShare) / (units.length - 1) : 0;
      const fromT = formatTransform(from, to);
      const toT = formatTransform(to, from);
      const microOpacity = phase === "enter" ? MICRO_FADE_ENTER_OPACITY : MICRO_FADE_EXIT_OPACITY;
      const tempNodes = [];
      const animations = buildHasBgLinePillAnims(units, phase, duration, stagger, allowOpacityFade);

      units.forEach((pill, index) => {
        const lineUnit = pill.querySelector(".lyric-anim-line") || pill;
        pill.style.position = "relative";
        const delay = index * stagger;

        if (phase === "enter") {
          const ghost = lineUnit.cloneNode(true);
          ghost.setAttribute("aria-hidden", "true");
          ghost.style.cssText = `position:absolute;left:${lineUnit.offsetLeft}px;top:${lineUnit.offsetTop}px;width:${lineUnit.offsetWidth}px;height:${lineUnit.offsetHeight}px;pointer-events:none;opacity:0.22;z-index:0;`;
          pill.insertBefore(ghost, pill.firstChild);
          tempNodes.push(ghost);
        }

        lineUnit.style.position = "relative";
        lineUnit.style.zIndex = "1";
        lineUnit.style.opacity = phase === "enter" ? "0" : "1";
        lineUnit.style.clipPath =
          phase === "enter" ? "inset(100% -12% 0% -12%)" : "inset(-10% -12% -10% -12%)";
        lineUnit.style.transform = fromT;

        animations.push(
          animate(
            lineUnit,
            {
              clipPath:
                phase === "enter"
                  ? ["inset(100% -12% 0% -12%)", "inset(-10% -12% -10% -12%)"]
                  : ["inset(-10% -12% -10% -12%)", "inset(100% -12% 0% -12%)"],
              opacity: microOpacity,
              transform: [fromT, toT]
            },
            { duration, delay, ease }
          )
        );
      });

      try {
        await waitAnimationsWithFallback(animations, totalSec);
      } finally {
        tempNodes.forEach((n) => n.remove());
        if (phase === "enter") {
          units.forEach((pill) => {
            const lineUnit = pill.querySelector(".lyric-anim-line") || pill;
            lineUnit.style.clipPath = "";
            lineUnit.style.zIndex = "";
            lineUnit.style.opacity = "1";
          });
        }
      }
      return;
    }

    if (preset.customRenderer === "enchanted-repeat") {
      const ease = cubicBezier(...spec.easing);
      const staggerShare = units.length > 1 ? 0.28 : 0;
      const duration = totalSec * (1 - staggerShare);
      const stagger = units.length > 1 ? (totalSec * staggerShare) / (units.length - 1) : 0;
      const fromT = formatTransform(from, to);
      const toT = formatTransform(to, from);
      const microOpacity = phase === "enter" ? MICRO_FADE_ENTER_OPACITY : MICRO_FADE_EXIT_OPACITY;
      const tempNodes = [];
      const animations = buildHasBgLinePillAnims(units, phase, duration, stagger, allowOpacityFade);

      units.forEach((pill, index) => {
        const lineUnit = pill.querySelector(".lyric-anim-line") || pill;
        lineUnit.style.position = "relative";
        const delay = index * stagger;

        [-34, 34].forEach((offsetY) => {
          const echo = document.createElement("span");
          echo.setAttribute("aria-hidden", "true");
          echo.innerHTML = lineUnit.innerHTML;
          echo.style.cssText =
            "position:absolute;inset:0;pointer-events:none;white-space:inherit;visibility:visible;opacity:0.42;";
          lineUnit.appendChild(echo);
          tempNodes.push(echo);

          animations.push(
            animate(
              echo,
              phase === "enter"
                ? {
                    transform: [`translate3d(0, ${offsetY}px, 0) scale(0.94)`, "translate3d(0, 0px, 0) scale(1)"],
                    opacity: [0, 0.42, 0]
                  }
                : {
                    transform: ["translate3d(0, 0px, 0) scale(1)", `translate3d(0, ${offsetY}px, 0) scale(0.94)`],
                    opacity: [0.42, 0]
                  },
              { duration, delay, ease }
            )
          );
        });

        lineUnit.style.opacity = phase === "enter" ? "0" : "1";
        lineUnit.style.transform = fromT;
        lineUnit.style.clipPath =
          phase === "enter" ? "inset(100% -12% 0% -12%)" : "inset(-10% -12% -10% -12%)";
        animations.push(
          animate(
            lineUnit,
            {
              clipPath:
                phase === "enter"
                  ? ["inset(100% -12% 0% -12%)", "inset(-10% -12% -10% -12%)"]
                  : ["inset(-10% -12% -10% -12%)", "inset(100% -12% 0% -12%)"],
              opacity: microOpacity,
              transform: [fromT, toT]
            },
            { duration, delay, ease }
          )
        );
      });

      try {
        await waitAnimationsWithFallback(animations, totalSec);
      } finally {
        tempNodes.forEach((n) => n.remove());
        if (phase === "enter") {
          units.forEach((pill) => {
            const lineUnit = pill.querySelector(".lyric-anim-line") || pill;
            lineUnit.style.clipPath = "";
            lineUnit.style.opacity = "1";
          });
        }
      }
      return;
    }

    if (preset.customRenderer === "enchanted-sliced") {
      const ease = cubicBezier(...spec.easing);
      const staggerShare = units.length > 1 ? 0.28 : 0;
      const duration = totalSec * (1 - staggerShare);
      const stagger = units.length > 1 ? (totalSec * staggerShare) / (units.length - 1) : 0;
      const rawX = phase === "enter" ? from.x : to.x;
      const negShift = formatSignedOffset(rawX, -1, 108);
      const posShift = formatSignedOffset(rawX, 1, 108);
      const negCss = typeof negShift === "string" ? negShift : `${negShift}px`;
      const posCss = typeof posShift === "string" ? posShift : `${posShift}px`;
      const microOpacity = phase === "enter" ? MICRO_FADE_ENTER_OPACITY : MICRO_FADE_EXIT_OPACITY;
      const tempNodes = [];
      const hiddenHosts = [];
      const clippedPills = [];
      const animations = buildHasBgLinePillAnims(units, phase, duration, stagger, allowOpacityFade);

      units.forEach((pill, index) => {
        const lineUnit = pill.querySelector(".lyric-anim-line") || pill;
        applyMaskClipStyle(pill, "horizontal");
        clippedPills.push(pill);
        lineUnit.style.position = "relative";
        const delay = index * stagger;

        const topHalf = document.createElement("span");
        const bottomHalf = document.createElement("span");
        topHalf.setAttribute("aria-hidden", "true");
        bottomHalf.setAttribute("aria-hidden", "true");
        topHalf.innerHTML = lineUnit.innerHTML;
        bottomHalf.innerHTML = lineUnit.innerHTML;

        topHalf.style.cssText =
          "position:absolute;inset:0;pointer-events:none;white-space:inherit;visibility:visible;opacity:1;clip-path:inset(-18% -18% 50% -18%);";
        bottomHalf.style.cssText =
          "position:absolute;inset:0;pointer-events:none;white-space:inherit;visibility:visible;opacity:1;clip-path:inset(50% -18% -18% -18%);";

        lineUnit.style.visibility = "hidden";
        lineUnit.appendChild(topHalf);
        lineUnit.appendChild(bottomHalf);
        tempNodes.push(topHalf, bottomHalf);
        hiddenHosts.push(lineUnit);

        animations.push(
          animate(
            topHalf,
            phase === "enter"
              ? {
                  transform: [`translate3d(${negCss}, 0, 0)`, "translate3d(0%, 0, 0)"],
                  opacity: microOpacity
                }
              : {
                  transform: ["translate3d(0%, 0, 0)", `translate3d(${negCss}, 0, 0)`],
                  opacity: microOpacity
                },
            { duration, delay, ease }
          ),
          animate(
            bottomHalf,
            phase === "enter"
              ? {
                  transform: [`translate3d(${posCss}, 0, 0)`, "translate3d(0%, 0, 0)"],
                  opacity: microOpacity
                }
              : {
                  transform: ["translate3d(0%, 0, 0)", `translate3d(${posCss}, 0, 0)`],
                  opacity: microOpacity
                },
            { duration, delay, ease }
          )
        );
      });

      try {
        await waitAnimationsWithFallback(animations, totalSec);
      } finally {
        tempNodes.forEach((n) => n.remove());
        clippedPills.forEach((p) => {
          if (phase === "enter") clearMaskClipStyle(p);
        });
        hiddenHosts.forEach((host) => {
          host.style.visibility = phase === "enter" ? "" : "hidden";
        });
      }
      return;
    }

    if (preset.customRenderer === "enchanted-uncover") {
      const ease = cubicBezier(...spec.easing);
      const staggerShare = units.length > 1 ? 0.3 : 0;
      const duration = totalSec * (1 - staggerShare);
      const stagger = units.length > 1 ? (totalSec * staggerShare) / (units.length - 1) : 0;
      const microOpacity = phase === "enter" ? MICRO_FADE_ENTER_OPACITY : MICRO_FADE_EXIT_OPACITY;
      const tempNodes = [];
      const animations = buildHasBgLinePillAnims(units, phase, duration, stagger, allowOpacityFade);

      units.forEach((pill, index) => {
        const lineUnit = pill.querySelector(".lyric-anim-line") || pill;
        pill.style.position = "relative";
        const delay = index * stagger;

        const bar = document.createElement("span");
        bar.setAttribute("aria-hidden", "true");
        bar.style.cssText =
          "position:absolute;top:-4px;bottom:-4px;left:0;width:8px;border-radius:3px;background:var(--lyric-color,#ffffff);box-shadow:0 0 18px var(--lyric-color,#ffffff);pointer-events:none;z-index:2;";
        pill.appendChild(bar);
        tempNodes.push(bar);

        lineUnit.style.opacity = phase === "enter" ? "0" : "1";
        lineUnit.style.clipPath =
          phase === "enter" ? "inset(-15% 100% -15% -12%)" : "inset(-15% -12% -15% -12%)";

        animations.push(
          animate(
            lineUnit,
            {
              clipPath:
                phase === "enter"
                  ? ["inset(-15% 100% -15% -12%)", "inset(-15% -12% -15% -12%)"]
                  : ["inset(-15% -12% -15% -12%)", "inset(-15% 100% -15% -12%)"],
              opacity: microOpacity
            },
            { duration, delay, ease }
          ),
          animate(
            bar,
            phase === "enter"
              ? {
                  left: ["0%", "100%"],
                  scaleY: [0, 1, 1, 0],
                  opacity: [0, 1, 1, 0]
                }
              : {
                  left: ["100%", "0%"],
                  scaleY: [0, 1, 1, 0],
                  opacity: [0, 1, 1, 0]
                },
            { duration, delay, ease }
          )
        );
      });

      try {
        await waitAnimationsWithFallback(animations, totalSec);
      } finally {
        tempNodes.forEach((n) => n.remove());
        if (phase === "enter") {
          units.forEach((pill) => {
            const lineUnit = pill.querySelector(".lyric-anim-line") || pill;
            lineUnit.style.clipPath = "";
            lineUnit.style.opacity = "1";
          });
        }
      }
      return;
    }

    const isStepped = Boolean(spec.stepped);
    const ease = isStepped ? "linear" : cubicBezier(...spec.easing);
    const easingCss = formatEasingCss(spec.easing, isStepped);
    const customStaggerShare =
      typeof spec.staggerShare === "number"
        ? Math.max(0, Math.min(0.8, spec.staggerShare))
        : typeof preset.staggerShare === "number"
        ? Math.max(0, Math.min(0.8, preset.staggerShare))
        : null;
    const staggerShare = units.length > 1 ? (isStepped ? 0.94 : customStaggerShare ?? 0.35) : 0;
    const duration = isStepped
      ? Math.max(0.02, totalSec * (1 - staggerShare))
      : totalSec * (1 - staggerShare);
    const stagger = units.length > 1 ? (totalSec * staggerShare) / (units.length - 1) : 0;
    const ranks = computeStaggerRanks(units.length, preset.staggerMode || "normal");

    const extraKeyframes = Array.isArray(spec.extraKeyframes) && spec.extraKeyframes.length > 0
      ? spec.extraKeyframes
      : null;

    const fromOpacity = allowOpacityFade ? (from.opacity ?? 1) : 1;
    const toOpacity = allowOpacityFade ? (to.opacity ?? 1) : 1;
    const hasExtraBlur = Boolean(extraKeyframes?.some((k) => Number(k?.blur) > 0));
    const fromBlurVal = computeAdaptiveBlur(from.blur, units.length);
    const toBlurVal = computeAdaptiveBlur(to.blur, units.length);
    const hasBlur = fromBlurVal > 0 || toBlurVal > 0 || hasExtraBlur;
    const fromBlur = `blur(${fromBlurVal}px)`;
    const toBlur = `blur(${toBlurVal}px)`;
    const hasClipPath = Boolean(
      from.clipPath || to.clipPath || extraKeyframes?.some((k) => k?.clipPath)
    );
    const fromClipPath = from.clipPath || "inset(0% 0% 0% 0%)";
    const toClipPath = to.clipPath || "inset(0% 0% 0% 0%)";
    const hasMaskSpread = Boolean(
      from.maskSpread !== undefined ||
        to.maskSpread !== undefined ||
        extraKeyframes?.some((k) => k?.maskSpread !== undefined)
    );
    const hasMaskDissolve = Boolean(
      from.maskDissolve !== undefined ||
        to.maskDissolve !== undefined ||
        extraKeyframes?.some((k) => k?.maskDissolve !== undefined)
    );

    // Only intentional discrete presets (typewriter, shared-axis-y) use 1ms instant snap.
    // All smooth presets use either full dissolve (allowOpacityFade) or subtle lead/tail
    // micro-fade so upward/directional exits glide & dissolve smoothly without "kepentok".
    const useMicroFade = !isStepped && !allowOpacityFade;
    const hasAnimatedOpacity = allowOpacityFade || useMicroFade;
    const opacityKeyframes = allowOpacityFade
      ? [fromOpacity, toOpacity]
      : phase === "enter"
      ? MICRO_FADE_ENTER_OPACITY
      : MICRO_FADE_EXIT_OPACITY;

    let waapiKeyframes;
    let fromTransform;
    let toTransform;

    if (extraKeyframes) {
      const built = buildMultiStopKeyframes({
        from,
        to,
        extraKeyframes,
        unitCount: units.length,
        allowOpacityFade,
        hasAnimatedOpacity,
        phase,
        hasBlur,
        hasClipPath,
        hasMaskSpread,
        hasMaskDissolve,
        easingCss
      });
      waapiKeyframes = built.keyframes;
      fromTransform = built.fromTransform;
      toTransform = built.toTransform;
    } else {
      fromTransform = formatTransform(from, to);
      toTransform = formatTransform(to, from);
      waapiKeyframes = {
        transform: [fromTransform, toTransform]
      };
      if (hasBlur) {
        waapiKeyframes.filter = [fromBlur, toBlur];
      }
      if (hasAnimatedOpacity) {
        waapiKeyframes.opacity = opacityKeyframes;
      }
      if (hasClipPath) {
        waapiKeyframes.clipPath = [fromClipPath, toClipPath];
      }
      if (hasMaskSpread) {
        waapiKeyframes["--mask-spread"] = [
          formatMaskPct(from.maskSpread, phase === "enter" ? "0%" : "170%"),
          formatMaskPct(to.maskSpread, phase === "enter" ? "170%" : "0%")
        ];
      }
      if (hasMaskDissolve) {
        waapiKeyframes["--mask-dissolve"] = [
          formatMaskPct(from.maskDissolve, phase === "enter" ? "0%" : "100%"),
          formatMaskPct(to.maskDissolve, phase === "enter" ? "100%" : "0%")
        ];
      }
    }

    const pillAnims = buildPillFadeAnims(
      container,
      units,
      phase,
      totalSec,
      allowOpacityFade,
      isStepped
    );

    const willChangeProp = hasBlur
      ? hasAnimatedOpacity
        ? "transform, opacity, filter"
        : "transform, filter"
      : hasAnimatedOpacity
      ? "transform, opacity"
      : "transform";

    const animations = [];
    const unitTweenAnims = [];
    units.forEach((unit, index) => {
      const delay = ranks[index] * stagger;
      if (from.origin) unit.style.transformOrigin = from.origin;
      unit.style.willChange = willChangeProp;
      unit.style.transform = fromTransform;
      unit.style.filter = fromBlurVal > 0 ? fromBlur : "";
      if (hasClipPath) unit.style.clipPath = fromClipPath;
      if (hasMaskSpread) {
        unit.classList?.add?.("lyric-mask-top-center");
        unit.style.setProperty?.(
          "--mask-spread",
          formatMaskPct(from.maskSpread, phase === "enter" ? "0%" : "170%")
        );
      }
      if (hasMaskDissolve) {
        unit.classList?.add?.("lyric-mask-dissolve");
        unit.style.setProperty?.(
          "--mask-dissolve",
          formatMaskPct(from.maskDissolve, phase === "enter" ? "0%" : "100%")
        );
      }

      if (isStepped) {
        const snap = scheduleInstantOpacitySnap(unit, phase, delay, duration);
        if (snap) animations.push(snap);
      } else {
        unit.style.opacity = String(Array.isArray(waapiKeyframes) ? (waapiKeyframes[0]?.opacity ?? opacityKeyframes[0]) : opacityKeyframes[0]);
      }

      const tween = startWaapiTween(unit, waapiKeyframes, {
        durationSec: duration,
        delaySec: delay,
        easingCss: extraKeyframes ? "linear" : easingCss,
        fallbackEase: ease
      });
      unitTweenAnims.push(tween);
      animations.push(tween);
    });

    await waitAnimationsWithFallback([...animations, ...pillAnims], totalSec, abortSignal);
    if (phase === "enter" && !abortSignal?.aborted) {
      finalizeEnteredWaapiUnits(units, unitTweenAnims, to, toTransform, toBlurVal, toOpacity);
      if (container && typeof container.querySelectorAll === "function") {
        container.querySelectorAll(".lyric-line-pill.has-line-bg").forEach((pill) => {
          pill.style.opacity = "1";
        });
      }
      for (const pa of pillAnims) {
        try {
          pa?.cancel?.();
        } catch (_) {}
      }
    }
  } finally {
    if (phase === "enter" && !abortSignal?.aborted) {
      if (maskTargets.length > 0) {
        maskTargets.forEach((el) => {
          clearMaskClipStyle(el);
        });
      }
      if (container && typeof container.querySelectorAll === "function") {
        container.querySelectorAll(".lyric-line-pill.has-line-bg").forEach((pill) => {
          pill.style.opacity = "1";
        });
      }
      units.forEach((unit) => {
        if (unit?.classList?.contains("has-line-bg")) {
          unit.style.opacity = "1";
        }
      });
    }
    onFinished();
  }
}
