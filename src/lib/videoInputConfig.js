/**
 * Pure helpers & localStorage persistence for global Live Input (capture card).
 * Stored separately from profileManager configs so switching or importing profiles
 * never overwrites the local machine's capture card binding.
 */

export const VIDEO_INPUT_STORAGE_KEY = "pro_lyric_video_input";

export const DEFAULT_VIDEO_INPUT_CONFIG = {
  deviceId: "",
  label: ""
};

export function sanitizeVideoInputConfig(raw) {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_VIDEO_INPUT_CONFIG };
  }
  const deviceId = typeof raw.deviceId === "string" ? raw.deviceId.trim() : "";
  const label = typeof raw.label === "string" ? raw.label.trim() : "";
  return {
    deviceId,
    label: deviceId ? label : ""
  };
}

export function loadVideoInputConfig() {
  try {
    if (typeof localStorage === "undefined") {
      return { ...DEFAULT_VIDEO_INPUT_CONFIG };
    }
    const raw = localStorage.getItem(VIDEO_INPUT_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_VIDEO_INPUT_CONFIG };
    return sanitizeVideoInputConfig(JSON.parse(raw));
  } catch (_) {
    return { ...DEFAULT_VIDEO_INPUT_CONFIG };
  }
}

export function saveVideoInputConfig(config) {
  const safe = sanitizeVideoInputConfig(config);
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(VIDEO_INPUT_STORAGE_KEY, JSON.stringify(safe));
    }
  } catch (_) {}
  return safe;
}

/**
 * Matches ProPresenter's GlobalBackground layer transition (used for Live Input fade).
 */
export function resolveVideoInputOpacityTransition(transition) {
  if (!transition || typeof transition !== "object") {
    return "opacity 500ms cubic-bezier(0.37, 0, 0.63, 1)";
  }
  const dur = Number(transition.durationSeconds);
  if (transition.type === "cut" || !Number.isFinite(dur) || dur <= 0.01) {
    return "none";
  }
  const ms = Math.max(16, Math.min(10000, Math.round(dur * 1000)));
  return `opacity ${ms}ms cubic-bezier(0.37, 0, 0.63, 1)`;
}

export function formatVideoInputError(err) {
  const name = String(err?.name || "");
  if (name === "NotReadableError" || name === "TrackStartError") {
    return "Capture card sedang dipakai aplikasi lain (atau driver menolak >1 window).";
  }
  if (name === "NotFoundError" || name === "OverconstrainedError") {
    return "Capture card tidak ditemukan. Cek koneksi kabel atau klik Refresh.";
  }
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return "Izin akses capture card ditolak oleh sistem.";
  }
  if (name === "AbortError") {
    return "Koneksi capture card dibatalkan.";
  }
  return err?.message ? String(err.message) : "Gagal membuka capture card.";
}
