import { describe, it, expect } from "vitest";
import {
  DEFAULT_VIDEO_SLIDE_FADE_SECONDS,
  MAX_GLOBAL_VIDEO_SLIDE_FADE_SECONDS,
  resolveSlideTransitionPolicy
} from "../videoTransitionPolicy.js";

describe("videoTransitionPolicy (A3 slide video transition separation)", () => {
  it("honors explicit ProPresenter per-cue Cut transition for video slides", () => {
    const res = resolveSlideTransitionPolicy({
      hasSlideVideoTransition: true,
      rawSlideTransition: { type: "cut", name: "Cut", durationSeconds: 0, source: "cue-slide" },
      animationEnabled: false,
      offTransitionMode: "fade",
      userOffTransitionMode: "fade"
    });
    expect(res.type).toBe("cut");
    expect(res.durationSeconds).toBe(0);
    expect(res.source).toBe("video-cue-cut");
  });

  it("honors explicit ProPresenter per-cue dissolve duration for video slides", () => {
    const res = resolveSlideTransitionPolicy({
      hasSlideVideoTransition: true,
      rawSlideTransition: { type: "dissolve", name: "Dissolve", durationSeconds: 0.35, source: "cue-slide" },
      animationEnabled: false,
      offTransitionMode: "fade",
      userOffTransitionMode: "cut"
    });
    expect(res.type).toBe("dissolve");
    expect(res.durationSeconds).toBe(0.35);
    expect(res.source).toBe("video-cue-fade");
  });

  it("honors user Cut mode on video slides even when calm mode forces offTransitionMode='fade'", () => {
    const res = resolveSlideTransitionPolicy({
      hasSlideVideoTransition: true,
      rawSlideTransition: { type: "dissolve", name: "Dissolve", durationSeconds: 0.5, source: "global-foreground" },
      animationEnabled: false,
      offTransitionMode: "fade",
      userOffTransitionMode: "cut"
    });
    expect(res.type).toBe("cut");
    expect(res.durationSeconds).toBe(0);
    expect(res.source).toBe("video-user-cut");
  });

  it("caps long global dissolve on video slides and falls back to snappy default fade", () => {
    const capped = resolveSlideTransitionPolicy({
      hasSlideVideoTransition: true,
      rawSlideTransition: { type: "dissolve", name: "Dissolve", durationSeconds: 0.8, source: "global-foreground" },
      animationEnabled: false,
      offTransitionMode: "fade",
      userOffTransitionMode: "fade"
    });
    expect(capped.type).toBe("dissolve");
    expect(capped.durationSeconds).toBe(MAX_GLOBAL_VIDEO_SLIDE_FADE_SECONDS);

    const fallback = resolveSlideTransitionPolicy({
      hasSlideVideoTransition: true,
      rawSlideTransition: { type: "dissolve", name: "Dissolve", durationSeconds: 0, source: "default" },
      animationEnabled: false,
      offTransitionMode: "fade",
      userOffTransitionMode: "fade"
    });
    expect(fallback.durationSeconds).toBe(DEFAULT_VIDEO_SLIDE_FADE_SECONDS);
  });

  it("keeps Scripture / non-video calm fade behavior unchanged", () => {
    const res = resolveSlideTransitionPolicy({
      hasSlideVideoTransition: false,
      rawSlideTransition: { type: "dissolve", name: "Dissolve", durationSeconds: 0.5, source: "global-foreground" },
      animationEnabled: false,
      offTransitionMode: "fade",
      userOffTransitionMode: "cut"
    });
    expect(res.type).toBe("dissolve");
    expect(res.durationSeconds).toBe(0.5);
    expect(res.source).toBe("user-off-mode");
  });
});
