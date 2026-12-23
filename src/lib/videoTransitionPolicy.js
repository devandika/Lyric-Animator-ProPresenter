import { DEFAULT_PROPRESENTER_TRANSITION } from "./propresenterTransitions.js";

export const DEFAULT_VIDEO_SLIDE_FADE_SECONDS = 0.18;
export const MAX_GLOBAL_VIDEO_SLIDE_FADE_SECONDS = 0.25;

/**
 * Resolves transition policy for slide-embedded video layers separately from Scripture calm mode,
 * preventing forced 500ms fades from swallowing the opening frames of external .mov lyric videos.
 */
export function resolveSlideTransitionPolicy({
  hasSlideVideoTransition = false,
  rawSlideTransition = null,
  animationEnabled = true,
  offTransitionMode = "fade",
  userOffTransitionMode = ""
} = {}) {
  const rawTrType = rawSlideTransition?.type || "";
  const rawTrName = rawSlideTransition?.name || "";
  const rawTrDuration = Number(rawSlideTransition?.durationSeconds) || 0;
  const rawTrDirection = rawSlideTransition?.direction || "left";
  const rawTrSource = rawSlideTransition?.source || "";

  if (hasSlideVideoTransition) {
    // 1. Honor explicit per-cue transition configured inside ProPresenter
    if (rawTrSource === "cue-slide") {
      if (rawTrType === "cut" || rawTrDuration <= 0.01) {
        return {
          type: "cut",
          name: rawTrName || "Cut",
          durationSeconds: 0,
          direction: "left",
          source: "video-cue-cut"
        };
      }
      return {
        type: "dissolve",
        name: "Fade",
        durationSeconds: Math.max(0.05, rawTrDuration),
        direction: "left",
        source: "video-cue-fade"
      };
    }

    // 2. Honor user's Cut preference without altering Scripture's forced fade mode
    const effectiveUserOff = userOffTransitionMode || offTransitionMode;
    if (effectiveUserOff === "cut") {
      return {
        type: "cut",
        name: "Cut",
        durationSeconds: 0,
        direction: "left",
        source: "video-user-cut"
      };
    }

    // 3. Honor ProPresenter global foreground Cut transition
    if (rawTrType === "cut") {
      return {
        type: "cut",
        name: rawTrName || "Cut",
        durationSeconds: 0,
        direction: "left",
        source: "video-global-cut"
      };
    }

    // 4. Default to a snappy dissolve so initial lyric video frames are visible promptly
    const clampedDur =
      rawTrDuration > 0.01
        ? Math.min(rawTrDuration, MAX_GLOBAL_VIDEO_SLIDE_FADE_SECONDS)
        : DEFAULT_VIDEO_SLIDE_FADE_SECONDS;
    return {
      type: "dissolve",
      name: "Fade",
      durationSeconds: clampedDur,
      direction: "left",
      source: "video-slide-fade"
    };
  }

  if (animationEnabled === false) {
    if (offTransitionMode === "cut") {
      return {
        type: "cut",
        name: "Cut",
        durationSeconds: 0,
        direction: "left",
        source: "user-off-mode"
      };
    }
    return {
      type: "dissolve",
      name: "Fade",
      durationSeconds: rawTrDuration > 0.01 ? rawTrDuration : 0.5,
      direction: "left",
      source: "user-off-mode"
    };
  }

  return {
    type: rawTrType || DEFAULT_PROPRESENTER_TRANSITION.type,
    name: rawTrName || DEFAULT_PROPRESENTER_TRANSITION.name,
    durationSeconds: rawTrDuration,
    direction: rawTrDirection,
    source: rawTrSource || DEFAULT_PROPRESENTER_TRANSITION.source
  };
}

/**
 * Decides whether a slide-embedded <video> must seek back to 00:00 when becoming visible.
 * - After Clear Slide / hide (parked) or rapid re-entry while fading out (exiting), BOTH looping
 *   and one-shot slide videos restart from 00:00.
 * - If already rewound while parked, skip redundant seek to prevent v2.3.20 double-restart.
 * - A looping video staying continuously visible across consecutive lyric slides keeps playing seamlessly.
 */
export function shouldSeekSlideVideoToStart({
  alreadyResetOnPark = false,
  wasHidden = false,
  reenteredFromExit = false,
  cueOrSourceChanged = false,
  isLoop = false,
  isEnded = false,
  isSeekable = true
} = {}) {
  if (!isSeekable) return false;
  if (alreadyResetOnPark) return Boolean(isEnded);
  if (wasHidden || reenteredFromExit) return true;
  if (!isLoop && cueOrSourceChanged) return true;
  return false;
}
