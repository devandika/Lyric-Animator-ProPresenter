import { describe, it, expect } from "vitest";
import {
  computeVideoProgress,
  extractVideoDisplayName,
  formatRemainingVideoTime,
  formatVideoTime,
  resolveEffectiveVideoPlayback
} from "../videoPlaybackState.js";

describe("videoPlaybackState", () => {
  it("formats MM:SS and switches to HH:MM:SS for >= 1 hour", () => {
    expect(formatVideoTime(0)).toBe("00:00");
    expect(formatVideoTime(3.9)).toBe("00:03");
    expect(formatVideoTime(65.2)).toBe("01:05");
    expect(formatVideoTime(3661)).toBe("01:01:01");
    expect(formatVideoTime(-5)).toBe("00:00");
    expect(formatVideoTime(Number.POSITIVE_INFINITY)).toBe("--:--");
    expect(formatVideoTime(Number.NaN)).toBe("--:--");
  });

  it("formats negative remaining time consistently", () => {
    expect(formatRemainingVideoTime(0, 25)).toBe("-00:25");
    expect(formatRemainingVideoTime(3.2, 25.4)).toBe("-00:22");
    expect(formatRemainingVideoTime(25.9, 25.4)).toBe("-00:00");
    expect(formatRemainingVideoTime(10, 3670)).toBe("-01:01:00");
    expect(formatRemainingVideoTime(4, 0)).toBe("--:--");
    expect(formatRemainingVideoTime(4, Number.POSITIVE_INFINITY)).toBe("--:--");
  });

  it("clamps video progress between 0 and 1", () => {
    expect(computeVideoProgress(0, 100)).toBe(0);
    expect(computeVideoProgress(25, 100)).toBe(0.25);
    expect(computeVideoProgress(150, 100)).toBe(1);
    expect(computeVideoProgress(-10, 100)).toBe(0);
    expect(computeVideoProgress(10, 0)).toBe(0);
    expect(computeVideoProgress(10, Number.NaN)).toBe(0);
  });

  it("extracts readable video filename from path, URL, or name", () => {
    expect(
      extractVideoDisplayName({ name: "Stardust Motion Background 23 1080p.mp4" })
    ).toBe("Stardust Motion Background 23 1080p.mp4");
    expect(
      extractVideoDisplayName({
        name: "Media",
        sourceFilePath: "C:\\ProPresenter\\Media\\Worship%20Loop.mp4"
      })
    ).toBe("Worship Loop.mp4");
    expect(
      extractVideoDisplayName({
        fileUrl: "http://127.0.0.1:49999/live-alpha?src=Intro%20Video.mov&foo=1"
      })
    ).toBe("live-alpha");
    expect(
      extractVideoDisplayName({
        sourceFilePath: "D:/Videos/Lyrics/Grace_1080p.mov",
        fileUrl: "http://127.0.0.1:49999/live-alpha?token=abc"
      })
    ).toBe("Grace_1080p.mov");
    expect(extractVideoDisplayName(null)).toBe("");
  });

  it("returns null (idle grey bar) when no media layer or slide video is active", () => {
    const staleProTransport = {
      name: "OldLoop.mp4",
      uuid: "abc-123",
      duration: 60,
      currentTime: 59,
      isPlaying: false,
      audioOnly: false
    };
    expect(
      resolveEffectiveVideoPlayback({
        proTransport: staleProTransport,
        hasActiveBgVideo: false,
        hasSlideVideo: false,
        layersMediaActive: false
      })
    ).toBeNull();
  });

  it("ignores audio_only transport and static image backgrounds", () => {
    expect(
      resolveEffectiveVideoPlayback({
        proTransport: {
          name: "PianoBed.mp3",
          uuid: "aud-1",
          duration: 180,
          currentTime: 12,
          isPlaying: true,
          audioOnly: true
        },
        layersMediaActive: true
      })
    ).toBeNull();

    expect(
      resolveEffectiveVideoPlayback({
        proTransport: {
          name: "OldLoop.mp4",
          uuid: "vid-1",
          duration: 30,
          currentTime: 10,
          isPlaying: false,
          audioOnly: false
        },
        activeMedia: {
          name: "WelcomeBanner.png",
          sourceFilePath: "C:/Media/WelcomeBanner.png",
          mediaType: "image"
        },
        layersMediaActive: true
      })
    ).toBeNull();
  });

  it("prefers ProPresenter transport for background video (including thumbUrl fallback)", () => {
    const res = resolveEffectiveVideoPlayback({
      proTransport: {
        name: "Stardust Motion Background 23 1080p.mp4",
        uuid: "vid-23",
        duration: 25.8,
        currentTime: 3.4,
        isPlaying: true,
        audioOnly: false
      },
      activeMedia: {
        name: "Stardust Motion Background 23 1080p.mp4",
        url: "http://127.0.0.1:50001/v1/media/vid-23/thumbnail?quality=1920",
        mediaType: "image"
      },
      layersMediaActive: true
    });

    expect(res).toMatchObject({
      source: "propresenter",
      name: "Stardust Motion Background 23 1080p.mp4",
      elapsedText: "00:03",
      remainingText: "-00:22",
      hasKnownDuration: true,
      isPlaying: true
    });
    expect(res.progress).toBeCloseTo(3.4 / 25.8, 3);
  });

  it("prefers fresh local slide video telemetry when transport does not match slide video", () => {
    const nowMs = 10_000;
    const res = resolveEffectiveVideoPlayback({
      proTransport: {
        name: "DifferentBg.mp4",
        uuid: "bg-1",
        duration: 120,
        currentTime: 50,
        isPlaying: true,
        audioOnly: false
      },
      localSlideTelemetry: {
        name: "LyricOverlay.mov",
        currentTime: 4.5,
        duration: 20.5,
        isPlaying: true,
        updatedAt: nowMs - 100
      },
      hasSlideVideo: true,
      layersMediaActive: false,
      nowMs
    });

    expect(res).toMatchObject({
      source: "local-slide",
      name: "LyricOverlay.mov",
      elapsedText: "00:04",
      remainingText: "-00:16",
      hasKnownDuration: true
    });
  });

  it("handles unknown stream duration (e.g. /live-alpha?) gracefully", () => {
    const nowMs = 20_000;
    const res = resolveEffectiveVideoPlayback({
      localSlideTelemetry: {
        name: "AnimatedLyric.mov",
        currentTime: 7.2,
        duration: Number.POSITIVE_INFINITY,
        isPlaying: true,
        updatedAt: nowMs - 50
      },
      hasSlideVideo: true,
      nowMs
    });

    expect(res).toMatchObject({
      source: "local-slide",
      name: "AnimatedLyric.mov",
      elapsedText: "00:07",
      remainingText: "--:--",
      hasKnownDuration: false,
      progress: 0
    });
  });

  it("uses ProPresenter transport when it matches the active slide video name", () => {
    const nowMs = 30_000;
    const res = resolveEffectiveVideoPlayback({
      proTransport: {
        name: "WorshipChorus.mp4",
        uuid: "s-1",
        duration: 45,
        currentTime: 12,
        isPlaying: true,
        audioOnly: false
      },
      localSlideTelemetry: {
        name: "WorshipChorus.mp4",
        currentTime: 10,
        duration: Number.POSITIVE_INFINITY,
        isPlaying: true,
        updatedAt: nowMs - 50
      },
      hasSlideVideo: true,
      nowMs
    });

    expect(res).toMatchObject({
      source: "propresenter",
      name: "WorshipChorus.mp4",
      elapsedText: "00:12",
      remainingText: "-00:33",
      hasKnownDuration: true
    });
  });

  it("falls back to local media telemetry when ProPresenter transport is unavailable", () => {
    const nowMs = 40_000;
    const res = resolveEffectiveVideoPlayback({
      proTransport: null,
      localMediaTelemetry: {
        name: "FallbackLoop.mp4",
        currentTime: 8,
        duration: 40,
        isPlaying: true,
        updatedAt: nowMs - 200
      },
      hasActiveBgVideo: true,
      layersMediaActive: true,
      nowMs
    });

    expect(res).toMatchObject({
      source: "local-media",
      name: "FallbackLoop.mp4",
      elapsedText: "00:08",
      remainingText: "-00:32",
      progress: 0.2
    });
  });
});
