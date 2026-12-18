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
  normalizeLyricMatchKey,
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

function clonePhraseStyleOverride(ov) {
  if (!ov || typeof ov !== "object") return {};
  return JSON.parse(JSON.stringify(ov));
}

function getDefaultPushUpAtSec(phrase) {
  const start = Math.max(0, Number(phrase?.startTime ?? 0));
  const dur = Math.max(0.2, Number(phrase?.duration ?? 1.2));
  return Number((start + dur * 0.75).toFixed(2));
}

function rescaleWordsIntoWindow(words, startTime, duration) {
  const list = Array.isArray(words) ? words : [];
  if (list.length === 0) return list;
  const safeStart = Math.max(0, Number(startTime) || 0);
  const safeDur = Math.max(0.2, Number(duration) || 1.2);
  const step = list.length > 1 ? (safeDur * 0.58) / (list.length - 1) : 0;
  const wordAnimDur = Math.max(
    0.18,
    Math.min(safeDur, list.length === 1 ? safeDur : safeDur * 0.48)
  );
  return list.map((w, i) => ({
    ...w,
    startTime: Number((safeStart + i * step).toFixed(2)),
    duration: Number(wordAnimDur.toFixed(2))
  }));
}

function copyWordStyleProps(newWord, oldWord) {
  return {
    ...newWord,
    isHero: Boolean(oldWord?.isHero),
    colorOverride: oldWord?.colorOverride || "",
    scaleOverride: Number.isFinite(Number(oldWord?.scaleOverride))
      ? Number(oldWord.scaleOverride)
      : 1
  };
}

function mergePhraseWords(newWords, oldWords, targetStart, targetDur, preserveOldTiming = true) {
  const nextList = Array.isArray(newWords) ? newWords : [];
  const prevList = Array.isArray(oldWords) ? oldWords : [];
  if (nextList.length === 0) return [];
  if (prevList.length === 0) {
    return rescaleWordsIntoWindow(nextList, targetStart, targetDur);
  }

  // Exact word-count match (e.g. typo fix / capitalization): preserve styles & word timings 1:1
  if (nextList.length === prevList.length) {
    return nextList.map((nw, i) => {
      const ow = prevList[i];
      const merged = copyWordStyleProps(nw, ow);
      if (
        preserveOldTiming &&
        Number.isFinite(Number(ow?.startTime)) &&
        Number.isFinite(Number(ow?.duration))
      ) {
        return {
          ...merged,
          startTime: Number(ow.startTime),
          duration: Number(ow.duration)
        };
      }
      return merged;
    });
  }

  // Different word count: carry over Hero/color/scale flags by sequential token match, then rescale
  let oldCursor = 0;
  const styled = nextList.map((nw) => {
    const key = cleanWordToken(nw.text);
    if (!key) return nw;
    for (let j = oldCursor; j < prevList.length; j++) {
      if (cleanWordToken(prevList[j]?.text) === key) {
        oldCursor = j + 1;
        return copyWordStyleProps(nw, prevList[j]);
      }
    }
    return nw;
  });
  return rescaleWordsIntoWindow(styled, targetStart, targetDur);
}

function applyPushUpDefaultsToPhrases(phrases, isPushUp) {
  if (!isPushUp) return phrases;
  return phrases.map((ph, idx) => {
    const next = { ...ph };
    if (idx < phrases.length - 1 && !Number.isFinite(Number(next.pushUpAtSec))) {
      next.pushUpAtSec = getDefaultPushUpAtSec(next);
    }
    if (idx > 0 && typeof next.pushJoinPrev !== "boolean") {
      next.pushJoinPrev = false;
    }
    return next;
  });
}

function computePhrasesMinDuration(phrases) {
  let maxEnd = 1.2;
  for (const p of phrases || []) {
    const end = Math.max(0, Number(p?.startTime ?? 0)) + Math.max(0.2, Number(p?.duration ?? 1.0));
    if (end > maxEnd) maxEnd = end;
  }
  return Number((maxEnd + 0.3).toFixed(2));
}

