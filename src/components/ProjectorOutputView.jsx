import { useState, useEffect, useRef, useCallback } from "react";
import { loadInitialConfig } from "../lib/appConfig";
import { resolveShortcutAction } from "../lib/shortcutConfig";
import { resolveEffectiveSlideConfig } from "../lib/smartScriptureDetector";
import {
  ThemedLyricStage,
  doesThemeHaveSlideMedia,
  doesThemeHaveSlideVideo
} from "./ThemedLyricStage";
import { MediaLayer } from "./MediaLayer";
import { PropsLayer } from "./PropsLayer";
import { VideoInputLayer } from "./VideoInputLayer";
import { loadVideoInputConfig, sanitizeVideoInputConfig } from "../lib/videoInputConfig";
import { MotionLyricOverlay } from "./motion/MotionLyricOverlay";

/**
 * Dedicated Fullscreen Projector / Pop-out Live Program View
 * Loaded when URL has ?mode=projector[&outputId=...] or ?mode=live-popout
 */
export function ProjectorOutputView({ isPopout = false, outputId = "" }) {
  const [slideText, setSlideText] = useState("");
  const [config, setConfig] = useState(() => loadInitialConfig());
  const [themeInfo, setThemeInfo] = useState(null);
  const [countdownRuntime, setCountdownRuntime] = useState(() => ({
    isRunning: false,
    isPaused: false,
    targetEndTimeMs: 0,
    remainingSeconds: 0,
    isFinished: false
  }));
  const [layerState, setLayerState] = useState({
    activeMedia: null,
    mediaTransition: null,
    slideTransition: null,
    stageMessage: "",
    showVideoInput: false,
    activePropLayouts: [],
    propLiveText: "",
    propCueTextBoxes: []
  });
  const [videoInputConfig, setVideoInputConfig] = useState(() => loadVideoInputConfig());
  const [motionClipState, setMotionClipState] = useState({
    activeClip: null,
    nextClip: null
  });
  const [failedMotionUrl, setFailedMotionUrl] = useState("");
  const handleMotionPlaybackError = useCallback((url) => {
    if (url) setFailedMotionUrl(url);
  }, []);
  const bcRef = useRef(null);
  const configRef = useRef(config);
  configRef.current = config;
  const wasScriptureSlideRef = useRef(false);
  const effectiveTargetIdRef = useRef(String(outputId || "").trim());
  effectiveTargetIdRef.current = String(outputId || "").trim();
  const isPrimaryTargetRef = useRef(isPopout || !String(outputId || "").trim());

  useEffect(() => {
    if (isPopout) {
      document.title = "Live Program Preview";
    }
  }, [isPopout]);

  useEffect(() => {
    const bc = new BroadcastChannel("propresenter_animator_channel");
    bcRef.current = bc;

    const effectiveTargetId = String(outputId || "").trim();
    const matchesTarget = (msg) => {
      if (!msg?.outputId) return true;
      if (!effectiveTargetId) {
        return Boolean(msg.isPrimaryPreview);
      }
      return msg.outputId === effectiveTargetId;
    };
    const trackPrimaryFlag = (msg) => {
      if (msg && "isPrimaryPreview" in msg) {
        isPrimaryTargetRef.current = Boolean(msg.isPrimaryPreview);
      }
    };

    bc.onmessage = (event) => {
      const data = event.data;
      if (data?.type === "SLIDE_UPDATE") {
        if (!matchesTarget(data)) return;
        trackPrimaryFlag(data);
        if (data.config) {
          setConfig(data.config);
        }
        if (data.hasThemeInfo) {
          setThemeInfo(data.themeInfo || null);
        }
        if ("motionClipState" in data) {
          setMotionClipState(data.motionClipState || { activeClip: null, nextClip: null });
        }
        setSlideText(data.text || "");
      } else if (data?.type === "CONFIG_UPDATE" && data.config) {
        setConfig(data.config);
      } else if (data?.type === "VIDEO_INPUT_CONFIG_UPDATE") {
        setVideoInputConfig(sanitizeVideoInputConfig(data.videoInputConfig));
      } else if (data?.type === "THEME_UPDATE") {
        if (!matchesTarget(data)) return;
        trackPrimaryFlag(data);
        setThemeInfo(data.themeInfo || null);
      } else if (data?.type === "LAYER_STATE_UPDATE" && data.layerState) {
        if (!matchesTarget(data)) return;
        trackPrimaryFlag(data);
        setLayerState(data.layerState);
      } else if (data?.type === "COUNTDOWN_RUNTIME_UPDATE" && data.runtime) {
        setCountdownRuntime(data.runtime);
      } else if (data?.type === "MOTION_CLIP_UPDATE") {
        if (!matchesTarget(data)) return;
        trackPrimaryFlag(data);
        setMotionClipState({
          activeClip: data.activeClip || null,
          nextClip: data.nextClip || null
        });
      } else if (data?.type === "SYNC_STATE") {
        if (data.videoInputConfig) {
          setVideoInputConfig(sanitizeVideoInputConfig(data.videoInputConfig));
        }
        if (data.primaryOutputId) {
          isPrimaryTargetRef.current =
            isPopout || !effectiveTargetId || data.primaryOutputId === effectiveTargetId;
        }
        if (data.config) setConfig(data.config);
        if (data.countdownRuntime) setCountdownRuntime(data.countdownRuntime);
        const scoped =
          effectiveTargetId && data.outputsById?.[effectiveTargetId]
            ? data.outputsById[effectiveTargetId]
            : null;
        if (scoped) {
          setSlideText(scoped.text || "");
          if ("themeInfo" in scoped) setThemeInfo(scoped.themeInfo || null);
          if (scoped.layerState) setLayerState(scoped.layerState);
          if ("motionClipState" in scoped) {
            setMotionClipState(scoped.motionClipState || { activeClip: null, nextClip: null });
          }
          return;
        }
        setSlideText(data.text || "");
        if ("themeInfo" in data) setThemeInfo(data.themeInfo || null);
        if (data.layerState) setLayerState(data.layerState);
        if ("motionClipState" in data) {
          setMotionClipState(data.motionClipState || { activeClip: null, nextClip: null });
        }
      }
    };

    bc.postMessage({ type: "REQUEST_STATE", outputId: effectiveTargetId });

    const allowHtmlFullscreen = isPopout || !window.electronAPI;
    const toggleFullscreen = () => {
      if (!allowHtmlFullscreen) return;
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => { });
      } else {
        document.exitFullscreen().catch(() => { });
      }
    };
    if (allowHtmlFullscreen) {
      window.addEventListener("dblclick", toggleFullscreen);
    }

    return () => {
      bcRef.current = null;
      bc.close();
      if (allowHtmlFullscreen) {
        window.removeEventListener("dblclick", toggleFullscreen);
      }
    };
  }, [isPopout, outputId]);

  // Forward shortcuts triggered from detached Live Program Preview window to main window
  useEffect(() => {
    if (!isPopout) return undefined;

    const onKeyDown = (e) => {
      const action = resolveShortcutAction(e, configRef.current);
      if (!action) return;
      e.preventDefault();
      try {
        bcRef.current?.postMessage({
          type: "SHORTCUT_ACTION",
          action
        });
      } catch (_) { }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isPopout]);

  const baseEffectiveSlide = resolveEffectiveSlideConfig(config, slideText);
  const hasSlideMedia = doesThemeHaveSlideMedia(themeInfo);
  const isSlideActive = Boolean(slideText) || hasSlideMedia;
  const isCurrentScripture =
    Boolean(slideText) &&
    (baseEffectiveSlide.isScriptureModeActive || themeInfo?.source === "bible-theme");
  const isCurrentVideoLyric = Boolean(isSlideActive && doesThemeHaveSlideVideo(themeInfo));
  const isAutoCalmMode = isCurrentScripture || isCurrentVideoLyric;
  if (isSlideActive) {
    wasScriptureSlideRef.current = isAutoCalmMode;
  }
  const keepCalmFadeOnClear = !isSlideActive && wasScriptureSlideRef.current;
  const effectiveSlide =
    isAutoCalmMode || keepCalmFadeOnClear
      ? {
        ...baseEffectiveSlide,
        animationEnabled: false,
        offTransitionMode: "fade",
        textEffectEnabled: false,
        isScriptureModeActive: isCurrentScripture
      }
      : baseEffectiveSlide;
  const showAutoModeBadge = isAutoCalmMode;
  const autoModeBadgeLabel = isCurrentVideoLyric
    ? "Video Lirik Slide terdeteksi"
    : "Ayat Alkitab terdeteksi";

  const effectiveMotionClip = motionClipState?.activeClip
    ? motionClipState.activeClip.webmUrl &&
      motionClipState.activeClip.webmUrl === failedMotionUrl
      ? motionClipState.activeClip.slideSpec
        ? { ...motionClipState.activeClip, webmUrl: "" }
        : null
      : motionClipState.activeClip
    : null;

  const isMotionOverlayActive = Boolean(
    effectiveMotionClip &&
    (effectiveMotionClip.webmUrl || effectiveMotionClip.slideSpec) &&
    !isCurrentScripture &&
    Boolean(slideText)
  );

  const handleMediaVideoTelemetry = useCallback((telemetry) => {
    if (!isPrimaryTargetRef.current || !bcRef.current) return;
    try {
      bcRef.current.postMessage({
        type: "VIDEO_TELEMETRY",
        source: "media",
        outputId: effectiveTargetIdRef.current,
        telemetry
      });
    } catch (_) {}
  }, []);

  const handleSlideVideoTelemetry = useCallback((telemetry) => {
    if (!isPrimaryTargetRef.current || !bcRef.current) return;
    try {
      bcRef.current.postMessage({
        type: "VIDEO_TELEMETRY",
        source: "slide",
        outputId: effectiveTargetIdRef.current,
        telemetry
      });
    } catch (_) {}
  }, []);

  const handleVideoInputStatusChange = useCallback(
    (status) => {
      if (!bcRef.current) return;
      try {
        bcRef.current.postMessage({
          type: "VIDEO_INPUT_STATUS",
          outputId: effectiveTargetIdRef.current || (isPopout ? "live-popout" : "projector"),
          status
        });
      } catch (_) {}
    },
    [isPopout]
  );

  const content = (
    <>
      <VideoInputLayer
        deviceId={videoInputConfig.deviceId}
        label={videoInputConfig.label}
        visible={Boolean(layerState.showVideoInput)}
        transition={layerState.mediaTransition}
        onStatusChange={handleVideoInputStatusChange}
      />
      <MediaLayer
        media={layerState.activeMedia}
        transition={layerState.mediaTransition}
        onVideoTelemetry={handleMediaVideoTelemetry}
      />
      <MotionLyricOverlay
        activeClip={isMotionOverlayActive ? effectiveMotionClip : null}
        nextClip={motionClipState.nextClip}
        onPlaybackError={handleMotionPlaybackError}
      />
      <ThemedLyricStage
        text={isMotionOverlayActive ? "" : slideText}
        themeInfo={themeInfo}
        presetId={effectiveSlide.presetId}
        durationSeconds={effectiveSlide.durationSeconds}
        animationEnabled={effectiveSlide.animationEnabled}
        offTransitionMode={effectiveSlide.offTransitionMode}
        userOffTransitionMode={config.offTransitionMode || "fade"}
        textEffectEnabled={effectiveSlide.textEffectEnabled}
        textEffectId={config.textEffectId || "ae-wiggle-pos"}
        textEffectIntensity={config.textEffectIntensity ?? 1.0}
        textEffectSpeed={config.textEffectSpeed ?? 1.0}
        slideTransition={layerState.slideTransition}
        countdownConfig={config.countdownOverlay}
        countdownRuntime={countdownRuntime}
        isInteractiveCountdown={false}
        onSlideVideoTelemetry={handleSlideVideoTelemetry}
      />
      <PropsLayer
        props={layerState.activePropLayouts}
        liveText={layerState.propLiveText || ""}
        cueTextBoxes={layerState.propCueTextBoxes || []}
      />
      {layerState.stageMessage && (
        <div className="pro-message-overlay">{layerState.stageMessage}</div>
      )}
    </>
  );

  if (isPopout) {
    return (
      <div className="popout-screen">
        <div
          className={`scripture-detected-badge ${showAutoModeBadge ? "visible" : ""
            }`}
          aria-hidden={!showAutoModeBadge}
        >
          <span className="scripture-badge-dot" />
          <span>{autoModeBadgeLabel}</span>
        </div>
        <div className="popout-stage-canvas">{content}</div>
      </div>
    );
  }

  return <div className="projector-screen">{content}</div>;
}
