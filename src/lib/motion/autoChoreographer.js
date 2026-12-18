/**
 * Offline Smart Choreography Generator (Option A)
 * Analyzes song section (Verse/Pre-Chorus/Chorus/Bridge/Tag), detects Hero Words,
 * splits lines into Build-Up or Sequential Phrases, and generates creative, varied
 * After Effects-style motion specs deterministically using a seed (supports instant Re-roll).
 */

import {
  createDefaultSlideSpec,
  computeTextHash,
  normalizeLyricText,
  ENTRANCE_TYPES,
  RESOLUME_V2_ENTRANCE_TYPES
} from "./motionSchema.js";
import { getStylePackById } from "./stylePacks.js";

const HERO_KEYWORDS = new Set([
  // Indonesian worship/praise emphasis words
  "yesus", "tuhan", "allah", "allahku", "raja", "mulia", "dahsyat", "berkuasa",
  "kuasa", "kasih", "api", "kudus", "agung", "layak", "dunia", "semesta",
  "surga", "sorga", "kemuliaan", "terpujilah", "serukan", "namamu", "nama-mu",
  "tertinggi", "segalanya", "selamanya", "s'lamanya", "ajaib", "setia", "percaya",
  "menang", "kemenangan", "terang", "cahaya", "hidup", "hidupku", "kuatku",
  "penyelamat", "juruselamat", "bapa", "roh", "haleluya", "hosana", "amin",
  "pujian", "sembah", "disembah", "dipuji", "taranya", "tiada", "bertahta",
  "nyalakan", "bakar", "hati", "hatiku", "jiwaku", "utus", "langkahku",
  // English worship/praise emphasis words
  "jesus", "lord", "god", "king", "glory", "holy", "fire", "power", "praise",
  "worthy", "forever", "almighty", "savior", "saviour", "grace", "love",
  "miracle", "maker", "light", "heaven", "reign", "hallelujah", "hosanna",
  "name", "higher", "victory", "strong", "spirit", "father"
]);

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function classifySongSection(groupName = "") {
  const g = String(groupName || "").toLowerCase();
  if (/pre[\s-]*chorus|pre[\s-]*reff/.test(g)) return "prechorus";
  if (/chorus|reff|refrain/.test(g)) return "chorus";
  if (/bridge|jembatan/.test(g)) return "bridge";
  if (/tag|ending|outro|coda/.test(g)) return "tag";
  if (/intro|interlude|inst/.test(g)) return "intro";
  return "verse";
}

function cleanWordToken(word) {
  return String(word || "")
    .toLowerCase()
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
}

export function detectHeroWordIndices(words, section = "verse") {
  if (!Array.isArray(words) || words.length === 0) return new Set();
  const heroes = new Set();

  words.forEach((w, idx) => {
    const clean = cleanWordToken(w);
    if (clean && HERO_KEYWORDS.has(clean)) {
      heroes.add(idx);
    }
  });

  // Cap hero words per phrase to maintain strong typographic hierarchy
  if (heroes.size > 2) {
    const picked = [...heroes].slice(-2);
    return new Set(picked);
  }

  // Fallback: pick the most impactful word (longest >= 5 chars, or last word)
  if (heroes.size === 0) {
    let bestIdx = words.length - 1;
    let bestScore = -1;
    words.forEach((w, idx) => {
      const clean = cleanWordToken(w);
      const len = clean.length;
      const posBonus = idx === words.length - 1 ? 2 : 0;
      const score = len + posBonus;
      if (score > bestScore && len >= 4) {
        bestScore = score;
        bestIdx = idx;
      }
    });
    if (section === "chorus" || section === "bridge" || section === "tag" || words.length >= 2) {
      heroes.add(bestIdx);
    }
  }

  return heroes;
}

/**
 * Build timed phrases and word tokens from slide text + BPM + phraseMode.
 */
