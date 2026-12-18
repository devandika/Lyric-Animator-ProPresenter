/**
 * Local Forced Alignment Engine (100% offline, zero cloud AI):
 * Maps Local Whisper word-level timestamps onto registered ProPresenter slide lyrics
 * using Slide-Level Contiguous Sequence Anchoring so musical intros and WL spoken chatter
 * are automatically stripped out while keeping exact ProPresenter Indonesian/English spelling.
 */

const WL_COMMON_WORDS = new Set([
  // Indonesian WL filler & stopwords
  "mari", "kita", "sama", "bersama", "semua", "angkat", "tangan", "tanganmu", "suara",
  "sembah", "menyembah", "nyanyi", "bernyanyi", "katakan", "bilang", "sekali", "lagi",
  "haleluya", "hallelujah", "amin", "amen", "tuhan", "yesus", "allah", "bapa", "roh",
  "yang", "dan", "di", "ke", "dari", "untuk", "bagi", "dengan", "dalam", "pada",
  "ini", "itu", "kau", "engkau", "ku", "aku", "kami", "mu", "nya", "ya", "oh", "o",
  // English WL filler & stopwords
  "come", "let", "us", "sing", "lift", "your", "hands", "everybody", "together",
  "praise", "worship", "lord", "jesus", "god", "father", "the", "and", "in", "to",
  "of", "for", "with", "we", "you", "my", "our", "is", "are", "be", "all"
]);

const ID_LANG_MARKERS = new Set([
  "yang", "dan", "di", "ke", "dari", "dalam", "untuk", "bagi", "dengan", "pada",
  "tuhan", "yesus", "allah", "raja", "mulia", "kasih", "kuasa", "surga", "sorga",
  "damai", "sejahtera", "dunia", "hidup", "hati", "hatiku", "sembah", "pujian",
  "engkaulah", "selamanya", "setia", "ajaib", "kudus", "bapa", "kita", "kami"
]);

const EN_LANG_MARKERS = new Set([
  "the", "and", "you", "your", "are", "for", "with", "that", "this", "from",
  "lord", "jesus", "god", "king", "glory", "holy", "praise", "worthy", "forever",
  "love", "grace", "light", "heaven", "heart", "spirit", "father", "sing", "hallelujah"
]);

/**
 * 100% local language detector from registered slide lyrics ("id" | "en" | "auto").
 * Prevents Whisper `-l auto` from misclassifying instrumental intros as the wrong language.
 */
export function detectLyricsLanguage(slides = []) {
  let idHits = 0;
  let enHits = 0;
  for (const s of slides || []) {
    const tokens = String(s?.text || "")
      .toLowerCase()
      .split(/[^a-z]+/i)
      .filter(Boolean);
    for (const tok of tokens) {
      if (ID_LANG_MARKERS.has(tok)) idHits++;
      if (EN_LANG_MARKERS.has(tok)) enHits++;
    }
  }
  if (idHits === 0 && enHits === 0) return "id";
  if (idHits >= enHits * 1.1) return "id";
  if (enHits >= idHits * 1.4) return "en";
  return "id";
}

