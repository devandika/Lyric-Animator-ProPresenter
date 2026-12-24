import { useEffect, useMemo, useRef, useState } from "react";
import { ProPresenterShapeLayer, buildTextBoxVisuals } from "./ThemedLyricStage";
import { computeProPresenterLineHeight } from "./LiveLyricStage";
import { resolvePropTextsByElementId } from "../lib/propTextResolver";

const DEFAULT_PROP_FADE_MS = 380;

function resolvePropFadeMs(propsList = []) {
  for (const p of propsList) {
    const dur = Number(p?.transition?.durationSeconds);
    if (Number.isFinite(dur) && dur > 0.05) {
      return Math.max(200, Math.min(800, Math.round(dur * 1000)));
    }
  }
  return DEFAULT_PROP_FADE_MS;
}

function buildPropTextShadow(shadow) {
  if (!shadow || !shadow.enabled) return undefined;
  const rad = ((shadow.angle ?? 315) * Math.PI) / 180;
  const offset = shadow.offset ?? 5;
  const dx = Math.cos(rad) * offset;
  const dy = -Math.sin(rad) * offset;
  const blur = shadow.radius ?? 5;
  const c = shadow.color || { r: 0, g: 0, b: 0, a: 1 };
  const alpha = Math.max(0, Math.min(1, (c.a ?? 1) * (shadow.opacity ?? 0.75)));
  return `${dx.toFixed(2)}px ${dy.toFixed(2)}px ${blur}px rgba(${c.r ?? 0}, ${c.g ?? 0}, ${c.b ?? 0}, ${alpha})`;
}

function PropTextElement({ element, displayText, lineBackground = null }) {
  const { bounds, rotation, opacity, zIndex, text } = element;
  if (!text || !displayText) return null;

  const justifyContent =
    text.verticalAlignment === "top"
      ? "flex-start"
      : text.verticalAlignment === "bottom"
      ? "flex-end"
      : "center";
  const alignItems =
    text.textAlign === "left"
      ? "flex-start"
      : text.textAlign === "right"
      ? "flex-end"
      : "center";
  const hasLineBg = Boolean(lineBackground?.enabled);
  const lines = String(displayText).split("\n");
  const computedLineHeight = computeProPresenterLineHeight({
    fontSize: text.fontSize || 48,
    fontFamily: text.fontFamily || "Inter, sans-serif",
    fontWeight: text.fontWeight || 700,
    fontStyle: text.fontItalic ? "italic" : "normal",
    lineHeight: 1.2,
    lineHeightMultiple:
      Number(text.lineHeightMultiple) > 0 ? Number(text.lineHeightMultiple) : 1.0,
    lineSpacing: text.lineSpacing || 0,
    minimumLineHeight: text.minimumLineHeight || 0,
    maximumLineHeight: text.maximumLineHeight || 0,
    exactLineHeight: text.exactLineHeight || 0
  });

  return (
    <div
      style={{
        position: "absolute",
        left: `${bounds?.x || 0}px`,
        top: `${bounds?.y || 0}px`,
        width: `${Math.max(1, bounds?.width || 1920)}px`,
        height: `${Math.max(1, bounds?.height || 1080)}px`,
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        justifyContent,
        alignItems,
        textAlign: text.textAlign || "center",
        fontFamily: text.fontFamily || "Inter, sans-serif",
        fontSize: `${text.fontSize || 48}px`,
        fontWeight: text.fontWeight || 700,
        fontStyle: text.fontItalic ? "italic" : "normal",
        color: text.textColor?.css || "#ffffff",
        lineHeight: computedLineHeight,
        letterSpacing: text.letterSpacing ? `${text.letterSpacing}px` : undefined,
        textTransform: text.capitalization || "none",
        textShadow: buildPropTextShadow(text.textShadow),
        WebkitTextStroke:
          text.textStrokeWidth > 0
            ? `${text.textStrokeWidth}px ${text.textStrokeColor?.css || "transparent"}`
            : undefined,
        padding: `${text.margins?.top || 0}px ${text.margins?.right || 0}px ${text.margins?.bottom || 0}px ${text.margins?.left || 0}px`,
        opacity: opacity ?? 1,
        transform: rotation ? `rotate(${rotation}deg)` : undefined,
        whiteSpace: hasLineBg ? "normal" : "pre-line",
        overflow: "visible",
        pointerEvents: "none",
        zIndex: (zIndex || 0) + 10
      }}
    >
      {hasLineBg
        ? lines.map((line, idx) => (
            <span
              key={idx}
              style={{
                display: "inline-block",
                maxWidth: "100%",
                ...lineBackground.fillBg,
                borderRadius: `${lineBackground.cornerRadius ?? 8}px`,
                padding: `${lineBackground.paddingY ?? 6}px ${lineBackground.paddingX ?? 24}px`,
                margin: "3px 0",
                border: lineBackground.strokeCss || undefined,
                boxShadow: lineBackground.shadowCss || undefined,
                transform: lineBackground.offsetY
                  ? `translateY(${lineBackground.offsetY}px)`
                  : undefined,
                whiteSpace: "pre-wrap",
                boxDecorationBreak: "clone",
                WebkitBoxDecorationBreak: "clone"
              }}
            >
              {line}
            </span>
          ))
        : displayText}
    </div>
  );
}