export function buildSlidePhrases(
  text,
  {
    section = "verse",
    bpm = 76,
    phraseMode = "build-up",
    staggerSec = 0.14
  } = {}
) {
  const cleanText = normalizeLyricText(text);
  const rawLines = cleanText
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  if (rawLines.length === 0) {
    return { phrases: [], totalDurationSec: 3.0 };
  }

  const beatSec = 60 / Math.max(45, Math.min(200, Number(bpm) || 76));
  const wordStep = Math.max(0.08, Math.min(0.45, staggerSec || beatSec * 0.28));

  // In sequential mode with >= 3 lines, group into 2-line phrases (like Resolume clips).
  // Both build-up and push-up keep every line as its own phrase for independent timeline/Whisper control.
  let phraseGroups = [];
  if (phraseMode === "sequential" && rawLines.length >= 3) {
    for (let i = 0; i < rawLines.length; i += 2) {
      phraseGroups.push(rawLines.slice(i, i + 2).join("\n"));
    }
  } else if (phraseMode === "sequential" && rawLines.length === 2) {
    phraseGroups = [rawLines[0], rawLines[1]];
  } else {
    // build-up & push-up: each line stays its own phrase
    phraseGroups = rawLines;
  }

  let cursor = 0.12;
  const phrases = phraseGroups.map((phraseText, pIdx) => {
    const lines = phraseText.split("\n").map((l) => l.trim()).filter(Boolean);
    const flatWords = [];
    lines.forEach((line, lineIdx) => {
      const tokens = line.split(/\s+/).filter(Boolean);
      tokens.forEach((tok) => {
        flatWords.push({ text: tok, lineIndex: lineIdx });
      });
    });

    const phraseStart = Number(cursor.toFixed(2));
    let wordCursor = phraseStart;

    const words = flatWords.map((item, wIdx) => {
      // Do not auto-select Hero Words by default; user picks accent words manually in Inspector
      const isHero = false;
      const wStart = Number(wordCursor.toFixed(2));
      const wDur = Number(
        (isHero ? Math.max(0.42, wordStep * 2.2) : Math.max(0.28, wordStep * 1.4)).toFixed(2)
      );
      wordCursor += isHero ? wordStep * 1.25 : wordStep;
      return {
        id: `p${pIdx}-w${wIdx}`,
        text: item.text,
        lineIndex: item.lineIndex,
        isHero,
        startTime: wStart,
        duration: wDur,
        colorOverride: "",
        scaleOverride: 1
      };
    });

    const entranceSpan = Math.max(0.55, wordCursor - phraseStart + 0.35);
    const phraseDuration =
      phraseMode === "sequential"
        ? Number(Math.max(1.8, entranceSpan + beatSec * 1.6).toFixed(2))
        : Number(Math.max(1.2, entranceSpan).toFixed(2));

    if (phraseMode === "sequential") {
      cursor = phraseStart + phraseDuration + 0.15;
    } else if (phraseMode === "push-up") {
      // Short breathing gap so the current line settles at center before the next line pushes it up
      cursor = wordCursor + Math.max(0.38, Math.min(0.65, beatSec * 0.55));
    } else {
      cursor = wordCursor + Math.min(0.42, beatSec * 0.4);
    }

    return {
      id: `phrase-${pIdx + 1}`,
      text: phraseText,
      startTime: phraseStart,
      duration: phraseDuration,
      independent: false,
      styleOverride: {},
      ...(phraseMode === "push-up" && pIdx < phraseGroups.length - 1
        ? { pushUpAtSec: Number((phraseStart + phraseDuration * 0.75).toFixed(2)) }
        : {}),
      ...(phraseMode === "push-up" && pIdx > 0 ? { pushJoinPrev: false } : {}),
      words
    };
  });

  const lastPhrase = phrases[phrases.length - 1];
  const naturalEnd = lastPhrase ? lastPhrase.startTime + lastPhrase.duration : 2.5;
  const totalDurationSec = Number(Math.max(3.2, naturalEnd + 1.6).toFixed(2));

  return { phrases, totalDurationSec };
}

/**
 * Generate a complete AE-style choreography for a single slide.
 */
