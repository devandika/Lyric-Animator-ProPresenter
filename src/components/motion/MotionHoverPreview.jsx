import { useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { renderMotionFrame } from "../../lib/motion/motionCanvasEngine";
import { generateSlideChoreography } from "../../lib/motion/autoChoreographer";
import { getLegacyPresetByEntranceId } from "../../lib/motion/legacyPresetAdapter";

const FALLBACK_TEXT = "KU MENYEMBAH-MU\nSEGENAP HATIKU";
const PREVIEW_WIDTH = 360;
const PREVIEW_CANVAS_HEIGHT = 202;
const PREVIEW_HEADER_HEIGHT = 34;
const PREVIEW_TOTAL_HEIGHT = PREVIEW_CANVAS_HEIGHT + PREVIEW_HEADER_HEIGHT;
const CANVAS_W = 640;
const CANVAS_H = 360;

function mapLegacyTargetToUnit(target) {
  if (target === "chars") return "char";
  if (target === "lines" || target === "block") return "line";
  return "word";
}

function computePopupStyle(anchorRect) {
  if (!anchorRect || typeof window === "undefined") return null;
  const margin = 10;
  const gap = 10;

  let left = anchorRect.menuLeft - PREVIEW_WIDTH - gap;
  if (left < margin) {
    const rightSide = anchorRect.menuRight + gap;
    left =
      rightSide + PREVIEW_WIDTH <= window.innerWidth - margin
        ? rightSide
        : Math.max(margin, window.innerWidth - PREVIEW_WIDTH - margin);
  }

  const rowCenterY = anchorRect.rowTop + anchorRect.rowHeight / 2;
  const rawTop = rowCenterY - PREVIEW_TOTAL_HEIGHT / 2;
  const top = Math.max(
    margin,
    Math.min(window.innerHeight - PREVIEW_TOTAL_HEIGHT - margin, rawTop)
  );

  return {
    position: "fixed",
    left: `${Math.round(left)}px`,
    top: `${Math.round(top)}px`,
    width: `${PREVIEW_WIDTH}px`
  };
}

function buildSimulatedSlideSpec(activeSlide, field, itemId, selectedPhraseIdx = null) {
  const baseSlide =
    activeSlide && String(activeSlide.text || "").trim()
      ? activeSlide
      : generateSlideChoreography(
          { text: FALLBACK_TEXT, groupName: "Chorus", index: 0 },
          activeSlide?.stylePackId || "worship-cinema-glow"
        );

  const isPhraseTargeted =
    selectedPhraseIdx !== null &&
    selectedPhraseIdx >= 0 &&
    Boolean(baseSlide.phrases?.[selectedPhraseIdx]);

  if (field === "stylePack") {
    return generateSlideChoreography(
      {
        slideId: baseSlide.slideId || "preview-slide",
        slideUuid: baseSlide.slideUuid || "",
        index: baseSlide.index || 0,
        groupName: baseSlide.groupName || "Chorus",
        label: baseSlide.label || "",
        text: baseSlide.text || FALLBACK_TEXT
      },
      itemId,
      {
        bpm: baseSlide.bpm || 80,
        phraseMode: baseSlide.phraseMode || "build-up",
        seed: baseSlide.seed || 1337
      }
    );
  }

  if (field === "layout") {
    const hasAnyHero = (baseSlide.phrases || []).some((p) =>
      (p.words || []).some((w) => w.isHero)
    );
    const needsHeroDemo =
      !hasAnyHero &&
      (itemId === "centered-hero" || itemId === "inline-contrast" || itemId === "anchor-swap");
    const previewPhrases = (baseSlide.phrases || []).map((p) => ({
      ...p,
      offsetX: 0,
      offsetY: 0,
      words: (p.words || []).map((w, wi, arr) => ({
        ...w,
        isHero: needsHeroDemo ? wi === Math.floor(arr.length / 2) : w.isHero
      }))
    }));
    return {
      ...baseSlide,
      layoutMode: itemId,
      phrases: previewPhrases,
      effects:
        itemId === "echo-stack"
          ? { ...(baseSlide.effects || {}), echoCount: Math.max(3, Number(baseSlide.effects?.echoCount || 0)) }
          : baseSlide.effects
    };
  }

  if (field === "font") {
    if (isPhraseTargeted) {
      return {
        ...baseSlide,
        phrases: (baseSlide.phrases || []).map((p, idx) =>
          idx !== selectedPhraseIdx
            ? p
            : {
                ...p,
                independent: true,
                styleOverride: {
                  ...(p.styleOverride || {}),
                  fontFamily: itemId
                }
              }
        )
      };
    }
    return {
      ...baseSlide,
      typography: {
        ...(baseSlide.typography || {}),
        fontFamily: itemId
      },
      phrases: (baseSlide.phrases || []).map((p) =>
        p.independent && p.styleOverride?.fontFamily
          ? { ...p, styleOverride: { ...p.styleOverride, fontFamily: itemId } }
          : p
      )
    };
  }

  if (field === "entrance") {
    const legacy = getLegacyPresetByEntranceId(itemId);
    const animPatch = {
      entranceType: itemId,
      ...(legacy ? { unit: mapLegacyTargetToUnit(legacy.target) } : {})
    };
    if (isPhraseTargeted) {
      return {
        ...baseSlide,
        phrases: (baseSlide.phrases || []).map((p, idx) =>
          idx !== selectedPhraseIdx
            ? p
            : {
                ...p,
                independent: true,
                styleOverride: {
                  ...(p.styleOverride || {}),
                  ...animPatch
                }
              }
        )
      };
    }
    return {
      ...baseSlide,
      animation: {
        ...(baseSlide.animation || {}),
        ...animPatch
      },
      phrases: (baseSlide.phrases || []).map((p) =>
        p.independent && p.styleOverride
          ? { ...p, styleOverride: { ...p.styleOverride, ...animPatch } }
          : p
      )
    };
  }

  if (field === "easing") {
    if (isPhraseTargeted) {
      return {
        ...baseSlide,
        phrases: (baseSlide.phrases || []).map((p, idx) =>
          idx !== selectedPhraseIdx
            ? p
            : {
                ...p,
                independent: true,
                styleOverride: {
                  ...(p.styleOverride || {}),
                  easing: itemId
                }
              }
        )
      };
    }
    return {
      ...baseSlide,
      animation: {
        ...(baseSlide.animation || {}),
        easing: itemId
      },
      phrases: (baseSlide.phrases || []).map((p) =>
        p.independent && p.styleOverride?.easing
          ? { ...p, styleOverride: { ...p.styleOverride, easing: itemId } }
          : p
      )
    };
  }

  if (field === "idle") {
    return {
      ...baseSlide,
      idle: {
        intensity: Math.max(0.45, Number(baseSlide.idle?.intensity ?? 0.45)),
        type: itemId
      }
    };
  }

  return baseSlide;
}

function getFieldBadge(field) {
  switch (field) {
    case "stylePack":
      return "Style Pack";
    case "layout":
      return "Layout";
    case "font":
      return "Font";
    case "entrance":
      return "Masuk";
    case "easing":
      return "Easing";
    case "idle":
      return "Idle";
    default:
      return "Preview";
  }
}

export function MotionHoverPreview({ item, anchorRect, options = {} }) {
  const canvasRef = useRef(null);
  const { field = "entrance", activeSlide = null, selectedPhraseIdx = null, previewBg = "dark" } =
    options || {};

  const popupStyle = useMemo(() => computePopupStyle(anchorRect), [anchorRect]);

  const simulatedSlide = useMemo(() => {
    if (!item?.id) return null;
    return buildSimulatedSlideSpec(activeSlide, field, item.id, selectedPhraseIdx);
  }, [activeSlide, field, item?.id, selectedPhraseIdx]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !simulatedSlide) return undefined;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    let rafId = 0;
    let cancelled = false;
    const startTs = performance.now();

    // Compute smart timing per field
    const phrases = simulatedSlide.phrases || [];
    const lastPhraseEnd = phrases.reduce((maxEnd, p) => {
      const phStart = Number(p.startTime || 0);
      const phDur = Math.max(0.2, Number(p.duration || 1.2));
      const phEnd = Math.max(Number(p.endSec || 0), phStart + phDur);
      const lastWordEnd = Array.isArray(p.words)
        ? p.words.reduce((mw, w) => Math.max(mw, Number(w?.endTime || 0)), 0)
        : 0;
      return Math.max(maxEnd, phEnd, lastWordEnd);
    }, 0);
    const totalDur = Math.max(1.8, Number(simulatedSlide.totalDurationSec || 4.0), lastPhraseEnd + 0.8);
    const entranceWindow = Math.max(1.6, Math.min(totalDur, (lastPhraseEnd || 1.6) + 0.95));
    const isStaticField = field === "font";
    const isIdleField = field === "idle";
    const settledTime = Math.min(totalDur, Math.max(1.2, (lastPhraseEnd || 1.2) + 0.65));

    const drawFrame = (nowTs) => {
      if (cancelled) return;
      const elapsed = Math.max(0, (nowTs - startTs) / 1000);
      let tSec = 0;
      if (isStaticField) {
        tSec = settledTime;
      } else if (isIdleField) {
        tSec = settledTime + (elapsed % 6.0);
      } else {
        tSec = elapsed % (entranceWindow + 0.55);
      }

      try {
        renderMotionFrame(ctx, simulatedSlide, tSec, CANVAS_W, CANVAS_H);
      } catch (_) {}

      if (isStaticField) return;
      rafId = requestAnimationFrame(drawFrame);
    };

    // If previewing a font, ensure the font face is loaded before/after drawing
    if (field === "font" && item?.id && typeof document !== "undefined" && document.fonts?.load) {
      document.fonts
        .load(`700 48px "${item.id}"`)
        .then(() => {
          if (!cancelled) drawFrame(performance.now());
        })
        .catch(() => {});
    }

    drawFrame(startTs);

    return () => {
      cancelled = true;
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [simulatedSlide, field, item?.id]);

  if (!item || !popupStyle || !simulatedSlide) return null;

  const hasSlideText = Boolean(String(activeSlide?.text || "").trim());
  const bgClass =
    previewBg === "checker"
      ? "ms-bg-checker"
      : previewBg === "worship"
      ? "ms-bg-worship"
      : "ms-bg-dark";

  return createPortal(
    <div
      className="preset-hover-preview"
      style={popupStyle}
      role="tooltip"
      aria-live="off"
    >
      <div className="preset-hover-preview-header">
        <span className="preset-hover-preview-title" title={item.name}>
          {item.name}
        </span>
        <span className="preset-hover-preview-phase">{getFieldBadge(field)}</span>
      </div>

      <div
        className={`preset-hover-preview-canvas ${bgClass}`}
        style={{ width: `${PREVIEW_WIDTH}px`, height: `${PREVIEW_CANVAS_HEIGHT}px` }}
      >
        <canvas
          ref={canvasRef}
          width={CANVAS_W}
          height={CANVAS_H}
          style={{
            width: "100%",
            height: "100%",
            objectFit: "contain",
            display: "block"
          }}
        />
        <span className="preset-hover-preview-meta">
          {hasSlideText ? "Slide Aktif" : "Contoh Lirik"}
        </span>
      </div>
    </div>,
    document.body
  );
}
