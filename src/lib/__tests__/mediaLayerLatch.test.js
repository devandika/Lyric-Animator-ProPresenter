import { describe, it, expect } from "vitest";
import {
  createMediaLatchState,
  reconcileActiveBackgroundMedia
} from "../mediaLayerLatch.js";

describe("mediaLayerLatch (Slide-included Background Video Persistence)", () => {
  const slideBgVideo = {
    uuid: "cue-vid-1",
    name: "WorshipLoop.mp4",
    fileUrl: "file:///C:/ProPresenter/Media/Assets/WorshipLoop.mp4",
    mediaType: "video",
    transition: { type: "dissolve", durationSeconds: 0.5 }
  };

  const playlistBgVideo = {
    uuid: "pl-vid-9",
    name: "WelcomeLoop.mp4",
    fileUrl: "file:///C:/ProPresenter/Media/Assets/WelcomeLoop.mp4",
    mediaType: "video",
    transition: null
  };

  it("keeps slide-included background video playing when Clear Slide sets themeInfo/cueMedia to null", () => {
    const latch = createMediaLatchState();

    // 1. Trigger Slide 1 (which includes WorshipLoop.mp4)
    const onSlide1 = reconcileActiveBackgroundMedia(latch, {
      showMediaLayer: true,
      activeMediaItem: null,
      resolvedPlaylistMedia: null,
      cueMedia: slideBgVideo,
      cueIdentity: "Song.pro::cue-1"
    });
    expect(onSlide1?.url).toBe(slideBgVideo.fileUrl);
    expect(onSlide1?.mediaType).toBe("video");

    // 2. Operator clicks Clear Slide ("Hapus Slide"): themeInfo becomes null (cueMedia = null),
    // while ProPresenter's Media layer stays active (showMediaLayer = true)
    const afterClearSlide = reconcileActiveBackgroundMedia(latch, {
      showMediaLayer: true,
      activeMediaItem: null,
      resolvedPlaylistMedia: null,
      cueMedia: null,
      cueIdentity: ""
    });
    expect(afterClearSlide).toEqual(onSlide1);

    // 3. Operator clicks Clear Media / Clear All (showMediaLayer = false) -> video stops
    const afterClearMedia = reconcileActiveBackgroundMedia(latch, {
      showMediaLayer: false,
      activeMediaItem: null,
      resolvedPlaylistMedia: null,
      cueMedia: null,
      cueIdentity: ""
    });
    expect(afterClearMedia).toBeNull();
  });

  it("keeps slide-included background video playing across subsequent lyric slides without cueMedia", () => {
    const latch = createMediaLatchState();

    reconcileActiveBackgroundMedia(latch, {
      showMediaLayer: true,
      cueMedia: slideBgVideo,
      cueIdentity: "Song.pro::cue-1"
    });

    // Advance to Slide 2 & Slide 3 (lyrics only, cueMedia: null)
    const onSlide2 = reconcileActiveBackgroundMedia(latch, {
      showMediaLayer: true,
      cueMedia: null,
      cueIdentity: "Song.pro::cue-2"
    });
    expect(onSlide2?.url).toBe(slideBgVideo.fileUrl);
  });

  it("prioritizes slide cueMedia over stale Media Playlist items and switches when a new Media Playlist item is clicked", () => {
    const latch = createMediaLatchState();
    const stalePlaylistItem = { uuid: "pl-vid-9", name: "WelcomeLoop.mp4" };

    // Earlier in service: WelcomeLoop from Media Playlist was active
    const initial = reconcileActiveBackgroundMedia(latch, {
      showMediaLayer: true,
      activeMediaItem: stalePlaylistItem,
      resolvedPlaylistMedia: playlistBgVideo,
      cueMedia: null,
      cueIdentity: ""
    });
    expect(initial?.url).toBe(playlistBgVideo.fileUrl);

    // Operator clicks Song Slide 1 with its own embedded WorshipLoop.mp4 while OpenAPI still reports stalePlaylistItem
    const onSongSlide = reconcileActiveBackgroundMedia(latch, {
      showMediaLayer: true,
      activeMediaItem: stalePlaylistItem,
      resolvedPlaylistMedia: playlistBgVideo,
      cueMedia: slideBgVideo,
      cueIdentity: "Song.pro::cue-1"
    });
    expect(onSongSlide?.url).toBe(slideBgVideo.fileUrl);

    // Operator clicks Clear Slide -> WorshipLoop.mp4 MUST stay on screen, NOT snap back to stale WelcomeLoop!
    const afterClearSlide = reconcileActiveBackgroundMedia(latch, {
      showMediaLayer: true,
      activeMediaItem: stalePlaylistItem,
      resolvedPlaylistMedia: playlistBgVideo,
      cueMedia: null,
      cueIdentity: ""
    });
    expect(afterClearSlide?.url).toBe(slideBgVideo.fileUrl);

    // Operator explicitly clicks a brand new Media Playlist item ("SermonBg.mp4")
    const newPlaylistItem = { uuid: "pl-vid-10", name: "SermonBg.mp4" };
    const newResolved = {
      uuid: "pl-vid-10",
      name: "SermonBg.mp4",
      fileUrl: "file:///C:/ProPresenter/Media/Assets/SermonBg.mp4",
      mediaType: "video",
      transition: null
    };
    const afterNewPlaylistClick = reconcileActiveBackgroundMedia(latch, {
      showMediaLayer: true,
      activeMediaItem: newPlaylistItem,
      resolvedPlaylistMedia: newResolved,
      cueMedia: null,
      cueIdentity: ""
    });
    expect(afterNewPlaylistClick?.url).toBe(newResolved.fileUrl);
  });

  it("keeps active live-alpha stream URL when background transcode upgrades to cached .webm for the same cue and sourceFilePath", () => {
    const latch = createMediaLatchState();
    const sourceFilePath = "C:/ProPresenter/Media/Assets/AlphaIntro.mov";
    const liveStreamCue = {
      uuid: "cue-alpha-1",
      name: "AlphaIntro.mov",
      sourceFilePath,
      filePath: sourceFilePath,
      fileUrl: "http://127.0.0.1:51234/live-alpha?file=AlphaIntro.mov&h=abc",
      mediaType: "video",
      transition: null
    };
    const cachedWebmCue = {
      uuid: "cue-alpha-1",
      name: "AlphaIntro.mov",
      sourceFilePath,
      filePath: sourceFilePath,
      fileUrl: "file:///C:/Users/Test/AppData/Local/ProPresenterLyricAnimator/video_cache/abc.webm",
      mediaType: "video",
      transition: null
    };

    const initial = reconcileActiveBackgroundMedia(latch, {
      showMediaLayer: true,
      cueMedia: liveStreamCue,
      cueIdentity: "Song.pro::cue-1"
    });
    expect(initial?.url).toBe(liveStreamCue.fileUrl);
    expect(initial?.sourceFilePath).toBe(sourceFilePath);

    // Poll runs 1.6s later after ffmpeg finishes caching .webm -> MUST NOT swap URL mid-playback
    const afterCacheReady = reconcileActiveBackgroundMedia(latch, {
      showMediaLayer: true,
      cueMedia: cachedWebmCue,
      cueIdentity: "Song.pro::cue-1"
    });
    expect(afterCacheReady?.url).toBe(liveStreamCue.fileUrl);
    expect(afterCacheReady?.sourceFilePath).toBe(sourceFilePath);

    // Matching playlist entry arriving with the cached URL must NOT hijack/restart the latched cue
    const afterPlaylistUpdate = reconcileActiveBackgroundMedia(latch, {
      showMediaLayer: true,
      activeMediaItem: { uuid: "pl-alpha-1", name: "AlphaIntro.mov" },
      resolvedPlaylistMedia: cachedWebmCue,
      cueMedia: cachedWebmCue,
      cueIdentity: "Song.pro::cue-1"
    });
    expect(afterPlaylistUpdate?.url).toBe(liveStreamCue.fileUrl);

    // Next time media is cleared and re-triggered, it uses the fast cached .webm URL
    reconcileActiveBackgroundMedia(latch, { showMediaLayer: false });
    const retriggered = reconcileActiveBackgroundMedia(latch, {
      showMediaLayer: true,
      cueMedia: cachedWebmCue,
      cueIdentity: "Song.pro::cue-1"
    });
    expect(retriggered?.url).toBe(cachedWebmCue.fileUrl);
  });

  it("uses upgraded cached URL when switching to a different cue with the same sourceFilePath", () => {
    const latch = createMediaLatchState();
    const sourceFilePath = "C:/ProPresenter/Media/Assets/AlphaIntro.mov";
    const liveStreamCue = {
      uuid: "cue-alpha-1",
      name: "AlphaIntro.mov",
      sourceFilePath,
      fileUrl: "http://127.0.0.1:51234/live-alpha?file=AlphaIntro.mov&h=abc",
      mediaType: "video"
    };
    const cachedWebmCue = {
      uuid: "cue-alpha-2",
      name: "AlphaIntro.mov",
      sourceFilePath,
      fileUrl: "file:///C:/cache/abc.webm",
      mediaType: "video"
    };

    reconcileActiveBackgroundMedia(latch, {
      showMediaLayer: true,
      cueMedia: liveStreamCue,
      cueIdentity: "Song.pro::cue-1"
    });

    const onCue2 = reconcileActiveBackgroundMedia(latch, {
      showMediaLayer: true,
      cueMedia: cachedWebmCue,
      cueIdentity: "Song.pro::cue-2"
    });
    expect(onCue2?.url).toBe(cachedWebmCue.fileUrl);
  });
});