export function generateSlideChoreography(slideInput, stylePackId, options = {}) {
  const pack = getStylePackById(stylePackId || slideInput?.stylePackId);
  const index = Number(slideInput?.index ?? 0);
  const seed = Number.isFinite(options.seed)
    ? options.seed
    : (index + 1) * 7919 + computeTextHash(slideInput?.text || "").split("").reduce((a, c) => a + c.charCodeAt(0), 0);
  const rand = mulberry32(seed);

  const section = classifySongSection(slideInput?.groupName);
  const bpm = Number(options.bpm || pack.defaultBpm || 80);

  const base = createDefaultSlideSpec({
    slideId: slideInput?.slideId || slideInput?.uuid || `slide-${index + 1}`,
    slideUuid: slideInput?.slideUuid || slideInput?.uuid || "",
    index,
    groupName: slideInput?.groupName || "Verse",
    label: slideInput?.label || "",
    text: slideInput?.text || ""
  });

  // Choose layout from section preference with deterministic variety
  const candidates =
    pack.sectionLayouts?.[section] ||
    pack.sectionLayouts?.verse || ["centered-hero"];
  const layoutMode = candidates[Math.floor(rand() * candidates.length) % candidates.length];

  // Vary entrance slightly on non-primary slides so consecutive slides feel handcrafted
  const isHighEnergy = section === "chorus" || section === "bridge" || section === "tag";
  let entranceType = pack.animation.entranceType;
  if (!pack.lockEntrance && options.allowVariation !== false && rand() > 0.62) {
    const altPool = isHighEnergy
      ? [
          "pop-slam",
          "perspective-slam",
          "track-matte-split",
          "echo-expand",
          "turbulent-morph",
          "char-stretch-snap",
          "outline-ignite",
          "glitch-block-reveal"
        ]
      : [
          "blur-rise",
          "track-matte-up",
          "tracking-contract",
          "cross-dissolve",
          "kinetic-slide-left",
          "char-rack-focus",
          "italic-expand"
        ];
    const allEntrances = [...ENTRANCE_TYPES, ...RESOLUME_V2_ENTRANCE_TYPES];
    const validPool = altPool.filter((id) => allEntrances.some((e) => e.id === id));
    if (validPool.length > 0) {
      entranceType = validPool[Math.floor(rand() * validPool.length)];
    }
  }

  // Decide Build-Up vs Sequential Phrase automatically for 3+ line slides
  const lineCount = base.text.split("\n").filter((l) => l.trim()).length;
  const phraseMode =
    options.phraseMode ||
    (lineCount >= 4 && rand() > 0.35 ? "sequential" : "build-up");

  // Scale visual energy by section
  const energyBoost = isHighEnergy ? 1.18 : section === "prechorus" ? 1.08 : 0.94;
  const fontSize = Math.round(
    pack.typography.fontSize *
      (lineCount >= 4 && phraseMode !== "sequential" ? 0.84 : lineCount <= 2 ? 1.08 : 1.0) *
      (isHighEnergy ? 1.06 : 1.0)
  );

  const staggerSec = pack.exactVfx
    ? Number(pack.animation.staggerSec ?? 0.1)
    : Number(
        Math.max(0.07, pack.animation.staggerSec * (isHighEnergy ? 0.88 : 1.05)).toFixed(2)
      );

  const { phrases, totalDurationSec } = buildSlidePhrases(base.text, {
    section,
    bpm,
    phraseMode,
    staggerSec
  });

  return {
    ...base,
    stylePackId: pack.id,
    layoutMode,
    phraseMode,
    bpm,
    seed,
    totalDurationSec,
    holdDurationSec: 1.6,
    fps: Number(options.fps || 30),
    typography: {
      ...base.typography,
      ...pack.typography,
      fontSize
    },
    transform: {
      offsetX: 0,
      offsetY: 0,
      rotation: layoutMode === "playful-tilt" ? (rand() > 0.5 ? -2.2 : 2.2) : 0
    },
    animation: {
      ...base.animation,
      ...pack.animation,
      entranceType,
      staggerSec
    },
    effects: {
      ...base.effects,
      ...pack.effects,
      glowIntensity: pack.exactVfx
        ? Number(pack.effects.glowIntensity || 0)
        : Math.round((pack.effects.glowIntensity || 0) * energyBoost),
      rgbSplit: pack.exactVfx
        ? Number(pack.effects.rgbSplit || 0)
        : Number(((pack.effects.rgbSplit || 0) * energyBoost).toFixed(1)),
      echoCount:
        layoutMode === "echo-stack"
          ? Math.max(2, pack.effects.echoCount || 2)
          : pack.effects.echoCount || 0
    },
    idle: {
      ...pack.idle
    },
    phrases
  };
}

/**
 * Generate full song choreography across all slides while ensuring adjacent slides stay varied.
 */
export function generateSongChoreography(slides, stylePackId, options = {}) {
  const baseSeed = Number.isFinite(options.seed)
    ? options.seed
    : Math.floor(Date.now() % 100000);

  return (slides || []).map((slide, idx) =>
    generateSlideChoreography(
      {
        ...slide,
        index: idx
      },
      stylePackId,
      {
        ...options,
        seed: baseSeed + idx * 104729
      }
    )
  );
}

/**
 * Non-destructive ProPresenter slide sync:
 * - Unchanged slides remain 100% untouched (styles, timeline, WebM cache).
 * - Edited slides (e.g., 1 line split into 2 lines or typo fixed) preserve ALL
 *   slide-level edits (typography, layout, animation, effects, idle, transform,
 *   audioStartSec, duration) while rebuilding only `phrases` for the new text.
 * - New slides inherit the song's stylePackId & bpm.
 */