function normalizeToken(word) {
  return String(word || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");
}

function normalizeSingingToken(word) {
  return normalizeToken(word)
    .replace(/(.)\1+/g, "$1") // collapse stretched singing vowels/consonants ("sorgaaa" -> "sorga")
    .replace(/o/g, "u")       // Indonesian singing equivalence ("sorga" <-> "surga")
    .replace(/e/g, "i")       // subtle vowel shift in singing
    .replace(/g/g, "k")       // voiced/unvoiced consonant drift ("bergema" <-> "berkema")
    .replace(/v/g, "f");
}

function isCommonWlWord(word) {
  const n = normalizeToken(word);
  return !n || n.length <= 2 || WL_COMMON_WORDS.has(n);
}

function wordAnchorWeight(word) {
  const n = normalizeToken(word);
  if (!n) return 0;
  if (isCommonWlWord(n)) return 0.45;
  return n.length >= 6 ? 1.2 : 1.0;
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = 0; i <= a.length; i++) dp[i][0] = i;
  for (let j = 0; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[a.length][b.length];
}

function tokenSimilarity(a, b) {
  const na = normalizeToken(a);
  const nb = normalizeToken(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  const exactSim = Math.max(0, 1 - levenshtein(na, nb) / Math.max(na.length, nb.length));
  const pa = normalizeSingingToken(a);
  const pb = normalizeSingingToken(b);
  if (!pa || !pb) return exactSim;
  if (pa === pb) return Math.max(exactSim, 0.94);
  const phoneticSim = Math.max(0, 1 - levenshtein(pa, pb) / Math.max(pa.length, pb.length)) * 0.92;
  return Math.max(exactSim, phoneticSim);
}

/**
 * Finds the best contiguous multi-word anchor for an entire slide inside `cleanWhisper`
 * starting at or after `startCursor`. Rejects isolated single-word hits in WL intros/chatter.
 */
function findBestSlideAnchor(allWords, cleanWhisper, startCursor) {
  const n = allWords.length;
  if (n === 0 || cleanWhisper.length === 0 || startCursor >= cleanWhisper.length) {
    return null;
  }

  const maxSpanTokens = Math.max(12, Math.ceil(n * 3.0) + 12);
  const maxSpanSec = Math.max(16, n * 3.2);
  const leadProbeCount = Math.min(n, 3);

  let best = null;

  for (let candStart = startCursor; candStart < cleanWhisper.length; candStart++) {
    // Fast pre-filter: candidate start token must reasonably match one of the slide's leading words
    let leadHit = false;
    for (let k = 0; k < leadProbeCount; k++) {
      if (tokenSimilarity(allWords[k].text, cleanWhisper[candStart].word) >= 0.62) {
        leadHit = true;
        break;
      }
    }
    if (!leadHit) continue;

    const spanEnd = Math.min(cleanWhisper.length, candStart + maxSpanTokens);
    const candStartTime = cleanWhisper[candStart].start;

    const starts = new Array(n).fill(null);
    const ends = new Array(n).fill(null);
    const matchedWhisperIdx = new Array(n).fill(-1);

    let localCursor = candStart;
    let matchedCount = 0;
    let distinctiveMatches = 0;
    let weightedSimSum = 0;
    let consecutivePairs = 0;
    let prevMatchedWordIdx = -1;
    let prevMatchedTime = null;
    let maxInternalGapSec = 0;

    for (let i = 0; i < n; i++) {
      const target = allWords[i].text;
      const isLineBoundary = i > 0 && allWords[i]._phraseIdx !== allWords[i - 1]._phraseIdx;
      let bestIdx = -1;
      let bestSim = 0.62;
      const lookahead = isLineBoundary ? 24 : 14;
      const localLimit = Math.min(spanEnd, localCursor + lookahead);

      for (let j = localCursor; j < localLimit; j++) {
        if (cleanWhisper[j].start - candStartTime > maxSpanSec) break;
        const sim = tokenSimilarity(target, cleanWhisper[j].word);
        if (sim > bestSim) {
          bestSim = sim;
          bestIdx = j;
          if (sim >= 0.95) break;
        }
      }

      if (bestIdx !== -1) {
        const wStart = cleanWhisper[bestIdx].start;
        const wEnd = cleanWhisper[bestIdx].end;
        if (prevMatchedTime !== null) {
          const gap = Math.max(0, wStart - prevMatchedTime);
          if (gap > maxInternalGapSec) maxInternalGapSec = gap;
        }
        starts[i] = wStart;
        ends[i] = wEnd;
        matchedWhisperIdx[i] = bestIdx;
        matchedCount++;
        if (!isCommonWlWord(target)) distinctiveMatches++;
        weightedSimSum += bestSim * wordAnchorWeight(target);
        if (
          prevMatchedWordIdx !== -1 &&
          i - prevMatchedWordIdx === 1 &&
          bestIdx - matchedWhisperIdx[prevMatchedWordIdx] <= 2
        ) {
          consecutivePairs++;
        }
        prevMatchedWordIdx = i;
        prevMatchedTime = wEnd;
        localCursor = bestIdx + 1;
      }
    }

    // Reject candidates that stretch across huge silence/chatter gaps
    if (maxInternalGapSec > 7.5) continue;

    // Enforce minimum multi-word anchor threshold so WL chatter cannot falsely trigger a slide
    const coverage = matchedCount / n;
    let validAnchor = false;
    if (n === 1) {
      validAnchor = matchedCount === 1 && weightedSimSum >= 0.85 * wordAnchorWeight(allWords[0].text);
    } else if (n === 2) {
      validAnchor = matchedCount === 2 || (distinctiveMatches >= 1 && weightedSimSum >= 0.92);
    } else {
      validAnchor =
        matchedCount >= 2 &&
        coverage >= 0.35 &&
        (distinctiveMatches >= 1 || consecutivePairs >= 1);
    }
    if (!validAnchor) continue;

    const score =
      weightedSimSum +
      consecutivePairs * 1.15 +
      coverage * 1.6 -
      maxInternalGapSec * 0.18;

    if (!best || score > best.score + 0.05) {
      best = {
        score,
        coverage,
        consecutivePairs,
        starts,
        ends,
        nextCursor: localCursor
      };
      // Early stop on a strong near-exact match so repeated choruses later in the song
      // do not steal an earlier occurrence
      if (coverage >= 0.82 && consecutivePairs >= Math.max(1, n - 2)) {
        break;
      }
    }
  }

  return best;
}

/**
 * Aligns Whisper word timestamps to all slides in a SongProject.
 * Strips intro & WL chatter via slide-level sequence anchoring and trims each slide cleanly.
 */
export function alignWhisperToSlides(slides, whisperWords = [], bpm = 80) {
  const beatSec = 60 / Math.max(45, Math.min(200, Number(bpm) || 80));
  const defaultWordStep = Math.max(0.14, Math.min(0.48, beatSec * 0.45));

  const cleanWhisper = (whisperWords || [])
    .map((w) => ({
      word: String(w.word || w.text || "").trim(),
      start: Number(w.start ?? 0),
      end: Number(w.end ?? (Number(w.start ?? 0) + 0.3))
    }))
    .filter((w) => normalizeToken(w.word).length > 0);

  // Pass 1: Monotonically anchor each slide as a contiguous multi-word sequence
  let whisperCursor = 0;
  const slideAnchors = (slides || []).map((slide) => {
    const allWords = [];
    (slide.phrases || []).forEach((p, pIdx) => {
      (p.words || []).forEach((w) => allWords.push({ ...w, _phraseIdx: pIdx }));
    });
    if (allWords.length === 0 || cleanWhisper.length === 0) {
      return { allWords, anchor: null };
    }
    const anchor = findBestSlideAnchor(allWords, cleanWhisper, whisperCursor);
    if (anchor) {
      whisperCursor = anchor.nextCursor;
    }
    return { allWords, anchor };
  });

  // Helper: rescue missing first/last word endpoints for Baris 1, Baris 2, ...
  // so every line's timebar start & duration matches the real vocal boundaries even on long lyrics.
  function rescuePhraseEndpoints(allWords, phrases, starts, ends, nextSlideAudioStart) {
    if (cleanWhisper.length === 0 || phrases.length === 0) return;
    let offset = 0;
    const ranges = phrases.map((p) => {
      const len = (p.words || []).length;
      const range = { startIdx: offset, endIdx: offset + len - 1, len };
      offset += len;
      return range;
    });

    for (let pIdx = 0; pIdx < ranges.length; pIdx++) {
      const { startIdx, endIdx, len } = ranges[pIdx];
      if (len === 0) continue;

      // Determine search window [minSec, maxSec] for this phrase
      let prevEndSec = null;
      for (let k = startIdx - 1; k >= 0; k--) {
        if (ends[k] !== null || starts[k] !== null) {
          prevEndSec = ends[k] ?? starts[k];
          break;
        }
      }
      if (prevEndSec === null) continue;

      let nextBoundSec = nextSlideAudioStart !== null ? nextSlideAudioStart - 0.05 : prevEndSec + 10;
      for (let k = endIdx + 1; k < allWords.length; k++) {
        if (starts[k] !== null) {
          nextBoundSec = Math.min(nextBoundSec, starts[k]);
          break;
        }
      }
      if (nextBoundSec <= prevEndSec + 0.15) continue;

      // Rescue phrase FIRST word (timebar start)
      if (starts[startIdx] === null) {
        const firstTok = allWords[startIdx].text;
        let bestW = null;
        let bestSim = 0.6;
        for (let j = 0; j < cleanWhisper.length; j++) {
          const wt = cleanWhisper[j];
          if (wt.start < prevEndSec - 0.08) continue;
          if (wt.start > nextBoundSec) break;
          const sim = tokenSimilarity(firstTok, wt.word);
          if (sim > bestSim) {
            bestSim = sim;
            bestW = wt;
            if (sim >= 0.92) break;
          }
        }
        if (bestW) {
          starts[startIdx] = bestW.start;
          ends[startIdx] = bestW.end;
        }
      }

      // Rescue phrase LAST word (timebar end)
      if (len >= 2 && starts[endIdx] === null) {
        const lastTok = allWords[endIdx].text;
        const minLastSec = (starts[startIdx] ?? prevEndSec) + 0.15;
        let bestW = null;
        let bestSim = 0.6;
        for (let j = 0; j < cleanWhisper.length; j++) {
          const wt = cleanWhisper[j];
          if (wt.start < minLastSec) continue;
          if (wt.start > nextBoundSec) break;
          const sim = tokenSimilarity(lastTok, wt.word);
          if (sim > bestSim) {
            bestSim = sim;
            bestW = wt;
          }
        }
        if (bestW) {
          starts[endIdx] = bestW.start;
          ends[endIdx] = bestW.end;
        }
      }
    }
  }

  // Pass 2: Build clean per-slide timing with internal interpolation & precise audio trimming
  let fallbackAudioCursor = 0;

  const builtSlides = (slides || []).map((slide, sIdx) => {
    const phrases = slide.phrases || [];
    const { allWords, anchor } = slideAnchors[sIdx];
    if (allWords.length === 0) return { ...slide, bpm: Math.round(bpm) };

    const matchedStarts = anchor ? [...anchor.starts] : new Array(allWords.length).fill(null);
    const matchedEnds = anchor ? [...anchor.ends] : new Array(allWords.length).fill(null);

    // Find next anchored slide's audio start to bound Baris 2+ endpoint rescue
    let nextAnchoredAudioStart = null;
    for (let ns = sIdx + 1; ns < slideAnchors.length; ns++) {
      const nextA = slideAnchors[ns]?.anchor;
      if (nextA) {
        const firstHit = nextA.starts.find((v) => v !== null);
        if (firstHit !== undefined && firstHit !== null) {
          nextAnchoredAudioStart = firstHit;
          break;
        }
      }
    }
    if (anchor) {
      rescuePhraseEndpoints(allWords, phrases, matchedStarts, matchedEnds, nextAnchoredAudioStart);
    }

    // Interpolate missing words strictly inside an anchored slide between their matched neighbors
    const resolvedAudioStarts = [...matchedStarts];
    const resolvedAudioEnds = [...matchedEnds];
    const firstMatchedIdx = matchedStarts.findIndex((v) => v !== null);

    if (firstMatchedIdx !== -1) {
      // Back-fill words before the first matched word inside this slide
      for (let i = firstMatchedIdx - 1; i >= 0; i--) {
        const nextStart = resolvedAudioStarts[i + 1];
        const estStart = Math.max(0, nextStart - defaultWordStep);
        resolvedAudioStarts[i] = estStart;
        resolvedAudioEnds[i] = Math.min(nextStart, estStart + defaultWordStep * 0.85);
      }

      // Interpolate gaps between matched anchors and forward-fill trailing unmatched words
      let i = firstMatchedIdx;
      while (i < allWords.length) {
        if (resolvedAudioStarts[i] !== null) {
          i++;
          continue;
        }
        const leftIdx = i - 1;
        let rightIdx = i + 1;
        while (rightIdx < allWords.length && resolvedAudioStarts[rightIdx] === null) {
          rightIdx++;
        }
        const leftEnd = resolvedAudioEnds[leftIdx] ?? (resolvedAudioStarts[leftIdx] + defaultWordStep);
        const gapCount = rightIdx - leftIdx - 1;

        if (rightIdx < allWords.length) {
          const rightStart = resolvedAudioStarts[rightIdx];
          const span = Math.max(gapCount * 0.16, rightStart - leftEnd);
          const step = span / gapCount;
          for (let k = 0; k < gapCount; k++) {
            const wStart = leftEnd + k * step;
            resolvedAudioStarts[leftIdx + 1 + k] = wStart;
            resolvedAudioEnds[leftIdx + 1 + k] = wStart + Math.max(0.18, step * 0.85);
          }
        } else {
          for (let k = 0; k < gapCount; k++) {
            const wStart = leftEnd + k * defaultWordStep;
            resolvedAudioStarts[leftIdx + 1 + k] = wStart;
            resolvedAudioEnds[leftIdx + 1 + k] = wStart + defaultWordStep * 0.9;
          }
        }
        i = rightIdx;
      }
    }

    const baseAudioTime = firstMatchedIdx !== -1 ? resolvedAudioStarts[0] : null;
    let wordIdx = 0;
    let runningTime = 0.12;

    const updatedPhrases = phrases.map((phrase, pIdx) => {
      const updatedWords = (phrase.words || []).map((w, wInPhraseIdx) => {
        const idx = wordIdx++;
        const isNewPhraseStart = pIdx > 0 && wInPhraseIdx === 0;
        let startTime;
        let duration;

        if (baseAudioTime !== null && resolvedAudioStarts[idx] !== null) {
          startTime = Math.max(0.08, 0.12 + (resolvedAudioStarts[idx] - baseAudioTime));
          const maxAllowedGap = isNewPhraseStart ? 6.5 : 2.4;
          if (startTime - runningTime > maxAllowedGap) {
            startTime = runningTime + Math.min(isNewPhraseStart ? 2.5 : 1.2, beatSec * (isNewPhraseStart ? 3 : 1.5));
          }
          const rawDur = (resolvedAudioEnds[idx] ?? resolvedAudioStarts[idx] + defaultWordStep) - resolvedAudioStarts[idx];
          duration = Math.max(0.24, Math.min(1.8, rawDur || defaultWordStep));
        } else {
          startTime = runningTime;
          duration = w.isHero ? defaultWordStep * 1.4 : defaultWordStep;
        }

        runningTime = startTime + Math.max(0.14, duration * 0.72);
        return {
          ...w,
          startTime: Number(startTime.toFixed(2)),
          duration: Number(duration.toFixed(2))
        };
      });

      const pStart = updatedWords[0]?.startTime ?? 0.12;
      const lastW = updatedWords[updatedWords.length - 1];
      const pEnd = lastW ? lastW.startTime + lastW.duration : pStart + 1.2;
      const pDur = Number(Math.max(0.8, pEnd - pStart + 0.15).toFixed(2));

      const oldStart = Number(phrase.startTime ?? 0);
      const oldDur = Math.max(0.2, Number(phrase.duration ?? 1.2));
      const hasPushUp = Number.isFinite(Number(phrase.pushUpAtSec)) && pIdx < phrases.length - 1;
      const oldRelRatio = hasPushUp
        ? Math.max(0.15, Math.min(1.5, (Number(phrase.pushUpAtSec) - oldStart) / oldDur))
        : 0.75;
      const nextPushUpAtSec = hasPushUp
        ? Number((pStart + pDur * oldRelRatio).toFixed(2))
        : undefined;

      return {
        ...phrase,
        startTime: Number(pStart.toFixed(2)),
        duration: pDur,
        endSec: Number((pStart + pDur).toFixed(2)),
        ...(nextPushUpAtSec !== undefined ? { pushUpAtSec: nextPushUpAtSec } : {}),
        words: updatedWords
      };
    });

    const lastPhrase = updatedPhrases[updatedPhrases.length - 1];
    const naturalEnd = lastPhrase ? lastPhrase.startTime + lastPhrase.duration : 2.5;
    const totalDurationSec = Number(Math.max(2.4, naturalEnd + 0.9).toFixed(2));
    const audioStartSec =
      baseAudioTime !== null
        ? Number(Math.max(0, baseAudioTime - 0.12).toFixed(2))
        : Number(fallbackAudioCursor.toFixed(2));
    fallbackAudioCursor = audioStartSec + totalDurationSec;

    return {
      ...slide,
      bpm: Math.round(bpm),
      audioStartSec,
      audioStartManual: false,
      whisperMatched: Boolean(anchor),
      phrases: updatedPhrases,
      totalDurationSec
    };
  });

  // Pass 2.5: Rescue & backward-fill unmatched leading slides before the first anchored slide
  // so Slide 1 never falls back to 0.00s intro when Slide 2+ IS anchored by Whisper!
  const firstAnchoredIdx = slideAnchors.findIndex((a) => Boolean(a.anchor));
  if (firstAnchoredIdx > 0) {
    // Try a narrow local rescue scan just before the first anchored slide (max 16s prior)
    for (let i = firstAnchoredIdx - 1; i >= 0; i--) {
      const nextStart = builtSlides[i + 1]?.audioStartSec ?? 0;
      const windowMinTime = Math.max(0, nextStart - 16);
      const slideWords = slideAnchors[i]?.allWords || [];
      let rescuedTime = null;

      if (cleanWhisper.length > 0 && slideWords.length > 0) {
        let bestSim = 0.65;
        for (const w of cleanWhisper) {
          if (w.start < windowMinTime || w.start >= nextStart - 0.4) continue;
          for (let k = 0; k < Math.min(slideWords.length, 4); k++) {
            const target = slideWords[k].text;
            if (isCommonWlWord(target)) continue;
            const sim = tokenSimilarity(target, w.word);
            if (sim > bestSim) {
              bestSim = sim;
              rescuedTime = Math.max(0, w.start - k * defaultWordStep - 0.12);
            }
          }
        }
      }

      if (rescuedTime !== null) {
        builtSlides[i].audioStartSec = Number(rescuedTime.toFixed(2));
        builtSlides[i].whisperMatched = true;
      } else {
        // Backward-fill directly before next slide's audioStartSec (skips instrumental intro!)
        const estStart = Math.max(0, nextStart - (builtSlides[i].totalDurationSec || 4.2));
        builtSlides[i].audioStartSec = Number(estStart.toFixed(2));
      }
    }
  }

  // Pass 2.6: Interpolate unmatched slides sandwiched between two anchored slides
  for (let i = 1; i < builtSlides.length - 1; i++) {
    if (builtSlides[i].whisperMatched) continue;
    let prevIdx = i - 1;
    while (prevIdx >= 0 && !builtSlides[prevIdx].whisperMatched) prevIdx--;
    let nextIdx = i + 1;
    while (nextIdx < builtSlides.length && !builtSlides[nextIdx].whisperMatched) nextIdx++;
    if (prevIdx >= 0 && nextIdx < builtSlides.length) {
      const prevEnd = builtSlides[prevIdx].audioStartSec + (builtSlides[prevIdx].totalDurationSec || 4.0);
      const nextStart = builtSlides[nextIdx].audioStartSec;
      const gapSlides = nextIdx - prevIdx - 1;
      const posInGap = i - prevIdx - 1;
      if (nextStart > prevEnd + 0.5) {
        const slot = (nextStart - prevEnd) / gapSlides;
        builtSlides[i].audioStartSec = Number((prevEnd + posInGap * slot).toFixed(2));
      }
    }
  }

  // Pass 3: Ensure no slide's end pin bleeds past the next slide, and no next slide starts before prev slide's end pin
  for (let i = 0; i < builtSlides.length - 1; i++) {
    const cur = builtSlides[i];
    const next = builtSlides[i + 1];
    if (
      typeof cur.audioStartSec === "number" &&
      typeof next.audioStartSec === "number"
    ) {
      const gap = Number((next.audioStartSec - cur.audioStartSec).toFixed(2));
      if (gap >= 1.2) {
        if (cur.totalDurationSec > gap) {
          cur.totalDurationSec = Number(Math.max(1.2, gap).toFixed(2));
        }
      } else {
        // Next slide landed before/inside cur's minimum pin span — place it cleanly after cur's end pin
        const curEnd = getSlideAudioEndSec(cur);
        next.audioStartSec = curEnd;
      }
    }
  }

  return builtSlides;
}

/**
 * Computes the audio end-pin timestamp (seconds) of a slide, matching the UI slider's end-pin calculation.
 */
export function getSlideAudioEndSec(slide, maxAudioDurationSec = Infinity) {
  const start = Math.max(0, Number(slide?.audioStartSec ?? 0));
  const dur = Math.max(1.2, Number(slide?.totalDurationSec || 4.0));
  const rawEnd = start + dur;
  const maxDur = Number(maxAudioDurationSec);
  const capped = Number.isFinite(maxDur) && maxDur > 0 ? Math.min(maxDur, rawEnd) : rawEnd;
  return Number(capped.toFixed(2));
}

/**
 * Re-aligns ONLY a single slide (e.g. Slide N+1 after user manually calibrates Slide N)
 * strictly after `minAudioStartSec` (the previous slide's end pin) and before `maxAudioEndSec`
 * if Slide N+2 is already ahead, without touching Slide N+2 or any other slide.
 */
export function realignSingleSlideAfterTime(
  slide,
  whisperWords = [],
  minAudioStartSec = 0,
  bpm = 80,
  maxAudioEndSec = null,
  fallbackStartSec = null
) {
  if (!slide || slide.audioStartManual) return slide;
  const minT = Math.max(0, Number(minAudioStartSec) || 0);
  const hasMaxBound =
    Number.isFinite(Number(maxAudioEndSec)) && Number(maxAudioEndSec) > minT + 1.2;
  const maxT = hasMaxBound ? Number(maxAudioEndSec) : Infinity;

  const filteredWords = (whisperWords || []).filter((w) => {
    const s = Number(w?.start ?? 0);
    return s >= minT && s < maxT;
  });

  if (filteredWords.length > 0) {
    const [aligned] = alignWhisperToSlides([slide], filteredWords, bpm);
    if (aligned && aligned.whisperMatched) {
      const clampedStart = Number(Math.max(minT, aligned.audioStartSec).toFixed(2));
      let nextDur = aligned.totalDurationSec;
      if (hasMaxBound && clampedStart + nextDur > maxT) {
        nextDur = Number(Math.max(1.2, maxT - clampedStart).toFixed(2));
      }
      return {
        ...aligned,
        audioStartSec: clampedStart,
        totalDurationSec: nextDur
      };
    }
  }

  // Fallback: place cleanly at/after minT (previous slide's end pin) without crossing into Slide N+2
  const rawFallback = Number.isFinite(Number(fallbackStartSec))
    ? Math.max(minT, Number(fallbackStartSec))
    : minT;
  const safeStart = hasMaxBound ? Math.min(rawFallback, Math.max(minT, maxT - 1.2)) : rawFallback;
  return {
    ...slide,
    audioStartSec: Number(safeStart.toFixed(2)),
    whisperMatched: false
  };
}