function splitPhraseIntoLineEntries(phrase, phraseIdx) {
  const lines = String(phrase?.text || "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const allWords = Array.isArray(phrase?.words) ? phrase.words : [];
  const phStart = Math.max(0, Number(phrase?.startTime ?? 0));
  const phDur = Math.max(0.25, Number(phrase?.duration ?? 1.2));
  const phEnd = phStart + phDur;
  const share = phDur / lines.length;

  let wordCursor = 0;
  return lines.map((lineText, localIdx) => {
    let lineWords = allWords.filter((w) => (w?.lineIndex ?? 0) === localIdx);
    if (lineWords.length === 0 && allWords.length > 0 && lines.length > 1) {
      const tokenCount = lineText.split(/\s+/).filter(Boolean).length;
      lineWords = allWords.slice(wordCursor, wordCursor + tokenCount);
      wordCursor += tokenCount;
    } else {
      wordCursor += lineWords.length;
    }

    let lineStart = phStart + localIdx * share;
    let lineEnd = localIdx === lines.length - 1 ? phEnd : phStart + (localIdx + 1) * share;
    let wordsNeedRescale = false;
    if (lines.length === 1) {
      // Single-line phrase: trust the phrase bar's own startTime/duration directly
      lineStart = phStart;
      lineEnd = phEnd;
      if (lineWords.length > 0) {
        let minW = Infinity;
        let maxW = -Infinity;
        for (const w of lineWords) {
          const ws = Number(w?.startTime);
          const wd = Number(w?.duration);
          if (Number.isFinite(ws)) {
            if (ws < minW) minW = ws;
            const we = ws + (Number.isFinite(wd) && wd > 0 ? wd : 0.28);
            if (we > maxW) maxW = we;
          }
        }
        if (
          !Number.isFinite(minW) ||
          !Number.isFinite(maxW) ||
          minW < phStart - 0.05 ||
          maxW > phEnd + 0.05
        ) {
          wordsNeedRescale = true;
        }
      }
    } else if (lineWords.length > 0) {
      let minW = Infinity;
      let maxW = -Infinity;
      for (const w of lineWords) {
        const ws = Number(w?.startTime);
        const wd = Number(w?.duration);
        if (Number.isFinite(ws)) {
          if (ws < minW) minW = ws;
          const we = ws + (Number.isFinite(wd) && wd > 0 ? wd : 0.28);
          if (we > maxW) maxW = we;
        }
      }
      if (Number.isFinite(minW) && Number.isFinite(maxW) && maxW > minW) {
        lineStart = Math.max(0, minW);
        lineEnd = Math.max(lineStart + 0.25, maxW);
      }
    }

    return {
      lineText,
      normKey: normalizeLyricMatchKey(lineText),
      sourcePhraseIdx: phraseIdx,
      sourcePhrase: phrase,
      words: lineWords,
      wordsNeedRescale,
      lineStart: Number(lineStart.toFixed(2)),
      lineEnd: Number(lineEnd.toFixed(2))
    };
  });
}

/**
 * Switch a slide's phraseMode (build-up / sequential / push-up) WITHOUT wiping
 * Inspector overrides, Hero words, canvas offsets, timeline timing, push-up markers,
 * or Work Area totalDurationSec.
 */
export function switchSlidePhraseMode(slide, nextMode, selectedPhraseIdx = null) {
  if (!slide) return { slide, selectedPhraseIdx: null };
  const targetMode =
    nextMode === "sequential" || nextMode === "push-up" ? nextMode : "build-up";
  const prevMode = slide.phraseMode || "build-up";
  const prevPhrases = Array.isArray(slide.phrases) ? slide.phrases : [];

  if (prevMode === targetMode && prevPhrases.length > 0) {
    return {
      slide,
      selectedPhraseIdx:
        selectedPhraseIdx !== null && selectedPhraseIdx < prevPhrases.length
          ? selectedPhraseIdx
          : null
    };
  }

  const rebuilt = buildSlidePhrases(slide.text, {
    section: classifySongSection(slide.groupName),
    bpm: slide.bpm,
    phraseMode: targetMode,
    staggerSec: slide.animation?.staggerSec
  });

  // Case 1: Same phrase layout (build-up <-> push-up, or any 1-2 line slide) -> 100% lossless
  const sameStructure =
    prevPhrases.length === rebuilt.phrases.length &&
    prevPhrases.every(
      (ph, idx) =>
        normalizeLyricMatchKey(ph?.text || "") ===
        normalizeLyricMatchKey(rebuilt.phrases[idx]?.text || "")
    );

  if (sameStructure) {
    const nextPhrases = applyPushUpDefaultsToPhrases(prevPhrases, targetMode === "push-up");
    const safeSel =
      selectedPhraseIdx !== null &&
      selectedPhraseIdx >= 0 &&
      selectedPhraseIdx < nextPhrases.length
        ? selectedPhraseIdx
        : null;
    return {
      slide: {
        ...slide,
        phraseMode: targetMode,
        phrases: nextPhrases
      },
      selectedPhraseIdx: safeSel
    };
  }

  // Case 2: Grouping changed (3+ lines switching between 1-line and 2-line phrases)
  const prevLines = [];
  prevPhrases.forEach((ph, pIdx) => {
    prevLines.push(...splitPhraseIntoLineEntries(ph, pIdx));
  });

  const rebuiltLineCounts = rebuilt.phrases.map(
    (ph) =>
      String(ph?.text || "")
        .split("\n")
        .map((l) => l.trim())
        .filter(Boolean).length || 1
  );
  const totalRebuiltLines = rebuiltLineCounts.reduce((a, b) => a + b, 0);

  let nextPhrases;
  let nextSelectedIdx = null;

  if (prevLines.length === totalRebuiltLines && totalRebuiltLines > 0) {
    let lineCursor = 0;
    const oldPhraseToNewIdx = new Map();

    nextPhrases = rebuilt.phrases.map((newPh, newIdx) => {
      const count = rebuiltLineCounts[newIdx];
      const slice = prevLines.slice(lineCursor, lineCursor + count);
      lineCursor += count;

      for (const entry of slice) {
        if (!oldPhraseToNewIdx.has(entry.sourcePhraseIdx)) {
          oldPhraseToNewIdx.set(entry.sourcePhraseIdx, newIdx);
        }
      }

      const firstSrc = slice[0]?.sourcePhrase || null;
      const indepSrc = slice.find((e) => e.sourcePhrase?.independent)?.sourcePhrase || null;
      const startTime = Number(
        Math.max(
          0,
          Number.isFinite(slice[0]?.lineStart)
            ? slice[0].lineStart
            : Number(newPh.startTime ?? 0.12)
        ).toFixed(2)
      );
      let maxEnd = startTime + 0.5;
      for (const e of slice) {
        if (Number.isFinite(e.lineEnd) && e.lineEnd > maxEnd) maxEnd = e.lineEnd;
      }
      const duration = Number(Math.max(0.25, maxEnd - startTime).toFixed(2));

      // Rebuild words keeping exact lineIndex, Hero flags, overrides, and timestamps
      const mergedWords = [];
      let flatWordIdx = 0;
      slice.forEach((entry, localLineIdx) => {
        if (entry.words.length > 0) {
          const lineDur = Math.max(0.25, entry.lineEnd - entry.lineStart);
          const sourceWords = entry.wordsNeedRescale
            ? rescaleWordsIntoWindow(entry.words, entry.lineStart, lineDur)
            : entry.words;
          for (const w of sourceWords) {
            mergedWords.push({
              ...w,
              id: `p${newIdx}-w${flatWordIdx++}`,
              lineIndex: localLineIdx
            });
          }
        } else {
          const fallbackWords = (newPh.words || []).filter((w) => (w.lineIndex ?? 0) === localLineIdx);
          const lineDur = Math.max(0.25, entry.lineEnd - entry.lineStart);
          const rescaled = rescaleWordsIntoWindow(fallbackWords, entry.lineStart, lineDur);
          for (const w of rescaled) {
            mergedWords.push({
              ...w,
              id: `p${newIdx}-w${flatWordIdx++}`,
              lineIndex: localLineIdx
            });
          }
        }
      });

      const phraseOut = {
        ...newPh,
        startTime,
        duration,
        words: mergedWords.length > 0 ? mergedWords : newPh.words,
        ...(Number.isFinite(Number(firstSrc?.offsetX)) ? { offsetX: Number(firstSrc.offsetX) } : {}),
        ...(Number.isFinite(Number(firstSrc?.offsetY)) ? { offsetY: Number(firstSrc.offsetY) } : {}),
        independent: Boolean(indepSrc),
        styleOverride: indepSrc ? clonePhraseStyleOverride(indepSrc.styleOverride) : {}
      };
      return phraseOut;
    });

    if (selectedPhraseIdx !== null && oldPhraseToNewIdx.has(selectedPhraseIdx)) {
      nextSelectedIdx = oldPhraseToNewIdx.get(selectedPhraseIdx);
    }
  } else {
    nextPhrases = mergeRebuiltPhrasesWithPrevious(slide, rebuilt.phrases);
    if (selectedPhraseIdx !== null && nextPhrases.length > 0) {
      nextSelectedIdx = Math.min(Math.max(0, selectedPhraseIdx), nextPhrases.length - 1);
    }
  }

  nextPhrases = applyPushUpDefaultsToPhrases(nextPhrases, targetMode === "push-up");
  const prevTotal = Number(slide.totalDurationSec || 0);
  const minNeeded = Math.min(30, computePhrasesMinDuration(nextPhrases));
  const nextTotalDur = Math.max(prevTotal || Number(rebuilt.totalDurationSec || 4.5), minNeeded);

  return {
    slide: {
      ...slide,
      phraseMode: targetMode,
      phrases: nextPhrases,
      totalDurationSec: Number(nextTotalDur.toFixed(2))
    },
    selectedPhraseIdx: nextSelectedIdx
  };
}

/**
 * Apply a new Style Pack's visual preset (typography, layout, animation, effects, idle)
 * while preserving the slide's phraseMode, BPM, timeline bars, word timings, Hero words,
 * push-up markers/joins, line offsets, Work Area duration, and audio alignment metadata.
 */
export function applyStylePackToSlide(slide, packId, options = {}) {
  if (!slide) return slide;
  const targetPhraseMode = slide.phraseMode || "build-up";
  const targetBpm = Number(slide.bpm || options.bpm || 80);

  const fresh = generateSlideChoreography(
    {
      slideId: slide.slideId,
      slideUuid: slide.slideUuid,
      index: slide.index,
      groupName: slide.groupName,
      label: slide.label,
      text: slide.text
    },
    packId,
    {
      ...options,
      bpm: targetBpm,
      phraseMode: targetPhraseMode
    }
  );

  const prevPhrases = Array.isArray(slide.phrases) ? slide.phrases : [];
  const sameStructure =
    prevPhrases.length > 0 &&
    prevPhrases.length === fresh.phrases.length &&
    prevPhrases.every(
      (ph, idx) =>
        normalizeLyricMatchKey(ph?.text || "") ===
        normalizeLyricMatchKey(fresh.phrases[idx]?.text || "")
    );

  let nextPhrases;
  if (sameStructure) {
    nextPhrases = prevPhrases.map((ph) => {
      const hasOffsetX = Number.isFinite(Number(ph.offsetX ?? ph.styleOverride?.offsetX));
      const hasOffsetY = Number.isFinite(Number(ph.offsetY ?? ph.styleOverride?.offsetY));
      return {
        ...ph,
        ...(hasOffsetX ? { offsetX: Number(ph.offsetX ?? ph.styleOverride?.offsetX) } : {}),
        ...(hasOffsetY ? { offsetY: Number(ph.offsetY ?? ph.styleOverride?.offsetY) } : {}),
        independent: false,
        styleOverride: {}
      };
    });
    nextPhrases = applyPushUpDefaultsToPhrases(nextPhrases, targetPhraseMode === "push-up");
  } else {
    nextPhrases = fresh.phrases;
  }

  const prevTotal = Number(slide.totalDurationSec || 0);
  const nextTotalDur =
    prevTotal > 0 ? prevTotal : Number(fresh.totalDurationSec || 4.5);
  const nextHoldDur = Number.isFinite(Number(slide.holdDurationSec))
    ? Number(slide.holdDurationSec)
    : fresh.holdDurationSec;

  return {
    ...fresh,
    phraseMode: targetPhraseMode,
    bpm: targetBpm,
    totalDurationSec: nextTotalDur,
    holdDurationSec: nextHoldDur,
    transform: {
      ...fresh.transform,
      offsetX: Number(slide.transform?.offsetX || 0),
      offsetY: Number(slide.transform?.offsetY || 0)
    },
    phrases: nextPhrases,
    audioStartSec: slide.audioStartSec,
    ...(typeof slide.audioStartManual === "boolean"
      ? { audioStartManual: slide.audioStartManual }
      : {}),
    ...(typeof slide.whisperMatched === "boolean"
      ? { whisperMatched: slide.whisperMatched }
      : {}),
    renderState: slide.renderState
  };
}

function getCharBigramDice(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;
  const counts = new Map();
  for (let i = 0; i < a.length - 1; i++) {
    const bg = a.slice(i, i + 2);
    counts.set(bg, (counts.get(bg) || 0) + 1);
  }
  let overlap = 0;
  for (let i = 0; i < b.length - 1; i++) {
    const bg = b.slice(i, i + 2);
    const c = counts.get(bg) || 0;
    if (c > 0) {
      overlap++;
      counts.set(bg, c - 1);
    }
  }
  return (2 * overlap) / (a.length - 1 + (b.length - 1));
}

function getTokenDice(aTokens, bTokens) {
  if (!aTokens.length || !bTokens.length) return 0;
  const counts = new Map();
  for (const t of aTokens) counts.set(t, (counts.get(t) || 0) + 1);
  let overlap = 0;
  for (const t of bTokens) {
    const c = counts.get(t) || 0;
    if (c > 0) {
      overlap++;
      counts.set(t, c - 1);
    }
  }
  return (2 * overlap) / (aTokens.length + bTokens.length);
}

function computeTextSimilarity(normA, normB) {
  if (!normA || !normB) return 0;
  if (normA === normB) return 1;
  const tokA = normA.split(/\s+/).filter(Boolean);
  const tokB = normB.split(/\s+/).filter(Boolean);
  return Math.max(getTokenDice(tokA, tokB), getCharBigramDice(normA, normB));
}

function pairOrderedBucket(prevList, incList) {
  const pLen = prevList.length;
  const iLen = incList.length;
  if (pLen === 0 || iLen === 0) return [];
  if (pLen === iLen) {
    return incList.map((incIdx, k) => [incIdx, prevList[k]]);
  }

  // Optimal order-preserving assignment minimizing sum(|prevIdx - incIdx|)
  const matchPrevToInc = (aList, bList, swapped) => {
    const A = aList.length;
    const B = bList.length;
    const dp = Array.from({ length: A + 1 }, () => new Array(B + 1).fill(Infinity));
    const take = Array.from({ length: A + 1 }, () => new Array(B + 1).fill(false));
    for (let j = 0; j <= B; j++) dp[0][j] = 0;

    for (let i = 1; i <= A; i++) {
      for (let j = i; j <= B; j++) {
        const skipCost = dp[i][j - 1];
        const takeCost = dp[i - 1][j - 1] + Math.abs(aList[i - 1] - bList[j - 1]);
        if (takeCost <= skipCost) {
          dp[i][j] = takeCost;
          take[i][j] = true;
        } else {
          dp[i][j] = skipCost;
        }
      }
    }

    const pairs = [];
    let i = A;
    let j = B;
    while (i > 0 && j > 0) {
      if (take[i][j]) {
        pairs.push(swapped ? [aList[i - 1], bList[j - 1]] : [bList[j - 1], aList[i - 1]]);
        i--;
        j--;
      } else {
        j--;
      }
    }
    return pairs.reverse();
  };

  return pLen < iLen
    ? matchPrevToInc(prevList, incList, false)
    : matchPrevToInc(incList, prevList, true);
}

function matchByBucketKey(prevMeta, incMeta, matchedPrevForInc, usedPrev, keyFn) {
  const prevBuckets = new Map();
  prevMeta.forEach((m, i) => {
    if (usedPrev.has(i)) return;
    const k = keyFn(m);
    if (!k) return;
    if (!prevBuckets.has(k)) prevBuckets.set(k, []);
    prevBuckets.get(k).push(i);
  });

  const incBuckets = new Map();
  incMeta.forEach((m, i) => {
    if (matchedPrevForInc[i] !== -1) return;
    const k = keyFn(m);
    if (!k || !prevBuckets.has(k)) return;
    if (!incBuckets.has(k)) incBuckets.set(k, []);
    incBuckets.get(k).push(i);
  });

  for (const [key, incList] of incBuckets.entries()) {
    const prevList = prevBuckets.get(key);
    const pairs = pairOrderedBucket(prevList, incList);
    for (const [incIdx, prevIdx] of pairs) {
      if (matchedPrevForInc[incIdx] === -1 && !usedPrev.has(prevIdx)) {
        matchedPrevForInc[incIdx] = prevIdx;
        usedPrev.add(prevIdx);
      }
    }
  }
}

function matchIncomingSlidesToPrevious(prevSlides, nextIncoming) {
  const matchedPrevForInc = new Array(nextIncoming.length).fill(-1);
  const usedPrev = new Set();

  const prevMeta = prevSlides.map((s) => {
    const cleanText = normalizeLyricText(s?.text || "");
    return {
      uuid: String(s?.slideUuid || "").trim().toLowerCase(),
      normGroup: String(s?.groupName || "").trim().toLowerCase(),
      textHash: s?.textHash || computeTextHash(cleanText),
      normKey: normalizeLyricMatchKey(cleanText)
    };
  });

  const incMeta = nextIncoming.map((s) => {
    const cleanText = normalizeLyricText(s?.text || "");
    return {
      uuid: String(s?.uuid || "").trim().toLowerCase(),
      normGroup: String(s?.groupName || "").trim().toLowerCase(),
      textHash: computeTextHash(cleanText),
      normKey: normalizeLyricMatchKey(cleanText)
    };
  });

  const prevUuids = new Set(prevMeta.map((m) => m.uuid).filter(Boolean));
  const incomingUuids = new Set(incMeta.map((m) => m.uuid).filter(Boolean));

  // Pass 1: Exact non-empty slide UUID
  matchByBucketKey(prevMeta, incMeta, matchedPrevForInc, usedPrev, (m) => m.uuid);

  // Pass 2: Exact (groupName, textHash) — handles shifted slides & duplicate refrains in order
  matchByBucketKey(
    prevMeta,
    incMeta,
    matchedPrevForInc,
    usedPrev,
    (m) => (m.normKey ? `${m.normGroup}::${m.textHash}` : "")
  );

  // Pass 3: Exact textHash ignoring groupName — handles moved/renamed groups
  matchByBucketKey(
    prevMeta,
    incMeta,
    matchedPrevForInc,
    usedPrev,
    (m) => (m.normKey ? m.textHash : "")
  );

  // Pass 4a: Normalized lyric text + groupName (punctuation/casing/line-break edits)
  matchByBucketKey(
    prevMeta,
    incMeta,
    matchedPrevForInc,
    usedPrev,
    (m) => (m.normKey ? `${m.normGroup}::${m.normKey}` : "")
  );

  // Pass 4b: Normalized lyric text ignoring groupName
  matchByBucketKey(prevMeta, incMeta, matchedPrevForInc, usedPrev, (m) => m.normKey);

  // Pass 5: High-similarity fuzzy text match (typo fixes even when slide shifted position)
  const candidates = [];
  for (let incIdx = 0; incIdx < incMeta.length; incIdx++) {
    if (matchedPrevForInc[incIdx] !== -1) continue;
    for (let prevIdx = 0; prevIdx < prevMeta.length; prevIdx++) {
      if (usedPrev.has(prevIdx)) continue;
      const sim = computeTextSimilarity(incMeta[incIdx].normKey, prevMeta[prevIdx].normKey);
      if (sim < 0.55) continue;
      const sameGroup =
        incMeta[incIdx].normGroup && incMeta[incIdx].normGroup === prevMeta[prevIdx].normGroup;
      const score =
        sim + (sameGroup ? 0.08 : 0) - Math.min(0.08, Math.abs(incIdx - prevIdx) * 0.005);
      candidates.push({ incIdx, prevIdx, score });
    }
  }
  candidates.sort((a, b) => b.score - a.score || a.incIdx - b.incIdx || a.prevIdx - b.prevIdx);
  for (const cand of candidates) {
    if (matchedPrevForInc[cand.incIdx] === -1 && !usedPrev.has(cand.prevIdx)) {
      matchedPrevForInc[cand.incIdx] = cand.prevIdx;
      usedPrev.add(cand.prevIdx);
    }
  }

  // Pass 6: Safe positional fallback only if BOTH sides are unclaimed and have no UUID conflict
  for (let idx = 0; idx < incMeta.length; idx++) {
    if (matchedPrevForInc[idx] !== -1) continue;
    if (idx >= prevMeta.length || usedPrev.has(idx)) continue;
    const prevConflict = prevMeta[idx].uuid && incomingUuids.has(prevMeta[idx].uuid);
    const incConflict = incMeta[idx].uuid && prevUuids.has(incMeta[idx].uuid);
    if (!prevConflict && !incConflict) {
      matchedPrevForInc[idx] = idx;
      usedPrev.add(idx);
    }
  }

  return { matchedPrevForInc, usedPrev };
}

function mergeRebuiltPhrasesWithPrevious(prevSlide, rebuiltPhrases) {
  const prevPhrases = Array.isArray(prevSlide?.phrases) ? prevSlide.phrases : [];
  const nextList = Array.isArray(rebuiltPhrases) ? rebuiltPhrases : [];
  if (prevPhrases.length === 0) return nextList;

  const matchedOldForNew = new Array(nextList.length).fill(-1);
  const usedOld = new Set();

  const oldNorms = prevPhrases.map((p) => normalizeLyricMatchKey(p?.text || ""));
  const newNorms = nextList.map((p) => normalizeLyricMatchKey(p?.text || ""));

  // 1. Exact normalized phrase text match (protects lines when a line is inserted above)
  for (let ni = 0; ni < nextList.length; ni++) {
    if (!newNorms[ni]) continue;
    for (let oi = 0; oi < prevPhrases.length; oi++) {
      if (usedOld.has(oi)) continue;
      if (newNorms[ni] === oldNorms[oi]) {
        matchedOldForNew[ni] = oi;
        usedOld.add(oi);
        break;
      }
    }
  }

  // 2. Fuzzy phrase match (typo fixes or split 1-line -> 2-line; tie-break favors earlier index)
  const phCands = [];
  for (let ni = 0; ni < nextList.length; ni++) {
    if (matchedOldForNew[ni] !== -1) continue;
    for (let oi = 0; oi < prevPhrases.length; oi++) {
      if (usedOld.has(oi)) continue;
      const sim = computeTextSimilarity(newNorms[ni], oldNorms[oi]);
      if (sim >= 0.45) {
        phCands.push({ ni, oi, sim });
      }
    }
  }
  phCands.sort((a, b) => b.sim - a.sim || a.ni - b.ni || a.oi - b.oi);
  for (const c of phCands) {
    if (matchedOldForNew[c.ni] === -1 && !usedOld.has(c.oi)) {
      matchedOldForNew[c.ni] = c.oi;
      usedOld.add(c.oi);
    }
  }

  // 3. Positional fallback for unclaimed phrases
  for (let ni = 0; ni < nextList.length; ni++) {
    if (matchedOldForNew[ni] !== -1) continue;
    if (ni < prevPhrases.length && !usedOld.has(ni)) {
      matchedOldForNew[ni] = ni;
      usedOld.add(ni);
    }
  }

  const allOldWords = [];
  prevPhrases.forEach((p) => {
    for (const w of p?.words || []) allOldWords.push(w);
  });
  const usedPoolIndices = new Set();

  let lastPlacedEnd = 0;
  const merged = nextList.map((newPh, pIdx) => {
    const oldIdx = matchedOldForNew[pIdx];
    const oldPh = oldIdx >= 0 ? prevPhrases[oldIdx] : null;

    if (!oldPh) {
      const nextStart =
        pIdx > 0 && lastPlacedEnd > Number(newPh.startTime ?? 0)
          ? Number((lastPlacedEnd + 0.12).toFixed(2))
          : Number(newPh.startTime ?? 0.12);
      const nextDur = Math.max(0.25, Number(newPh.duration ?? 1.2));
      const styledWords = (newPh.words || []).map((nw) => {
        const key = cleanWordToken(nw.text);
        if (!key) return nw;
        const poolIdx = allOldWords.findIndex(
          (ow, i) => !usedPoolIndices.has(i) && cleanWordToken(ow?.text) === key
        );
        if (poolIdx >= 0) {
          usedPoolIndices.add(poolIdx);
          return copyWordStyleProps(nw, allOldWords[poolIdx]);
        }
        return nw;
      });
      lastPlacedEnd = Math.max(lastPlacedEnd, nextStart + nextDur);
      return {
        ...newPh,
        startTime: nextStart,
        duration: nextDur,
        words: rescaleWordsIntoWindow(styledWords, nextStart, nextDur)
      };
    }

    const startTime = Number.isFinite(Number(oldPh.startTime))
      ? Math.max(0, Number(oldPh.startTime))
      : Number(newPh.startTime ?? 0.12);
    const duration =
      Number.isFinite(Number(oldPh.duration)) && Number(oldPh.duration) > 0
        ? Math.max(0.25, Number(oldPh.duration))
        : Math.max(0.25, Number(newPh.duration ?? 1.2));

    const mergedWords = mergePhraseWords(newPh.words, oldPh.words, startTime, duration, true);
    lastPlacedEnd = Math.max(lastPlacedEnd, startTime + duration);

    const out = {
      ...newPh,
      startTime: Number(startTime.toFixed(2)),
      duration: Number(duration.toFixed(2)),
      words: mergedWords,
      ...(Number.isFinite(Number(oldPh.offsetX)) ? { offsetX: Number(oldPh.offsetX) } : {}),
      ...(Number.isFinite(Number(oldPh.offsetY)) ? { offsetY: Number(oldPh.offsetY) } : {}),
      ...(oldPh.independent
        ? {
            independent: true,
            styleOverride: clonePhraseStyleOverride(oldPh.styleOverride)
          }
        : {}),
      ...(Number.isFinite(Number(oldPh.pushUpAtSec)) && pIdx < nextList.length - 1
        ? { pushUpAtSec: Number(oldPh.pushUpAtSec) }
        : {}),
      ...(typeof oldPh.pushJoinPrev === "boolean" && pIdx > 0
        ? { pushJoinPrev: oldPh.pushJoinPrev }
        : {})
    };
    return out;
  });

  return applyPushUpDefaultsToPhrases(merged, prevSlide?.phraseMode === "push-up");
}

function allocateUniqueSlideId(preferred, fallbackIdx, usedSlideIds) {
  const base = String(preferred || "").trim() || `slide-${fallbackIdx + 1}`;
  if (!usedSlideIds.has(base)) {
    usedSlideIds.add(base);
    return base;
  }
  let suffix = 2;
  while (usedSlideIds.has(`${base}-${suffix}`)) {
    suffix++;
  }
  const uniqueId = `${base}-${suffix}`;
  usedSlideIds.add(uniqueId);
  return uniqueId;
}

/**
 * Non-destructive ProPresenter slide sync:
 * - Matches by UUID first, then text/group (exact, renamed group, normalized, fuzzy),
 *   so shifting/inserting/deleting slides preserves edits even when ProPresenter sends NO slide UUIDs.
 * - Unchanged slides remain 100% untouched (styles, timeline, WebM cache, slideId).
 * - Edited slides preserve ALL slide-level edits AND phrase timeline timings, Hero words,
 *   canvas offsets, Sendiri overrides, and push-up markers.
 * - New slides inherit the song's stylePackId & bpm with guaranteed unique slideIds.
 */
export function syncSlidesFromProPresenter(existingSong, incomingSlides = []) {
  const prevSlides = Array.isArray(existingSong?.slides) ? existingSong.slides : [];
  const nextIncoming = Array.isArray(incomingSlides) ? incomingSlides : [];

  const { matchedPrevForInc, usedPrev } = matchIncomingSlidesToPrevious(prevSlides, nextIncoming);

  // Reserve existing slideIds of all matched slides so newly added slides never collide
  const usedSlideIds = new Set();
  for (const prevIdx of matchedPrevForInc) {
    if (prevIdx >= 0 && prevSlides[prevIdx]?.slideId) {
      usedSlideIds.add(String(prevSlides[prevIdx].slideId));
    }
  }

  let unchangedCount = 0;
  let updatedCount = 0;
  let addedCount = 0;

  const syncedSlides = nextIncoming.map((pSlide, idx) => {
    const pUuid = String(pSlide?.uuid || "").toLowerCase();
    const matchedIdx = matchedPrevForInc[idx];
    const prevSlide = matchedIdx >= 0 ? prevSlides[matchedIdx] : null;

    const cleanText = normalizeLyricText(pSlide?.text || "");
    const newTextHash = computeTextHash(cleanText);
    const nextGroupName =
      String(pSlide?.groupName || prevSlide?.groupName || "Verse").trim() || "Verse";
    const nextLabel = String(pSlide?.label || "").trim();

    if (prevSlide) {
      const prevTextHash = prevSlide.textHash || computeTextHash(prevSlide.text || "");
      if (prevTextHash === newTextHash) {
        unchangedCount++;
        return {
          ...prevSlide,
          index: idx,
          slideUuid: pUuid || prevSlide.slideUuid || "",
          groupName: nextGroupName,
          label: nextLabel,
          textHash: newTextHash
        };
      }

      updatedCount++;
      const rebuilt = buildSlidePhrases(cleanText, {
        section: classifySongSection(nextGroupName),
        bpm: prevSlide.bpm || existingSong?.bpm || 80,
        phraseMode: prevSlide.phraseMode || "build-up",
        staggerSec: prevSlide.animation?.staggerSec
      });
      const mergedPhrases = mergeRebuiltPhrasesWithPrevious(prevSlide, rebuilt.phrases);
      const minMergedDur = Math.min(30, computePhrasesMinDuration(mergedPhrases));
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
          Number(rebuilt.totalDurationSec || 4.5),
          minMergedDur
        ),
        renderState: {
          ...(prevSlide.renderState || {}),
          status: wasRendered ? "stale" : prevSlide.renderState?.status || "draft"
        }
      };
    }

    addedCount++;
    const uniqueSlideId = allocateUniqueSlideId(pUuid || "", idx, usedSlideIds);
    return generateSlideChoreography(
      { ...pSlide, slideId: uniqueSlideId, index: idx },
      existingSong?.stylePackId || "worship-cinema-glow",
      { bpm: existingSong?.bpm || 80 }
    );
  });

  const removedCount = Math.max(0, prevSlides.length - usedPrev.size);
  return {
    slides: syncedSlides,
    unchangedCount,
    updatedCount,
    addedCount,
    removedCount,
    matchedPrevIndices: matchedPrevForInc
  };
}
