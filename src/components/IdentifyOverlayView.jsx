import { useLayoutEffect } from "react";

/**
 * Pure transparent ProPresenter-style "IDENTIFY" overlay with blue edge accent & glow.
 */
export function IdentifyOverlayView() {
  useLayoutEffect(() => {
    document.documentElement.style.background = "transparent";
    document.documentElement.style.overflow = "hidden";
    document.body.style.background = "transparent";
    document.body.style.overflow = "hidden";
    document.body.style.margin = "0";
    const root = document.getElementById("root");
    if (root) {
      root.style.background = "transparent";
    }
  }, []);

  return (
    <div
      style={{
        width: "100vw",
        height: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "rgba(14, 165, 233, 0.06)",
        border: "8px solid rgba(56, 189, 248, 0.92)",
        boxShadow:
          "inset 0 0 64px rgba(14, 165, 233, 0.5), inset 0 0 18px rgba(56, 189, 248, 0.75)",
        userSelect: "none",
        pointerEvents: "none",
        fontFamily: "'Segoe UI', system-ui, sans-serif",
        boxSizing: "border-box"
      }}
    >
      <div
        style={{
          fontSize: "clamp(48px, 11vmin, 156px)",
          fontWeight: 900,
          letterSpacing: "0.14em",
          lineHeight: 1,
          color: "#f0f9ff",
          WebkitTextStroke: "2px rgba(2, 132, 199, 0.9)",
          textShadow:
            "0 0 28px rgba(56, 189, 248, 0.95), 0 0 12px rgba(14, 165, 233, 0.9), 0 4px 16px rgba(0, 0, 0, 0.75)",
          textAlign: "center"
        }}
      >
        IDENTIFY
      </div>
    </div>
  );
}