function SinglePropCanvas({ prop, textMap }) {
  const layout = prop?.layout;
  const elements = Array.isArray(layout?.elements) ? layout.elements : [];
  const canvasWidth = layout?.canvasWidth || 1920;
  const canvasHeight = layout?.canvasHeight || 1080;

  if (elements.length === 0) return null;

  return (
    <div style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      {elements.map((el) => {
        const key = `${prop.uuid || prop.name}:${el.id}`;
        const visuals = el.isTextBox
          ? buildTextBoxVisuals(el, canvasWidth, canvasHeight, null, {
              inheritCueVisuals: false
            })
          : null;
        const isLineBg = Boolean(visuals?.lineBackground?.enabled);
        const hasFillOrStroke =
          !isLineBg &&
          ((el.fill?.enabled && el.fill.type !== "none") || el.stroke?.enabled);
        const resolvedText = el.isTextBox ? textMap.get(el.id) || "" : "";
        return (
          <div key={key} style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
            {hasFillOrStroke && (
              <ProPresenterShapeLayer
                element={el}
                visible={true}
                triggerKey={prop.uuid || prop.name}
                animationEnabled={false}
                slideTransition={null}
              />
            )}
            {el.isTextBox && el.text && resolvedText && (
              <PropTextElement
                element={el}
                displayText={resolvedText}
                lineBackground={isLineBg ? visuals.lineBackground : null}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

function PropThumbnailFallback({ url }) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    setHidden(false);
  }, [url]);
  if (!url || hidden) return null;
  return (
    <img
      src={url}
      alt=""
      onError={() => setHidden(true)}
      style={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        objectFit: "contain",
        pointerEvents: "none"
      }}
    />
  );
}

/**
 * Renders active ProPresenter Props layer (graphics, shapes, videos, text boxes)
 * with Linked Text -> Current Slide substitution, snug lineBackground pills,
 * OpenAPI thumbnail fallback, and smooth GPU crossfade on every Prop/slide change.
 */
export function PropsLayer({ props = [], liveText = "", cueTextBoxes = [] }) {
  const wrapperRef = useRef(null);
  const [scale, setScale] = useState(1);
  const [layers, setLayers] = useState([]);
  const seqRef = useRef(0);
  const lastSigRef = useRef("");
  const cleanupTimersRef = useRef(new Map());

  const snapshot = useMemo(() => {
    const valid = Array.isArray(props)
      ? props.filter((p) => p?.layout?.elements?.length > 0 || Boolean(p?.thumbnailUrl))
      : [];
    const items = valid.map((prop) => {
      const elements = prop?.layout?.elements || [];
      const textMap =
        elements.length > 0
          ? resolvePropTextsByElementId(elements, liveText, cueTextBoxes, prop?.name || "")
          : new Map();
      const textSig = Array.from(textMap.entries())
        .map(([k, v]) => `${k}=${v}`)
        .join("|");
      return { prop, textMap, idSig: `${prop.uuid || prop.name}:${elements.length}:${textSig}` };
    });
    const firstWithLayout = valid.find((p) => p?.layout?.elements?.length > 0);
    return {
      items,
      signature: items.map((it) => it.idSig).join(";;"),
      fadeMs: resolvePropFadeMs(valid),
      canvasWidth: firstWithLayout?.layout?.canvasWidth || 1920,
      canvasHeight: firstWithLayout?.layout?.canvasHeight || 1080
    };
  }, [props, liveText, cueTextBoxes]);

  const snapshotRef = useRef(snapshot);
  snapshotRef.current = snapshot;

  // Crossfade every Prop / slide text change atomically (zero cut, zero flash)
  useEffect(() => {
    const nextSig = snapshot.signature;
    if (nextSig === lastSigRef.current) return;
    lastSigRef.current = nextSig;

    const currentSnap = snapshotRef.current;
    const fadeMs = currentSnap.fadeMs;
    const newUid = nextSig ? ++seqRef.current : null;

    setLayers((prev) => {
      const updated = prev.map((layer) => {
        if (layer.phase === "exiting") return layer;
        if (!cleanupTimersRef.current.has(layer.uid)) {
          const t = setTimeout(() => {
            cleanupTimersRef.current.delete(layer.uid);
            setLayers((curr) => curr.filter((l) => l.uid !== layer.uid));
          }, fadeMs + 60);
          cleanupTimersRef.current.set(layer.uid, t);
        }
        return { ...layer, phase: "exiting", fadeMs };
      });

      if (newUid && currentSnap.items.length > 0) {
        updated.push({
          uid: newUid,
          items: currentSnap.items,
          canvasWidth: currentSnap.canvasWidth,
          canvasHeight: currentSnap.canvasHeight,
          fadeMs,
          phase: "entering"
        });
      }
      return updated;
    });
  }, [snapshot.signature]);

  // Promote newly mounted entering layers to active on next animation frame
  const enteringKey = layers
    .filter((l) => l.phase === "entering")
    .map((l) => l.uid)
    .join(",");

  useEffect(() => {
    if (!enteringKey) return undefined;
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        setLayers((prev) =>
          prev.map((l) => (l.phase === "entering" ? { ...l, phase: "active" } : l))
        );
      });
    });
    return () => {
      cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
    };
  }, [enteringKey]);

  // Clear pending exit timers on unmount
  useEffect(() => {
    const timers = cleanupTimersRef.current;
    return () => {
      for (const timer of timers.values()) clearTimeout(timer);
      timers.clear();
    };
  }, []);

  const refCanvasWidth = layers[layers.length - 1]?.canvasWidth || snapshot.canvasWidth || 1920;
  const refCanvasHeight = layers[layers.length - 1]?.canvasHeight || snapshot.canvasHeight || 1080;

  useEffect(() => {
    if (layers.length === 0) return undefined;
    const el = wrapperRef.current;
    if (!el) return undefined;

    const updateScale = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setScale(Math.min(rect.width / refCanvasWidth, rect.height / refCanvasHeight));
      }
    };

    updateScale();
    const ro = new ResizeObserver(updateScale);
    ro.observe(el);
    return () => ro.disconnect();
  }, [layers.length, refCanvasWidth, refCanvasHeight]);

  if (layers.length === 0) return null;

  return (
    <div
      ref={wrapperRef}
      className="pro-props-layer"
      style={{
        position: "absolute",
        inset: 0,
        overflow: "hidden",
        pointerEvents: "none",
        zIndex: 20
      }}
      aria-hidden="true"
    >
      {layers.map((layer) => {
        const isVisible = layer.phase === "active";
        return (
          <div
            key={layer.uid}
            style={{
              position: "absolute",
              inset: 0,
              opacity: isVisible ? 1 : 0,
              transition: `opacity ${layer.fadeMs}ms cubic-bezier(0.37, 0, 0.63, 1)`,
              transform: "translateZ(0)",
              pointerEvents: "none",
              zIndex: layer.phase === "exiting" ? 1 : 2
            }}
          >
            <div
              className="propresenter-design-canvas"
              style={{
                width: `${layer.canvasWidth}px`,
                height: `${layer.canvasHeight}px`,
                transform: `translate(-50%, -50%) scale(${scale})`
              }}
            >
              {layer.items.map(({ prop, textMap }) =>
                prop?.layout?.elements?.length > 0 ? (
                  <SinglePropCanvas
                    key={prop.uuid || prop.name}
                    prop={prop}
                    textMap={textMap}
                  />
                ) : (
                  <PropThumbnailFallback
                    key={prop.uuid || prop.name}
                    url={prop.thumbnailUrl}
                  />
                )
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