export function syncSlidesFromProPresenter(existingSong, incomingSlides = []) {
  const prevSlides = Array.isArray(existingSong?.slides) ? existingSong.slides : [];
  const nextIncoming = Array.isArray(incomingSlides) ? incomingSlides : [];
  const usedPrevIndices = new Set();

  // First reserve exact UUID matches so shifted indices don't steal another slide's UUID
  const uuidToPrevIdx = new Map();
  prevSlides.forEach((s, i) => {
    const u = String(s?.slideUuid || "").toLowerCase();
    if (u && !uuidToPrevIdx.has(u)) uuidToPrevIdx.set(u, i);
  });
  const incomingUuids = new Set(
    nextIncoming.map((p) => String(p?.uuid || "").toLowerCase()).filter(Boolean)
  );

  let unchangedCount = 0;
  let updatedCount = 0;
  let addedCount = 0;

  const syncedSlides = nextIncoming.map((pSlide, idx) => {
    const pUuid = String(pSlide?.uuid || "").toLowerCase();
    let matchedIdx = -1;
    if (pUuid && uuidToPrevIdx.has(pUuid) && !usedPrevIndices.has(uuidToPrevIdx.get(pUuid))) {
      matchedIdx = uuidToPrevIdx.get(pUuid);
    } else if (
      idx < prevSlides.length &&
      !usedPrevIndices.has(idx) &&
      (!prevSlides[idx]?.slideUuid || !incomingUuids.has(String(prevSlides[idx].slideUuid).toLowerCase()))
    ) {
      matchedIdx = idx;
    }

    const prevSlide = matchedIdx >= 0 ? prevSlides[matchedIdx] : null;
    if (matchedIdx >= 0) usedPrevIndices.add(matchedIdx);

    const cleanText = normalizeLyricText(pSlide?.text || "");
    const newTextHash = computeTextHash(cleanText);
    const nextGroupName = String(pSlide?.groupName || prevSlide?.groupName || "Verse").trim() || "Verse";
    const nextLabel = String(pSlide?.label || "").trim();

    if (prevSlide && prevSlide.textHash === newTextHash) {
      unchangedCount++;
      return {
        ...prevSlide,
        index: idx,
        slideUuid: pUuid || prevSlide.slideUuid || "",
        groupName: nextGroupName,
        label: nextLabel
      };
    }

    if (prevSlide) {
      updatedCount++;
      const rebuilt = buildSlidePhrases(cleanText, {
        section: classifySongSection(nextGroupName),
        bpm: prevSlide.bpm || existingSong?.bpm || 80,
        phraseMode: prevSlide.phraseMode || "build-up",
        staggerSec: prevSlide.animation?.staggerSec
      });
      const prevPhrases = Array.isArray(prevSlide.phrases) ? prevSlide.phrases : [];
      const mergedPhrases = rebuilt.phrases.map((newPh, pIdx) => {
        const oldPh = prevPhrases[pIdx];
        if (!oldPh) return newPh;
        return {
          ...newPh,
          ...(Number.isFinite(Number(oldPh.offsetX)) ? { offsetX: Number(oldPh.offsetX) } : {}),
          ...(Number.isFinite(Number(oldPh.offsetY)) ? { offsetY: Number(oldPh.offsetY) } : {}),
          ...(oldPh.independent
            ? {
                independent: true,
                styleOverride: oldPh.styleOverride ? JSON.parse(JSON.stringify(oldPh.styleOverride)) : {}
              }
            : {})
        };
      });

      const wasRendered = prevSlide.renderState?.status === "rendered";
      return {
        ...prevSlide,
        index: idx,
        slideUuid: pUuid || prevSlide.slideUuid || "",
        groupName: nextGroupName,
        label: nextLabel,
        text: cleanText,
        textHash: newTextHash,
        phrases: mergedPhrases,
        totalDurationSec: Math.max(
          Number(prevSlide.totalDurationSec || 0),
          Number(rebuilt.totalDurationSec || 4.5)
        ),
        renderState: {
          ...(prevSlide.renderState || {}),
          status: wasRendered ? "stale" : prevSlide.renderState?.status || "draft"
        }
      };
    }

    addedCount++;
    return generateSlideChoreography(
      { ...pSlide, index: idx },
      existingSong?.stylePackId || "worship-cinema-glow",
      { bpm: existingSong?.bpm || 80 }
    );
  });

  const removedCount = Math.max(0, prevSlides.length - usedPrevIndices.size);
  return {
    slides: syncedSlides,
    unchangedCount,
    updatedCount,
    addedCount,
    removedCount
  };
}
