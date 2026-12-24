/**
 * Pure helpers for resolving ProPresenter Prop Linked Text placeholders
 * (e.g. "Current Slide Text", "Current Slide Match Element Name", "Match Element")
 * against the active slide's cue text boxes and live text.
 */

const STANDALONE_BIBLE_REF_RE =
  /^[\p{L}0-9\s.'-]{2,28}\s+\d{1,3}\s*:\s*\d{1,3}(?:\s*[-–—]\s*\d{1,3})?(?:\s+[A-Za-z]{2,6})?$/u;
const CLOCK_TEXT_RE = /^\d{1,2}:\d{2}(:\d{2})?(\s?(AM|PM))?$/i;

function isStandaloneBibleRefLine(line) {
  const trimmed = String(line || "").trim();
  if (!trimmed || trimmed.length > 42) return false;
  if (/[:.,;!?]$/.test(trimmed)) return false;
  return STANDALONE_BIBLE_REF_RE.test(trimmed);
}

export const LINKED_SLIDE_PLACEHOLDER_RE =
  /(current\s+slide|match\s+element|slide\s+text|linked\s+text|teks\s+slide|text\s+link|placeholder|\uFFFC)/i;

const SUPERSCRIPT_DIGITS = {
  "0": "⁰",
  "1": "¹",
  "2": "²",
  "3": "³",
  "4": "⁴",
  "5": "⁵",
  "6": "⁶",
  "7": "⁷",
  "8": "⁸",
  "9": "⁹"
};

function toSuperscriptDigits(digits) {
  return String(digits || "")
    .split("")
    .map((d) => SUPERSCRIPT_DIGITS[d] || d)
    .join("");
}

function formatVerseNumbersLocal(text) {
  return String(text || "")
    .split("\n")
    .map((line) => {
      const trimmedLine = line.trim();
      if (!trimmedLine || isStandaloneBibleRefLine(trimmedLine)) return line;
      let out = line;
      out = out.replace(
        /(^|[\s"“‘(])(\d{1,3})(?=[A-Za-z"“‘(])(?!(?:st|nd|rd|th|[dDkKgGxX])\b)/g,
        (_m, lead, digits) => `${lead}${toSuperscriptDigits(digits)}`
      );
      out = out.replace(
        /^(\s*)(\d{1,3})(?=\s+[A-Z"“‘(])/,
        (_m, lead, digits) => `${lead}${toSuperscriptDigits(digits)}`
      );
      out = out.replace(
        /([.!?;:]["”’)]?\s+)(\d{1,3})(?=\s+[A-Z"“‘(])/g,
        (_m, lead, digits) => `${lead}${toSuperscriptDigits(digits)}`
      );
      return out;
    })
    .join("\n");
}

function normalizeBoxText(value) {
  return String(value || "")
    .replace(/\u001F/g, "\n")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .trim();
}

function normName(value) {
  return String(value || "").trim().toLowerCase();
}

export function isLinkedSlideElement(element) {
  if (!element?.isTextBox || !element?.text) return false;
  const trimmed = String(element.text.plainText || "").trim();
  if (!trimmed) return true;
  if (CLOCK_TEXT_RE.test(trimmed)) return false;
  if (LINKED_SLIDE_PLACEHOLDER_RE.test(trimmed)) return true;
  return Boolean(
    element.hasDataLink &&
      element.dataLinkKind !== "clock-or-timer" &&
      element.dataLinkKind !== "next-slide"
  );
}

function getElementArea(el) {
  return (Number(el?.bounds?.width) || 0) * (Number(el?.bounds?.height) || 0);
}

function getElementCenterY(el) {
  return (Number(el?.bounds?.y) || 0) + (Number(el?.bounds?.height) || 0) / 2;
}

function compareByYThenX(a, b) {
  const dy = getElementCenterY(a) - getElementCenterY(b);
  if (Math.abs(dy) > 1) return dy;
  return (Number(a?.bounds?.x) || 0) - (Number(b?.bounds?.x) || 0);
}

function formatMaybeBibleText(text) {
  const lines = normalizeBoxText(text).split("\n").map((l) => l.trim()).filter(Boolean);
  const hasBibleRef =
    lines.length >= 2 &&
    (isStandaloneBibleRefLine(lines[0]) || isStandaloneBibleRefLine(lines[lines.length - 1]));
  return hasBibleRef ? formatVerseNumbersLocal(text) : normalizeBoxText(text);
}

/**
 * Computes a map of elementId -> displayText for all text elements inside a Prop.
 * Matching priority for multi-box linked Props:
 * 1. Exact element name match between Prop element (dataLinkTargetName / name) and slide cueTextBoxes.
 * 2. Area-order pairing between Prop linked text boxes and slide cueTextBoxes (largest -> body, smaller -> label/ref).
 * 3. Line-based split on liveText: Bible ref line OR short header/speaker end-line (e.g. "P3", "Pendeta", "Pengakuan Iman Rasuli").
 */
export function resolvePropTextsByElementId(
  elements = [],
  liveText = "",
  cueTextBoxes = [],
  propName = ""
) {
  const result = new Map();
  const textEls = (Array.isArray(elements) ? elements : []).filter(
    (el) => el?.isTextBox && el?.text
  );
  const cleanLive = normalizeBoxText(liveText);
  const cueBoxes = (Array.isArray(cueTextBoxes) ? cueTextBoxes : []).filter(
    (b) => b?.isTextBox !== false && b?.text && Boolean(normalizeBoxText(b.text.plainText))
  );

  const linkedEls = textEls.filter((el) => isLinkedSlideElement(el));
  for (const el of textEls) {
    result.set(el.id, String(el.text.plainText || ""));
  }

  if (linkedEls.length === 0) {
    return result;
  }

  // Never flash raw Linked Text placeholders (e.g. "Current Slide Match Element Name") when slide is cleared
  if (!cleanLive && cueBoxes.length === 0) {
    for (const el of linkedEls) {
      result.set(el.id, "");
    }
    return result;
  }

  // 1. Single linked text box: match cueTextBox by name, or pick largest cue box when slide has 2+ boxes
  //    (prevents ProPresenter OpenAPI's concatenated header box like "Pengakuan Iman Rasuli" from leaking into body!)
  if (linkedEls.length === 1) {
    const target = linkedEls[0];
    const targetName = normName(target.dataLinkTargetName || target.name);
    if (targetName && cueBoxes.length > 0) {
      const byName = cueBoxes.find((b) => normName(b.name) === targetName);
      if (byName) {
        result.set(target.id, formatMaybeBibleText(byName.text.plainText));
        return result;
      }
    }
    if (cueBoxes.length >= 2) {
      const largestCue = [...cueBoxes].sort(
        (a, b) => getElementArea(b) - getElementArea(a)
      )[0];
      result.set(target.id, formatMaybeBibleText(largestCue.text.plainText));
      return result;
    }
    let textVal = cleanLive || normalizeBoxText(cueBoxes[0]?.text?.plainText || "");
    const cleanPropName = normName(propName);
    if (cleanPropName && textVal) {
      const lines = textVal.split("\n").map((l) => l.trim()).filter(Boolean);
      if (lines.length >= 2) {
        if (normName(lines[lines.length - 1]) === cleanPropName) {
          textVal = lines.slice(0, -1).join("\n");
        } else if (normName(lines[0]) === cleanPropName) {
          textVal = lines.slice(1).join("\n");
        }
      }
    }
    result.set(target.id, formatMaybeBibleText(textVal));
    return result;
  }

  // 2. Multi-box linked Prop: match against slide cueTextBoxes first (exact name, then area order)
  if (cueBoxes.length >= 2) {
    const usedCueIndices = new Set();
    const matchedPropIds = new Set();

    // 2a. Match by explicit dataLinkTargetName or unique element name
    //     (skip duplicate/default names like "Text" + "Text" so 2b pairs them by Y/area instead of z-order!)
    const cueNameCounts = new Map();
    for (const b of cueBoxes) {
      const k = normName(b.name);
      if (k) cueNameCounts.set(k, (cueNameCounts.get(k) || 0) + 1);
    }
    const propTargetCounts = new Map();
    const getPropTargetName = (pel) =>
      normName(
        pel.dataLinkTargetName ||
          (!LINKED_SLIDE_PLACEHOLDER_RE.test(pel.name || "") ? pel.name : "")
      );
    for (const pel of linkedEls) {
      const k = getPropTargetName(pel);
      if (k) propTargetCounts.set(k, (propTargetCounts.get(k) || 0) + 1);
    }

    for (const pel of linkedEls) {
      const tName = getPropTargetName(pel);
      if (!tName) continue;
      if (
        !pel.dataLinkTargetName &&
        (cueNameCounts.get(tName) !== 1 || propTargetCounts.get(tName) !== 1)
      ) {
        continue;
      }
      const cueIdx = cueBoxes.findIndex(
        (b, idx) => !usedCueIndices.has(idx) && normName(b.name) === tName
      );
      if (cueIdx >= 0) {
        usedCueIndices.add(cueIdx);
        matchedPropIds.add(pel.id);
        result.set(pel.id, formatMaybeBibleText(cueBoxes[cueIdx].text.plainText));
      }
    }

    // 2b. Pair any remaining linked boxes with remaining cue boxes intelligently:
    //     - If Prop boxes differ sharply in area AND cue texts are ref/label vs body, match largest box <-> body text.
    //     - If Prop boxes are similar in area OR cue texts are similar in length (e.g. bilingual song lyrics),
    //       pair top-to-bottom by vertical Y center so line 1 stays in top box and line 2 stays in bottom box.
    const rawRemProps = linkedEls.filter((el) => !matchedPropIds.has(el.id));
    const rawRemCues = cueBoxes.filter((_b, idx) => !usedCueIndices.has(idx));

    if (rawRemProps.length > 0 && rawRemCues.length > 0) {
      let remProps = [...rawRemProps];
      let remCues = [...rawRemCues];

      if (remProps.length >= 2 && remCues.length >= 2) {
        const propAreas = remProps.map(getElementArea);
        const minPropArea = Math.min(...propAreas);
        const maxPropArea = Math.max(...propAreas);
        const propAreaRatio = maxPropArea > 0 ? minPropArea / maxPropArea : 1;

        const cueLens = remCues.map((c) => normalizeBoxText(c?.text?.plainText).length);
        const minCueLen = Math.min(...cueLens);
        const maxCueLen = Math.max(...cueLens);
        const cueLenRatio = maxCueLen > 0 ? minCueLen / maxCueLen : 1;

        const refCueCount = remCues.filter((c) =>
          isStandaloneBibleRefLine(normalizeBoxText(c?.text?.plainText))
        ).length;
        const hasLabelVsBody =
          minCueLen <= 36 && maxCueLen >= minCueLen * 1.6 && maxCueLen - minCueLen >= 12;

        if (propAreaRatio < 0.55 && (refCueCount === 1 || hasLabelVsBody)) {
          remProps.sort((a, b) => getElementArea(b) - getElementArea(a));
          remCues.sort((a, b) => {
            const aText = normalizeBoxText(a?.text?.plainText);
            const bText = normalizeBoxText(b?.text?.plainText);
            const aRef = refCueCount === 1 && isStandaloneBibleRefLine(aText) ? 1 : 0;
            const bRef = refCueCount === 1 && isStandaloneBibleRefLine(bText) ? 1 : 0;
            if (aRef !== bRef) return aRef - bRef;
            return bText.length - aText.length;
          });
        } else if (propAreaRatio >= 0.55 || cueLenRatio >= 0.65) {
          remProps.sort(compareByYThenX);
          remCues.sort(compareByYThenX);
        } else {
          remProps.sort((a, b) => getElementArea(b) - getElementArea(a) || compareByYThenX(a, b));
          remCues.sort((a, b) => getElementArea(b) - getElementArea(a) || compareByYThenX(a, b));
        }
      } else {
        remProps.sort((a, b) => getElementArea(b) - getElementArea(a));
        remCues.sort((a, b) => getElementArea(b) - getElementArea(a));
      }

      for (let i = 0; i < remProps.length; i++) {
        const cue = remCues[i];
        result.set(
          remProps[i].id,
          cue ? formatMaybeBibleText(cue.text.plainText) : ""
        );
      }
      return result;
    }

    if (matchedPropIds.size > 0) {
      return result;
    }
  }

  // 3. Fallback when cueTextBoxes are unavailable: split liveText lines intelligently
  const sorted = [...linkedEls].sort((a, b) => getElementArea(b) - getElementArea(a));
  const primaryEl = sorted[0];
  const secondaryEl = sorted[1];
  const lines = cleanLive.split("\n").map((l) => l.trim()).filter(Boolean);

  if (lines.length >= 2) {
    const firstLine = lines[0];
    const lastLine = lines[lines.length - 1];
    const firstIsRef = isStandaloneBibleRefLine(firstLine);
    const lastIsRef = !firstIsRef && isStandaloneBibleRefLine(lastLine);

    if (firstIsRef || lastIsRef) {
      const refText = lastIsRef ? lastLine : firstLine;
      const verseLines = lastIsRef ? lines.slice(0, -1) : lines.slice(1);
      result.set(primaryEl.id, formatVerseNumbersLocal(verseLines.join("\n")));
      result.set(secondaryEl.id, refText);
      for (let i = 2; i < sorted.length; i++) result.set(sorted[i].id, "");
      return result;
    }

    // Non-Bible speaker/label line (e.g. "P3", "Pendeta", "Umat", "Pengakuan Iman Rasuli")
    const restAfterFirst = lines.slice(1).join("\n");
    const restBeforeLast = lines.slice(0, -1).join("\n");
    const lastLooksLikeLabel =
      lastLine.length <= 36 && restBeforeLast.length >= lastLine.length * 1.5;
    const firstLooksLikeLabel =
      firstLine.length <= 36 && restAfterFirst.length >= firstLine.length * 1.5;

    if (lastLooksLikeLabel && (!firstLooksLikeLabel || lastLine.length <= firstLine.length)) {
      result.set(primaryEl.id, restBeforeLast);
      result.set(secondaryEl.id, lastLine);
      for (let i = 2; i < sorted.length; i++) result.set(sorted[i].id, "");
      return result;
    }

    if (firstLooksLikeLabel) {
      result.set(primaryEl.id, restAfterFirst);
      result.set(secondaryEl.id, firstLine);
      for (let i = 2; i < sorted.length; i++) result.set(sorted[i].id, "");
      return result;
    }

    // Bilingual / equal-length multi-line slide: pair lines top-to-bottom by Prop Y center
    if (lines.length === linkedEls.length) {
      const byY = [...linkedEls].sort(compareByYThenX);
      for (let i = 0; i < byY.length; i++) {
        result.set(byY[i].id, lines[i]);
      }
      return result;
    }
  }

  result.set(primaryEl.id, cleanLive);
  for (let i = 1; i < sorted.length; i++) {
    result.set(sorted[i].id, "");
  }
  return result;
}
