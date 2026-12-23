/**
 * Pure helpers for resolving, formatting, and displaying real-time video
 * playback duration (background media and slide-embedded videos).
 */

const VIDEO_EXT_RE = /\.(mp4|webm|mov|m4v|mkv|avi|wmv|ogv)$/i;
const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|bmp|svg|tiff?|heic)$/i;

function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch (_) {
    return value;
  }
}

function getBaseName(rawPath) {
  const clean = String(rawPath || "").trim().replace(/[?#].*$/, "");
  if (!clean) return "";
  const parts = clean.split(/[\\/]+/).filter(Boolean);
  if (parts.length === 0) return "";
  return safeDecode(parts[parts.length - 1]).trim();
}

function normalizeNameForMatch(name) {
  return getBaseName(name)
    .replace(/\.[^.]+$/, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function isVideoPathOrUrl(value) {
  const clean = String(value || "").trim().replace(/[?#].*$/, "");
  if (!clean) return false;
  if (String(value || "").includes("/live-alpha?")) return true;
  return VIDEO_EXT_RE.test(clean);
}

export function isImagePathOrUrl(value) {
  const clean = String(value || "").trim().replace(/[?#].*$/, "");
  if (!clean) return false;
  return IMAGE_EXT_RE.test(clean);
}

export function isResolvedStaticImageMedia(activeMedia) {
  if (!activeMedia) return false;
  if (activeMedia.mediaType === "video") return false;
  const source = activeMedia.sourceFilePath || "";
  if (source && isImagePathOrUrl(source)) return true;
  const url = String(activeMedia.url || "");
  if (url && !url.includes("/thumbnail") && isImagePathOrUrl(url)) return true;
  if (activeMedia.name && isImagePathOrUrl(activeMedia.name)) return true;
  return false;
}

export function extractVideoDisplayName(input) {
  if (!input) return "";
  if (typeof input === "string") {
    return getBaseName(input);
  }

  const rawName = String(input.name || "").trim();
  const pathCandidate =
    input.sourceFilePath || input.filePath || input.fileUrl || input.url || "";

  if (rawName && !(rawName.toLowerCase() === "media" && pathCandidate)) {
    return getBaseName(rawName) || rawName;
  }

  return getBaseName(pathCandidate) || rawName;
}

/**
 * Formats seconds as MM:SS, switching to HH:MM:SS when >= 1 hour.
 * Returns "--:--" for non-finite values.
 */
export function formatVideoTime(seconds) {
  if (!Number.isFinite(seconds)) return "--:--";
  const totalSec = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const mm = String(mins).padStart(2, "0");
  const ss = String(secs).padStart(2, "0");
  if (hrs > 0) {
    return `${String(hrs).padStart(2, "0")}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

/**
 * Formats remaining playback time as negative -MM:SS (or -HH:MM:SS).
 * Uses whole-second subtraction so elapsed + |remaining| stays steady per tick.
 */
export function formatRemainingVideoTime(currentTime, duration) {
  if (!Number.isFinite(duration) || duration <= 0) return "--:--";
  const safeDuration = Math.max(0, duration);
  const safeCurrent = Number.isFinite(currentTime)
    ? Math.min(safeDuration, Math.max(0, currentTime))
    : 0;
  const remainingSec = Math.max(0, Math.floor(safeDuration) - Math.floor(safeCurrent));
  return `-${formatVideoTime(remainingSec)}`;
}

export function computeVideoProgress(currentTime, duration) {
  if (!Number.isFinite(duration) || duration <= 0 || !Number.isFinite(currentTime)) {
    return 0;
  }
  return Math.min(1, Math.max(0, currentTime / duration));
}

function isTelemetryFresh(entry, nowMs, staleMs) {
  if (!entry || typeof entry !== "object") return false;
  if (typeof entry.updatedAt !== "number") return true;
  return nowMs - entry.updatedAt <= staleMs;
}

function buildDisplayState(source, raw, fallbackName = "") {
  const hasKnownDuration = Number.isFinite(raw.duration) && raw.duration > 0;
  const safeCurrent = Number.isFinite(raw.currentTime)
    ? hasKnownDuration
      ? Math.min(raw.duration, Math.max(0, raw.currentTime))
      : Math.max(0, raw.currentTime)
    : 0;
  const name = extractVideoDisplayName(raw) || extractVideoDisplayName(fallbackName) || "Video";

  return {
    source,
    name,
    currentTime: safeCurrent,
    duration: hasKnownDuration ? raw.duration : 0,
    hasKnownDuration,
    progress: hasKnownDuration ? computeVideoProgress(safeCurrent, raw.duration) : 0,
    elapsedText: formatVideoTime(safeCurrent),
    remainingText: hasKnownDuration
      ? formatRemainingVideoTime(safeCurrent, raw.duration)
      : "--:--",
    isPlaying: Boolean(raw.isPlaying)
  };
}

/**
 * Resolves the single video playback state shown in VideoDurationBar.
 * Returns null when no video is active (grey idle bar).
 */
export function resolveEffectiveVideoPlayback({
  proTransport = null,
  localMediaTelemetry = null,
  localSlideTelemetry = null,
  activeMedia = null,
  hasActiveBgVideo = false,
  hasSlideVideo = false,
  layersMediaActive = false,
  fallbackSlideVideoName = "",
  nowMs = Date.now(),
  telemetryStaleMs = 2500
} = {}) {
  const staticImageBg = isResolvedStaticImageMedia(activeMedia);
  const bgVideoExpected = Boolean(hasActiveBgVideo || (layersMediaActive && !staticImageBg));

  if (!bgVideoExpected && !hasSlideVideo) {
    return null;
  }

  const proName = extractVideoDisplayName(proTransport);
  const proValid = Boolean(
    proTransport &&
      !proTransport.audioOnly &&
      !isImagePathOrUrl(proName) &&
      Number.isFinite(proTransport.duration) &&
      proTransport.duration > 0 &&
      (proName || proTransport.uuid)
  );

  const freshSlide =
    hasSlideVideo && isTelemetryFresh(localSlideTelemetry, nowMs, telemetryStaleMs)
      ? localSlideTelemetry
      : null;

  const freshMedia =
    bgVideoExpected && isTelemetryFresh(localMediaTelemetry, nowMs, telemetryStaleMs)
      ? localMediaTelemetry
      : null;

  const slideFallbackName =
    extractVideoDisplayName(freshSlide) || extractVideoDisplayName(fallbackSlideVideoName);
  const bgFallbackName =
    extractVideoDisplayName(activeMedia) || extractVideoDisplayName(freshMedia);

  // 1. Slide-embedded video active: match ProPresenter transport if it refers to the same video,
  //    otherwise prefer local/projector slide video telemetry.
  if (hasSlideVideo) {
    const proStem = normalizeNameForMatch(proName);
    const slideStem = normalizeNameForMatch(slideFallbackName);
    const proMatchesSlide = Boolean(
      proValid && proStem && slideStem && (proStem === slideStem || proStem.includes(slideStem) || slideStem.includes(proStem))
    );

    if (proMatchesSlide) {
      return buildDisplayState("propresenter", proTransport, slideFallbackName);
    }
    if (freshSlide) {
      return buildDisplayState("local-slide", freshSlide, fallbackSlideVideoName);
    }
    if (proValid && bgVideoExpected) {
      return buildDisplayState("propresenter", proTransport, bgFallbackName);
    }
    if (slideFallbackName) {
      return buildDisplayState(
        "local-slide",
        { name: slideFallbackName, currentTime: 0, duration: 0, isPlaying: true },
        slideFallbackName
      );
    }
  }

  // 2. Background media video: prefer ProPresenter OpenAPI transport when valid (works even with GPU saver).
  if (bgVideoExpected && proValid) {
    return buildDisplayState("propresenter", proTransport, bgFallbackName);
  }

  // 3. Fallback to local/projector <video> element telemetry for background media.
  if (bgVideoExpected && freshMedia) {
    return buildDisplayState("local-media", freshMedia, bgFallbackName);
  }

  // 4. Known local background video metadata exists before first telemetry frame arrives.
  if (hasActiveBgVideo && bgFallbackName) {
    return buildDisplayState(
      "local-media",
      { name: bgFallbackName, currentTime: 0, duration: 0, isPlaying: true },
      bgFallbackName
    );
  }

  return null;
}
