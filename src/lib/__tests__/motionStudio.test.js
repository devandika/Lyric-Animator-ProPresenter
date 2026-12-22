import { describe, it, expect, afterAll } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { createRequire } from "module";
import {
  buildSlidePhrases,
  classifySongSection,
  detectHeroWordIndices,
  generateSlideChoreography,
  generateSongChoreography,
  syncSlidesFromProPresenter,
  switchSlidePhraseMode,
  applyStylePackToSlide
} from "../motion/autoChoreographer.js";
import {
  alignWhisperToSlides,
  detectLyricsLanguage,
  getSlideAudioEndSec,
  realignSingleSlideAfterTime
} from "../motion/whisperAligner.js";
import {
  computeTextHash,
  computeSlideSpecHash,
  isSlidePendingWebmSave,
  normalizeLyricMatchKey,
  formatSlideMovFileBaseName,
  findMatchingVersePositionSlides,
  applySlideSettingsToTarget,
  ENTRANCE_TYPES,
  RESOLUME_V2_ENTRANCE_TYPES
} from "../motion/motionSchema.js";
import { renderMotionFrame, evalEasing } from "../motion/motionCanvasEngine.js";
import { getGroupedLegacyEntrances, evalLegacyPresetEntrance } from "../motion/legacyPresetAdapter.js";
import {
  MOTION_STYLE_PACKS,
  RESOLUME_V2_STYLE_PACKS,
  INK_BRUSH_STYLE_PACKS,
  ALL_STYLE_PACKS,
  getStylePackById
} from "../motion/stylePacks.js";

const require = createRequire(import.meta.url);
const {
  createMotionProjectStore,
  normalizeSongProject,
  MOTION_SCHEMA_VERSION
} = require("../../../electron/motion/motionProjectStore.cjs");
const { extractWordsFromWhisperJson } = require("../../../electron/motion/whisperService.cjs");

describe("Motion Lyric Studio — Offline Choreographer & Style Packs", () => {
  it("provides 16 curated general style packs with no song-specific names", () => {
    expect(MOTION_STYLE_PACKS.length).toBeGreaterThanOrEqual(16);
    const ids = new Set(MOTION_STYLE_PACKS.map((p) => p.id));
    expect(ids.has("worship-cinema-glow")).toBe(true);
    expect(ids.has("vertical-stretch-bloom")).toBe(true);
    expect(ids.has("rack-focus-light-rays")).toBe(true);
    expect(ids.has("neon-repeat-wall")).toBe(true);
    expect(ids.has("outline-ignite-flare")).toBe(true);
    expect(ids.has("glitch-scanline-cyber")).toBe(true);
    expect(ids.has("dynamic-sparks-italic")).toBe(true);
    MOTION_STYLE_PACKS.forEach((p) => {
      expect(p.reference).toBeUndefined();
    });
  });

  it("classifies ProPresenter song sections accurately", () => {
    expect(classifySongSection("Verse 1")).toBe("verse");
    expect(classifySongSection("Pre-Chorus")).toBe("prechorus");
    expect(classifySongSection("Chorus 2")).toBe("chorus");
    expect(classifySongSection("Bridge")).toBe("bridge");
    expect(classifySongSection("Tag / Ending")).toBe("tag");
  });

  it("detects Indonesian worship Hero Words automatically", () => {
    const heroes = detectHeroWordIndices(["Engkaulah", "Raja", "atas", "dunia"], "chorus");
    expect(heroes.has(1)).toBe(true); // Raja
    expect(heroes.has(3)).toBe(true); // dunia
  });

  it("generates deterministic choreography for the same seed and varies on re-roll", () => {
    const slide = {
      uuid: "slide-a",
      groupName: "Chorus",
      text: "Allahku dahsyat\nAllahku berkuasa"
    };
    const a1 = generateSlideChoreography(slide, "editorial-condensed", { seed: 42 });
    const a2 = generateSlideChoreography(slide, "editorial-condensed", { seed: 42 });
    expect(a1.layoutMode).toBe(a2.layoutMode);
    expect(a1.animation.entranceType).toBe(a2.animation.entranceType);
    expect(a1.phrases.length).toBeGreaterThan(0);

    const songSlides = generateSongChoreography(
      [
        { uuid: "s1", groupName: "Verse 1", text: "Dari utara ke selatan\nTerdengar pujian bagi Allah" },
        { uuid: "s2", groupName: "Chorus", text: "Allahku dahsyat\nAllahku berkuasa" }
      ],
      "worship-cinema-glow",
      { seed: 100 }
    );
    expect(songSlides).toHaveLength(2);
    expect(songSlides[0].textHash).toBe(computeTextHash("Dari utara ke selatan\nTerdengar pujian bagi Allah"));
    expect(songSlides[0].phrases[0].independent).toBe(false);
    expect(songSlides[0].phrases[0].styleOverride).toEqual({});
  });

  it("renders both build-up and sequential frames cleanly without runtime errors", () => {
    const calls = [];
    const mockCtx = {
      font: "",
      fillStyle: "",
      strokeStyle: "",
      textAlign: "center",
      textBaseline: "middle",
      globalAlpha: 1,
      globalCompositeOperation: "source-over",
      shadowColor: "",
      shadowBlur: 0,
      shadowOffsetX: 0,
      shadowOffsetY: 0,
      lineWidth: 1,
      lineJoin: "round",
      lineCap: "round",
      clearRect: () => {},
      fillRect: () => {},
      save: () => {},
      restore: () => {},
      translate: () => {},
      rotate: () => {},
      scale: () => {},
      beginPath: () => {},
      moveTo: () => {},
      arc: () => {},
      quadraticCurveTo: () => {},
      closePath: () => {},
      fill: () => {},
      stroke: () => {},
      rect: () => {},
      clip: () => {},
      createLinearGradient: () => ({ addColorStop: () => {} }),
      createRadialGradient: () => ({ addColorStop: () => {} }),
      measureText: (t) => ({ width: String(t || "").length * 24 }),
      fillText: (t) => calls.push(t),
      strokeText: () => {}
    };

    for (const pack of MOTION_STYLE_PACKS) {
      const slide = generateSlideChoreography(
        { uuid: `s-${pack.id}`, groupName: "Chorus", text: "Baris satu\nBaris dua" },
        pack.id,
        { phraseMode: "sequential", seed: 7 }
      );
      slide.phrases[0].independent = true;
      slide.phrases[0].styleOverride = { fontSize: 140, color: "#facc15" };
      renderMotionFrame(mockCtx, slide, 0.35, 960, 540, { isPreview: true });
      renderMotionFrame(mockCtx, slide, 1.0, 960, 540, { isPreview: true });
    }

    // Verify per-character rendering + legacy animationPresets.js adapter (68 presets)
    const legacyGroups = getGroupedLegacyEntrances();
    const totalLegacy = legacyGroups.reduce((sum, g) => sum + g.items.length, 0);
    expect(totalLegacy).toBeGreaterThanOrEqual(60);

    const charSlide = generateSlideChoreography(
      { uuid: "s-char", groupName: "Verse", text: "Damai sejahtera" },
      "worship-cinema-glow",
      { seed: 11 }
    );
    charSlide.animation.unit = "char";
    charSlide.animation.entranceType = "preset:cinematic-blur";
    const beforeCharCalls = calls.length;
    renderMotionFrame(mockCtx, charSlide, 0.7, 960, 540, { isPreview: true });
    expect(calls.length).toBeGreaterThan(beforeCharCalls);

    charSlide.animation.entranceType = "preset:vano-optical-blur";
    renderMotionFrame(mockCtx, charSlide, 0.6, 960, 540, { isPreview: true });

    charSlide.animation.entranceType = "preset:enchanted-bounce";
    renderMotionFrame(mockCtx, charSlide, 0.6, 960, 540, { isPreview: true });

    // Verify unified Per-Baris (unit: "line") rendering path including dynamic tracking expansion
    charSlide.animation.unit = "line";
    charSlide.animation.entranceType = "tracking-contract";
    const beforeLineCalls = calls.length;
    renderMotionFrame(mockCtx, charSlide, 0.35, 960, 540, { isPreview: true });
    expect(calls.length).toBeGreaterThan(beforeLineCalls);

    // Verify mixed per-line independent animation, unit, easing, and effects in the same slide
    const mixedSlide = generateSlideChoreography(
      { uuid: "s-mix", groupName: "Verse 1", text: "Baris pertama\nBaris kedua" },
      "worship-cinema-glow",
      { phraseMode: "build-up", seed: 12 }
    );
    mixedSlide.phrases[0].independent = true;
    mixedSlide.phrases[0].styleOverride = {
      entranceType: "preset:cinematic-blur",
      unit: "char",
      easing: "smooth-cinema",
      effects: { glowIntensity: 40 }
    };
    mixedSlide.phrases[1].independent = true;
    mixedSlide.phrases[1].styleOverride = {
      entranceType: "pop-slam",
      unit: "line",
      easing: "elastic-overshoot",
      effects: { rgbSplit: 8 }
    };
    const beforeMixCalls = calls.length;
    renderMotionFrame(mockCtx, mixedSlide, 1.2, 960, 540, { isPreview: true });
    expect(calls.length).toBeGreaterThan(beforeMixCalls);

    expect(calls.length).toBeGreaterThan(0);
  });

  it("formats .mov filenames using clean section codes and first lyric line", () => {
    const slides = [
      { groupName: "Verse 1", text: "Gita Sorga Bergema\nLahir Raja mulia" },
      { groupName: "Verse 1", text: "Damai dan sejahtera\nturun dalam dunia" },
      { groupName: "Chorus", text: "Allahku dahsyat\nAllahku berkuasa" },
      { groupName: "Verse 2", text: "Yang di sorga disembah" },
      { groupName: "Bridge", text: "Serukan nama-Nya" },
      { groupName: "Pre-Chorus", text: "Engkaulah Raja" },
      { groupName: "Chorus", text: "Allahku dahsyat\nsekali lagi" }
    ];
    expect(formatSlideMovFileBaseName(slides[0], slides, 0)).toBe("V1_Gita Sorga Bergema");
    expect(formatSlideMovFileBaseName(slides[1], slides, 1)).toBe("V1_Damai dan sejahtera");
    expect(formatSlideMovFileBaseName(slides[2], slides, 2)).toBe("C_Allahku dahsyat");
    expect(formatSlideMovFileBaseName(slides[3], slides, 3)).toBe("V2_Yang di sorga disembah");
    expect(formatSlideMovFileBaseName(slides[4], slides, 4)).toBe("B_Serukan nama-Nya");
    expect(formatSlideMovFileBaseName(slides[5], slides, 5)).toBe("PC_Engkaulah Raja");
    expect(formatSlideMovFileBaseName(slides[6], slides, 6)).toBe("C_Allahku dahsyat_2");
  });
});

describe("Motion Lyric Studio — Whisper Forced Alignment", () => {
  it("aligns whisper timestamps with fuzzy matching onto ProPresenter Indonesian lyrics", () => {
    const slides = generateSongChoreography(
      [{ uuid: "s1", groupName: "Chorus", text: "Engkaulah Raja\nAtas dunia" }],
      "worship-cinema-glow",
      { bpm: 72 }
    );
    const whisperWords = [
      { word: "engkaula", start: 10.0, end: 10.7 },
      { word: "raja", start: 10.8, end: 11.9 },
      { word: "atas", start: 12.1, end: 12.6 },
      { word: "dunia", start: 12.7, end: 13.8 }
    ];

    const aligned = alignWhisperToSlides(slides, whisperWords, 74);
    const words = aligned[0].phrases.flatMap((p) => p.words);
    expect(aligned[0].bpm).toBe(74);
    expect(words[0].startTime).toBeCloseTo(0.12, 1);
    expect(words[1].startTime).toBeGreaterThan(words[0].startTime);
    expect(words[3].startTime).toBeGreaterThan(words[2].startTime);
  });
});

describe("Motion Lyric Studio — Project Store & Auto-Cleanup of Old Renders", () => {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "motion-studio-test-"));
  const store = createMotionProjectStore(tmpRoot);

  afterAll(() => {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it("auto-deletes old render files when a slide is re-rendered and indexes live clips", () => {
    const songId = "allahku-dahsyat";
    const rendersDir = store.getSongRendersDir(songId);
    const oldFile = path.join(rendersDir, "slide-1_oldhash11.webm");
    const newFile = path.join(rendersDir, "slide-1_newhash22.webm");
    fs.writeFileSync(oldFile, "old-bytes");
    fs.writeFileSync(newFile, "new-bytes");

    const cleanup = store.cleanupOldSlideRenders(songId, "slide-1", [newFile]);
    expect(cleanup.deleted).toBe(1);
    expect(fs.existsSync(oldFile)).toBe(false);
    expect(fs.existsSync(newFile)).toBe(true);

    store.saveSong({
      songId,
      presentationUuid: "pres-123",
      title: "Allahku Dahsyat",
      slides: [
        {
          slideId: "slide-1",
          slideUuid: "uuid-slide-1",
          index: 0,
          text: "Allahku dahsyat",
          totalDurationSec: 4.0,
          renderState: {
            status: "rendered",
            webmPath: newFile
          }
        }
      ]
    });

    const liveIndex = store.buildLiveMotionIndex();
    expect(liveIndex.songCount).toBe(1);
    expect(liveIndex.bySlideUuid["uuid-slide-1"]?.webmPath).toBe(newFile);
    expect(liveIndex.byTextOnly[normalizeLyricMatchKey("Allahku dahsyat")]?.webmPath).toBe(newFile);

    // Deleting song removes folder & renders completely
    const delRes = store.deleteSong(songId);
    expect(delRes.deleted).toBe(true);
    expect(fs.existsSync(newFile)).toBe(false);
  });

  it("migrates legacy song.json missing nested objects (idle/transform/effects) safely", () => {
    const legacy = normalizeSongProject({
      songId: "old-song",
      title: "Lagu Lama",
      slides: [{ slideId: "s1", text: "Haleluya" }]
    });
    expect(legacy.schemaVersion).toBe(MOTION_SCHEMA_VERSION);
    expect(legacy.slides[0].idle.type).toBe("slow-push");
    expect(legacy.slides[0].transform.offsetX).toBe(0);
    expect(legacy.slides[0].effects.glowIntensity).toBeTypeOf("number");
    expect(legacy.slides[0].renderState.status).toBe("draft");
  });

  it("does not delete another song's .mov files when two songs share the same title", () => {
    const sharedDir = store.getSongMovOutputDir("Kasih Setia");
    const movA = path.join(sharedDir, "V1_Lagu A.mov");
    const movB = path.join(sharedDir, "V1_Lagu B.mov");
    fs.writeFileSync(movA, "mov-a");
    fs.writeFileSync(movB, "mov-b");

    store.saveSong({
      songId: "kasih-a",
      title: "Kasih Setia",
      slides: [{ slideId: "s1", text: "Lagu A", renderState: { status: "rendered", movPath: movA } }]
    });
    store.saveSong({
      songId: "kasih-b",
      title: "Kasih Setia",
      slides: [{ slideId: "s1", text: "Lagu B", renderState: { status: "rendered", movPath: movB } }]
    });

    store.deleteSong("kasih-a");
    expect(fs.existsSync(movA)).toBe(false);
    expect(fs.existsSync(movB)).toBe(true);
    store.deleteSong("kasih-b");
    expect(fs.existsSync(movB)).toBe(false);
  });

  it("handles long spoken intro (>20 tokens) in Whisper forced alignment", () => {
    const slides = generateSongChoreography(
      [{ uuid: "s1", groupName: "Verse 1", text: "Yesus Raja mulia" }],
      "worship-cinema-glow",
      { bpm: 80 }
    );
    const introNoise = Array.from({ length: 24 }, (_, i) => ({
      word: `intro${i}`,
      start: i * 0.4,
      end: i * 0.4 + 0.3
    }));
    const whisperWords = [
      ...introNoise,
      { word: "yesus", start: 15.0, end: 15.6 },
      { word: "raja", start: 15.7, end: 16.3 },
      { word: "mulia", start: 16.5, end: 17.4 }
    ];

    const aligned = alignWhisperToSlides(slides, whisperWords, 80);
    const words = aligned[0].phrases.flatMap((p) => p.words);
    expect(words[0].startTime).toBeCloseTo(0.12, 1);
    expect(words[2].startTime).toBeGreaterThan(words[1].startTime);
  });

  it("evaluates VanoWorship extraKeyframes presets cleanly in legacyPresetAdapter", () => {
    const mid = evalLegacyPresetEntrance("preset:vano-optical-blur", 0, 0.35, 1.0);
    expect(mid).not.toBeNull();
    expect(mid.visible).toBe(true);
    expect(mid.alpha).toBeGreaterThan(0);
    expect(mid.alpha).toBeLessThanOrEqual(1);
  });

  it("strips WL spoken intro and mid-song chatter containing song words via slide-level anchoring", () => {
    const slides = generateSongChoreography(
      [
        { uuid: "s1", groupName: "Verse 1", text: "Gita sorga bergema\nLahir Raja mulia" },
        { uuid: "s2", groupName: "Verse 2", text: "Damai dan sejahtera\nTurun dalam dunia" }
      ],
      "worship-cinema-glow",
      { bpm: 84 }
    );

    const whisperWords = [
      // WL spoken intro (0s - 10s) containing words like "raja", "mulia", "damai", "dunia"
      { word: "mari", start: 1.0, end: 1.3 },
      { word: "kita", start: 1.4, end: 1.7 },
      { word: "sembah", start: 1.8, end: 2.2 },
      { word: "tuhan", start: 2.3, end: 2.7 },
      { word: "raja", start: 2.8, end: 3.1 },
      { word: "mulia", start: 3.2, end: 3.6 },
      { word: "haleluya", start: 4.0, end: 4.6 },
      { word: "angkat", start: 5.0, end: 5.4 },
      { word: "tangan", start: 5.5, end: 5.9 },
      { word: "damai", start: 6.0, end: 6.4 },
      // Real Verse 1 starts at 24.0s
      { word: "gita", start: 24.0, end: 24.5 },
      { word: "sorga", start: 24.6, end: 25.1 },
      { word: "bergema", start: 25.2, end: 26.0 },
      { word: "lahir", start: 26.3, end: 26.8 },
      { word: "raja", start: 26.9, end: 27.3 },
      { word: "mulia", start: 27.4, end: 28.2 },
      // WL chatter between Verse 1 and Verse 2 (30s - 34s)
      { word: "haleluya", start: 30.5, end: 31.1 },
      { word: "sama", start: 31.3, end: 31.6 },
      { word: "sama", start: 31.7, end: 32.0 },
      { word: "katakan", start: 32.2, end: 32.7 },
      { word: "dunia", start: 33.0, end: 33.4 },
      // Real Verse 2 starts at 38.0s
      { word: "damai", start: 38.0, end: 38.5 },
      { word: "dan", start: 38.6, end: 38.9 },
      { word: "sejahtera", start: 39.0, end: 39.9 },
      { word: "turun", start: 40.2, end: 40.7 },
      { word: "dalam", start: 40.8, end: 41.2 },
      { word: "dunia", start: 41.3, end: 42.1 }
    ];

    const aligned = alignWhisperToSlides(slides, whisperWords, 84);
    // Slide 1 must skip WL intro and anchor cleanly at ~23.88s (24.0 - 0.12)
    expect(aligned[0].audioStartSec).toBeCloseTo(23.88, 1);
    // Slide 1 duration must not bleed into mid-song WL chatter at 30.5s
    expect(aligned[0].audioStartSec + aligned[0].totalDurationSec).toBeLessThan(30.5);
    // Slide 2 must skip mid-song WL chatter and anchor cleanly at ~37.88s (38.0 - 0.12)
    expect(aligned[1].audioStartSec).toBeCloseTo(37.88, 1);
    expect(aligned[0].whisperMatched).toBe(true);
    expect(aligned[1].whisperMatched).toBe(true);
  });

  it("reconstructs whole Indonesian words from Whisper BPE subword tokens and ignores non-speech markers", () => {
    const fakeWhisperJson = {
      transcription: [
        {
          offsets: { from: 0, to: 12000 },
          text: "[Musik]",
          tokens: [
            { text: "[_BEG_]", offsets: { from: 0, to: 0 } },
            { text: " [Musik]", offsets: { from: 0, to: 12000 } }
          ]
        },
        {
          offsets: { from: 24000, to: 26500 },
          text: " Gita sorga bergema",
          tokens: [
            { text: " G", offsets: { from: 24000, to: 24200 } },
            { text: "ita", offsets: { from: 24200, to: 24500 } },
            { text: " s", offsets: { from: 24600, to: 24800 } },
            { text: "org", offsets: { from: 24800, to: 25000 } },
            { text: "a", offsets: { from: 25000, to: 25100 } },
            { text: " Ber", offsets: { from: 25200, to: 25500 } },
            { text: "gem", offsets: { from: 25500, to: 25800 } },
            { text: "a", offsets: { from: 25800, to: 26000 } }
          ]
        }
      ]
    };

    const words = extractWordsFromWhisperJson(fakeWhisperJson);
    expect(words.map((w) => w.word)).toEqual(["Gita", "sorga", "Bergema"]);
    expect(words[0].start).toBeCloseTo(24.0, 1);
    expect(words[0].end).toBeCloseTo(24.5, 1);
    expect(words[2].start).toBeCloseTo(25.2, 1);
    expect(words[2].end).toBeCloseTo(26.0, 1);
  });

  it("detects Indonesian vs English lyrics locally and matches singing phonetic variations", () => {
    expect(detectLyricsLanguage([{ text: "Gita sorga bergema\nLahir Raja mulia" }])).toBe("id");
    expect(detectLyricsLanguage([{ text: "Lord You are worthy of all glory and praise" }])).toBe("en");

    const slides = generateSongChoreography(
      [{ uuid: "s1", groupName: "Verse 1", text: "Gita sorga bergema" }],
      "worship-cinema-glow",
      { bpm: 80 }
    );
    const singingWords = [
      { word: "gita", start: 18.0, end: 18.5 },
      { word: "surgaaa", start: 18.6, end: 19.4 },
      { word: "berkema", start: 19.5, end: 20.4 }
    ];
    const aligned = alignWhisperToSlides(slides, singingWords, 80);
    expect(aligned[0].whisperMatched).toBe(true);
    expect(aligned[0].audioStartSec).toBeCloseTo(17.88, 1);
  });

  it("backward-fills leading unmatched Slide 1 from anchored Slide 2 instead of falling back to 0.00s intro", () => {
    const slides = generateSongChoreography(
      [
        { uuid: "s1", groupName: "Verse 1", text: "Gita sorga bergema\nLahir Raja mulia" },
        { uuid: "s2", groupName: "Verse 2", text: "Damai dan sejahtera\nTurun dalam dunia" }
      ],
      "worship-cinema-glow",
      { bpm: 84 }
    );
    // Whisper missed soft Verse 1 completely, only caught Verse 2 at 32.0s
    const whisperWords = [
      { word: "damai", start: 32.0, end: 32.5 },
      { word: "dan", start: 32.6, end: 32.9 },
      { word: "sejahtera", start: 33.0, end: 33.8 },
      { word: "turun", start: 34.0, end: 34.5 },
      { word: "dalam", start: 34.6, end: 35.0 },
      { word: "dunia", start: 35.1, end: 35.9 }
    ];
    const aligned = alignWhisperToSlides(slides, whisperWords, 84);
    expect(aligned[1].whisperMatched).toBe(true);
    expect(aligned[1].audioStartSec).toBeCloseTo(31.88, 1);
    // Slide 1 MUST NOT fall back to 0.00s intro; it should be placed right before Slide 2!
    expect(aligned[0].audioStartSec).toBeGreaterThan(20);
    expect(aligned[0].audioStartSec).toBeLessThan(aligned[1].audioStartSec);
  });

  it("re-detects ONLY Slide N+1 strictly after Slide N without touching Slide N+2", () => {
    const slides = generateSongChoreography(
      [
        { uuid: "s1", groupName: "Verse 1", text: "Gita sorga bergema" },
        { uuid: "s2", groupName: "Verse 2", text: "Damai dan sejahtera" },
        { uuid: "s3", groupName: "Chorus", text: "Allahku dahsyat" }
      ],
      "worship-cinema-glow",
      { bpm: 84 }
    );
    const whisperWords = [
      // Early false occurrence at 10s (before Slide 1's manually set 24.0s)
      { word: "damai", start: 10.0, end: 10.5 },
      { word: "sejahtera", start: 10.6, end: 11.2 },
      // Real Slide 2 at 30.0s (between Slide 1 at 24.0s and Slide 3 at 42.0s)
      { word: "damai", start: 30.0, end: 30.5 },
      { word: "dan", start: 30.6, end: 30.9 },
      { word: "sejahtera", start: 31.0, end: 31.8 },
      // Real Slide 3 at 42.0s
      { word: "allahku", start: 42.0, end: 42.6 },
      { word: "dahsyat", start: 42.7, end: 43.4 }
    ];

    const updatedSlide2 = realignSingleSlideAfterTime(
      { ...slides[1], audioStartSec: 10.0 },
      whisperWords,
      24.8,
      84,
      42.0,
      28.0
    );
    expect(updatedSlide2.audioStartSec).toBeCloseTo(29.88, 1);
    expect(updatedSlide2.audioStartSec).toBeGreaterThan(24.8);
    expect(updatedSlide2.audioStartSec).toBeLessThan(42.0);
  });

  it("enforces Slide N+1 strictly after Slide N's end pin (ignoring occurrences inside Slide N's pin span)", () => {
    const slides = generateSongChoreography(
      [
        { uuid: "s1", groupName: "Verse 1", text: "Gita sorga bergema" },
        { uuid: "s2", groupName: "Verse 2", text: "Damai dan sejahtera" }
      ],
      "worship-cinema-glow",
      { bpm: 84 }
    );
    const prevSlide = { ...slides[0], audioStartSec: 20.0, totalDurationSec: 6.0 };
    const prevEnd = getSlideAudioEndSec(prevSlide);
    expect(prevEnd).toBe(26.0);

    const whisperWords = [
      // Occurrence at 22.0s is after prevStart+0.8s (20.8s) but BEFORE prevEnd (26.0s) — must be ignored!
      { word: "damai", start: 22.0, end: 22.4 },
      { word: "dan", start: 22.5, end: 22.8 },
      { word: "sejahtera", start: 22.9, end: 23.6 },
      // Real occurrence after prevEnd (26.0s)
      { word: "damai", start: 28.0, end: 28.5 },
      { word: "dan", start: 28.6, end: 28.9 },
      { word: "sejahtera", start: 29.0, end: 29.8 }
    ];

    const updated = realignSingleSlideAfterTime(
      { ...slides[1], audioStartSec: 22.0 },
      whisperWords,
      prevEnd,
      84,
      null,
      prevEnd
    );
    expect(updated.whisperMatched).toBe(true);
    expect(updated.audioStartSec).toBeGreaterThanOrEqual(prevEnd);
    expect(updated.audioStartSec).toBeCloseTo(27.88, 1);
  });

  it("clamps matched Slide N+1 with back-filled leading words to >= prevEnd instead of rejecting the match", () => {
    const slides = generateSongChoreography(
      [{ uuid: "s2", groupName: "Verse 2", text: "Sungguh damai dan sejahtera" }],
      "worship-cinema-glow",
      { bpm: 72 }
    );
    const prevEnd = 26.0;
    // First word "Sungguh" missed by Whisper; remaining words start right at 26.05s
    const whisperWords = [
      { word: "damai", start: 26.05, end: 26.4 },
      { word: "dan", start: 26.45, end: 26.7 },
      { word: "sejahtera", start: 26.8, end: 27.6 }
    ];

    const updated = realignSingleSlideAfterTime(
      { ...slides[0], audioStartSec: 18.0 },
      whisperWords,
      prevEnd,
      72,
      null,
      prevEnd
    );
    expect(updated.whisperMatched).toBe(true);
    expect(updated.audioStartSec).toBeGreaterThanOrEqual(prevEnd);
  });

  it("detects Baris 2 start & end accurately across a 3.5s musical pause and misheard middle words", () => {
    const slides = generateSongChoreography(
      [
        {
          uuid: "s1",
          groupName: "Verse 1",
          text: "Gita sorga bergema\nLahir Raja yang sangat mulia"
        },
        {
          uuid: "s2",
          groupName: "Verse 1",
          text: "Damai dan sejahtera"
        }
      ],
      "worship-cinema-glow",
      { bpm: 78 }
    );
    const whisperWords = [
      // Baris 1: 10.0s .. 12.2s
      { word: "gita", start: 10.0, end: 10.6 },
      { word: "sorga", start: 10.7, end: 11.4 },
      { word: "bergema", start: 11.5, end: 12.2 },
      // 3.6s musical breath/pause before Baris 2!
      // Baris 2: 15.8s .. 19.2s (middle words misheard by Whisper, only start 'lahir' & end 'mulia' clear)
      { word: "lahir", start: 15.8, end: 16.4 },
      { word: "raha", start: 16.5, end: 17.1 },
      { word: "nnn", start: 17.2, end: 17.8 },
      { word: "aaa", start: 17.9, end: 18.4 },
      { word: "mulia", start: 18.5, end: 19.2 },
      // Slide 2 at 22.0s
      { word: "damai", start: 22.0, end: 22.6 },
      { word: "dan", start: 22.7, end: 23.0 },
      { word: "sejahtera", start: 23.1, end: 24.0 }
    ];

    const aligned = alignWhisperToSlides(slides, whisperWords, 78);
    const s1 = aligned[0];
    expect(s1.phrases).toHaveLength(2);
    // Baris 1 starts near 0.12s
    expect(s1.phrases[0].startTime).toBeCloseTo(0.12, 1);
    // Baris 2 starts near 0.12 + (15.8 - 10.0) = 5.92s (NOT clamped back to ~2.5s!)
    expect(s1.phrases[1].startTime).toBeGreaterThan(5.5);
    expect(s1.phrases[1].startTime).toBeLessThan(6.3);
    // Baris 2 duration covers 15.8s -> 19.2s (~3.4s + 0.15s)
    expect(s1.phrases[1].duration).toBeGreaterThan(3.1);
    expect(s1.phrases[1].duration).toBeLessThan(4.2);
  });
});

describe("Motion Lyric Studio — Verse Position Matching & Apply Settings With Timeline", () => {
  it("finds same-position slides across other verses/choruses", () => {
    const slides = [
      { groupName: "Verse 1", text: "Bait 1 baris 1" }, // 0 -> V1 pos 1
      { groupName: "Verse 1", text: "Bait 1 baris 2" }, // 1 -> V1 pos 2
      { groupName: "Chorus 1", text: "Reff 1 baris 1" }, // 2 -> C1 pos 1
      { groupName: "Verse 2", text: "Bait 2 baris 1" }, // 3 -> V2 pos 1
      { groupName: "Verse 2", text: "Bait 2 baris 2" }, // 4 -> V2 pos 2
      { groupName: "Chorus 2", text: "Reff 2 baris 1" }, // 5 -> C2 pos 1
      { groupName: "Bait 3", text: "Bait 3 baris 1" }   // 6 -> V3 pos 1
    ];

    const v1Slide1 = findMatchingVersePositionSlides(slides, 0);
    expect(v1Slide1.posInGroup).toBe(1);
    expect(v1Slide1.targetIndices).toEqual([3, 6]);
    expect(v1Slide1.targetGroupNames).toEqual(["Verse 2", "Bait 3"]);

    const v1Slide2 = findMatchingVersePositionSlides(slides, 1);
    expect(v1Slide2.posInGroup).toBe(2);
    expect(v1Slide2.targetIndices).toEqual([4]);

    const c1Slide1 = findMatchingVersePositionSlides(slides, 2);
    expect(c1Slide1.targetIndices).toEqual([5]);
  });

  it("copies style, timeline durations, phrase startTimes, and Sendiri overrides while keeping target lyrics and audioStartSec", () => {
    const source = {
      slideId: "v1-s1",
      groupName: "Verse 1",
      text: "Gita sorga bergema\nLahir Raja mulia",
      audioStartSec: 12.5,
      stylePackId: "kinetic-praise-slam",
      layoutMode: "stacked-poster",
      phraseMode: "sequential",
      totalDurationSec: 6.4,
      holdDurationSec: 2.1,
      typography: { fontFamily: "Oswald", fontSize: 118, color: "#ffd166" },
      transform: { offsetX: 10, offsetY: -20, rotation: 2 },
      animation: { entranceType: "pop-slam", unit: "word", easing: "expo-out" },
      effects: { glowIntensity: 35 },
      idle: { type: "slow-push", intensity: 0.4 },
      phrases: [
        {
          id: "p1",
          text: "Gita sorga bergema",
          startTime: 0.25,
          duration: 2.4,
          independent: true,
          styleOverride: { typography: { fontSize: 132, color: "#ffea00" } },
          words: [{ text: "Gita" }, { text: "sorga" }, { text: "bergema" }]
        },
        {
          id: "p2",
          text: "Lahir Raja mulia",
          startTime: 2.9,
          duration: 2.1,
          independent: false,
          styleOverride: {},
          words: [{ text: "Lahir" }, { text: "Raja" }, { text: "mulia" }]
        }
      ]
    };

    const target = {
      slideId: "v2-s1",
      groupName: "Verse 2",
      text: "Yang di sorga disembah\nKristus Raja yang baka\nLahir dalam dunia",
      audioStartSec: 48.2,
      stylePackId: "worship-cinema-glow",
      layoutMode: "centered-hero",
      phraseMode: "build-up",
      totalDurationSec: 4.0,
      holdDurationSec: 1.2,
      typography: { fontFamily: "Montserrat", fontSize: 90, color: "#ffffff" },
      transform: { offsetX: 0, offsetY: 0, rotation: 0 },
      animation: { entranceType: "blur-rise", unit: "word", easing: "snappy-pop" },
      effects: { glowIntensity: 10 },
      idle: { type: "none", intensity: 0 },
      phrases: [
        {
          id: "t1",
          text: "Yang di sorga disembah",
          startTime: 0,
          duration: 1.5,
          words: [{ text: "Yang" }, { text: "di" }, { text: "sorga" }, { text: "disembah" }]
        },
        {
          id: "t2",
          text: "Kristus Raja yang baka",
          startTime: 1.5,
          duration: 1.5,
          words: [{ text: "Kristus" }, { text: "Raja" }, { text: "yang" }, { text: "baka" }]
        },
        {
          id: "t3",
          text: "Lahir dalam dunia",
          startTime: 3.0,
          duration: 1.0,
          words: [{ text: "Lahir" }, { text: "dalam" }, { text: "dunia" }]
        }
      ]
    };

    const applied = applySlideSettingsToTarget(source, target, { includeTimeline: true });

    // Lyrics, ID, groupName, and audioStartSec remain intact
    expect(applied.slideId).toBe("v2-s1");
    expect(applied.groupName).toBe("Verse 2");
    expect(applied.text).toBe(target.text);
    expect(applied.audioStartSec).toBe(48.2);
    expect(applied.phrases[0].text).toBe("Yang di sorga disembah");

    // Style & timeline copied identically
    expect(applied.layoutMode).toBe("stacked-poster");
    expect(applied.phraseMode).toBe("sequential");
    expect(applied.totalDurationSec).toBe(6.4);
    expect(applied.typography.fontFamily).toBe("Oswald");
    expect(applied.phrases[0].startTime).toBe(0.25);
    expect(applied.phrases[0].duration).toBe(2.4);
    expect(applied.phrases[0].independent).toBe(true);
    expect(applied.phrases[0].styleOverride.typography.fontSize).toBe(132);
    expect(applied.phrases[1].startTime).toBe(2.9);
    expect(applied.phrases[1].duration).toBe(2.1);

    // Extra 3rd phrase in target is placed cleanly after phrase 2 without overlap
    expect(applied.phrases[2].startTime).toBe(5.0);
    expect(applied.phrases[2].duration).toBe(2.1);
  });

  it("outputs tight per-phrase and union bounding boxes via boundsOut in renderMotionFrame", () => {
    const slide = generateSlideChoreography(
      { text: "Gita sorga bergema\nLahir Raja mulia", groupName: "Verse 1", index: 0 },
      "worship-cinema-glow",
      { bpm: 76 }
    );
    const mockCtx = {
      save() {},
      restore() {},
      clearRect() {},
      fillRect() {},
      translate() {},
      rotate() {},
      scale() {},
      beginPath() {},
      rect() {},
      clip() {},
      moveTo() {},
      quadraticCurveTo() {},
      stroke() {},
      fillText() {},
      strokeText() {},
      createLinearGradient() {
        return { addColorStop() {} };
      },
      measureText(txt) {
        return { width: String(txt || "").length * 24 };
      }
    };
    const boundsOut = { phrases: {}, union: null };
    renderMotionFrame(mockCtx, slide, 2.0, 960, 540, { isPreview: true, boundsOut });

    expect(boundsOut.phrases[0]).toBeTruthy();
    expect(boundsOut.phrases[1]).toBeTruthy();
    expect(boundsOut.phrases[0].width).toBeGreaterThan(0);
    expect(boundsOut.phrases[0].width).toBeLessThan(1);
    expect(boundsOut.phrases[0].height).toBeGreaterThan(0);
    expect(boundsOut.phrases[0].height).toBeLessThan(0.5);
    expect(boundsOut.union).toBeTruthy();
    expect(boundsOut.union.height).toBeGreaterThan(boundsOut.phrases[0].height);
    expect(boundsOut.union.y).toBeLessThanOrEqual(boundsOut.phrases[0].y);

    // Early frame where only phrase 0 has started: union should tightly match phrase 0 only
    const earlyBounds = { phrases: {}, union: null };
    const earlyTime = (slide.phrases[0]?.startTime || 0) + 0.05;
    if ((slide.phrases[1]?.startTime || 0) > earlyTime) {
      renderMotionFrame(mockCtx, slide, earlyTime, 960, 540, { isPreview: true, boundsOut: earlyBounds });
      expect(earlyBounds.phrases[0].visibleAtTime).toBe(true);
      expect(earlyBounds.phrases[1].visibleAtTime).toBe(false);
      expect(earlyBounds.union.height).toBeCloseTo(earlyBounds.phrases[0].height, 4);
    }
  });

  it("refreshes edited ProPresenter slide (e.g. 1 line -> 2 lines) without resetting custom styles or touching other slides", () => {
    const baseSlides = generateSongChoreography(
      [
        { uuid: "u-1", groupName: "Verse 1", text: "Hai dunia gembiralah" },
        { uuid: "u-2", groupName: "Verse 1", text: "Dan sambut Rajamu" },
        { uuid: "u-3", groupName: "Verse 1", text: "Di hatimu terimalah bersama bersyukur" }
      ],
      "worship-cinema-glow",
      { bpm: 78 }
    );
    // Simulate user customizing Slide 1 (rendered) and Slide 3 (custom font, color, layout, audioStartSec, line 1 override)
    baseSlides[0].renderState = { status: "rendered", webmPath: "s1.webm", movPath: "", renderedSpecHash: "abc" };
    baseSlides[2].layoutMode = "stacked-poster";
    baseSlides[2].typography = { ...baseSlides[2].typography, fontFamily: "Oswald", fontSize: 124, color: "#ffd166" };
    baseSlides[2].audioStartSec = 24.5;
    baseSlides[2].renderState = { status: "rendered", webmPath: "s3.webm", movPath: "", renderedSpecHash: "def" };
    baseSlides[2].phrases[0] = {
      ...baseSlides[2].phrases[0],
      offsetX: 18,
      offsetY: -12,
      independent: true,
      styleOverride: { typography: { color: "#38bdf8" } }
    };

    const existingSong = {
      songId: "hai-dunia",
      title: "Hai Dunia",
      stylePackId: "worship-cinema-glow",
      bpm: 78,
      slides: baseSlides
    };

    // ProPresenter splits Slide 3 into 2 lines while Slide 1 & 2 stay identical
    const incoming = [
      { uuid: "u-1", groupName: "Verse 1", text: "Hai dunia gembiralah" },
      { uuid: "u-2", groupName: "Verse 1", text: "Dan sambut Rajamu" },
      { uuid: "u-3", groupName: "Verse 1", text: "Di hatimu terimalah\nBersama bersyukur" }
    ];

    const res = syncSlidesFromProPresenter(existingSong, incoming);
    expect(res.unchangedCount).toBe(2);
    expect(res.updatedCount).toBe(1);
    expect(res.addedCount).toBe(0);

    // Slide 1 untouched including rendered status
    expect(res.slides[0].renderState.status).toBe("rendered");
    expect(res.slides[0].renderState.webmPath).toBe("s1.webm");

    // Slide 3 now has 2 phrases, but keeps ALL custom edits & marks only Slide 3 stale
    expect(res.slides[2].phrases.length).toBe(2);
    expect(res.slides[2].phrases[0].text).toBe("Di hatimu terimalah");
    expect(res.slides[2].phrases[1].text).toBe("Bersama bersyukur");
    expect(res.slides[2].layoutMode).toBe("stacked-poster");
    expect(res.slides[2].typography.fontFamily).toBe("Oswald");
    expect(res.slides[2].typography.fontSize).toBe(124);
    expect(res.slides[2].audioStartSec).toBe(24.5);
    expect(res.slides[2].phrases[0].offsetX).toBe(18);
    expect(res.slides[2].phrases[0].independent).toBe(true);
    expect(res.slides[2].phrases[0].styleOverride.typography.color).toBe("#38bdf8");
    expect(res.slides[2].renderState.status).toBe("stale");
  });
});

describe("Motion Lyric Studio — Resolume V2 Built-In Pack (35 separate styles)", () => {
  it("keeps original 16 packs untouched and adds 35 distinct V2 packs with zero collisions", () => {
    expect(MOTION_STYLE_PACKS).toHaveLength(16);
    expect(RESOLUME_V2_STYLE_PACKS).toHaveLength(35);
    expect(INK_BRUSH_STYLE_PACKS).toHaveLength(4);
    expect(ALL_STYLE_PACKS).toHaveLength(55);

    const origIds = new Set(MOTION_STYLE_PACKS.map((p) => p.id));
    const v2Ids = new Set();
    for (const p of RESOLUME_V2_STYLE_PACKS) {
      expect(p.id.startsWith("v2-")).toBe(true);
      expect(origIds.has(p.id)).toBe(false);
      expect(v2Ids.has(p.id)).toBe(false);
      v2Ids.add(p.id);
      expect(p.collection).toBe("v2-resolume");
      expect(p.category.startsWith("V2 · ")).toBe(true);
      expect(p.lockEntrance).toBe(true);
      expect(p.exactVfx).toBe(true);
      expect(p.reference).toBeUndefined();
      expect(getStylePackById(p.id).id).toBe(p.id);
    }

    expect(ENTRANCE_TYPES).toHaveLength(15);
    expect(RESOLUME_V2_ENTRANCE_TYPES).toHaveLength(15);
    const origEnt = new Set(ENTRANCE_TYPES.map((e) => e.id));
    for (const e of RESOLUME_V2_ENTRANCE_TYPES) {
      expect(origEnt.has(e.id)).toBe(false);
    }
  });

  it("preserves exact entranceType, staggerSec, glow, and RGB split when lockEntrance/exactVfx are set", () => {
    const cleanShadow = generateSlideChoreography(
      { uuid: "v2-1", groupName: "Verse", text: "Dari utara ke selatan\nTerdengar pujian" },
      "v2-cond-shadow-stagger",
      { seed: 99 }
    );
    expect(cleanShadow.animation.entranceType).toBe("word-fade-clean");
    expect(cleanShadow.animation.staggerSec).toBe(0.1);
    expect(cleanShadow.effects.glowIntensity).toBe(0);
    expect(cleanShadow.idle.type).toBe("none");

    const waterfall = generateSlideChoreography(
      { uuid: "v2-2", groupName: "Chorus", text: "Engkaulah Raja\nAtas dunia" },
      "v2-slitscan-waterfall-rgb",
      { seed: 123 }
    );
    expect(waterfall.animation.entranceType).toBe("slit-scan-waterfall");
    expect(waterfall.effects.rgbSplit).toBe(20);
    expect(waterfall.effects.rgbSplitBurstOnly).toBe(true);

    const cel = generateSlideChoreography(
      { uuid: "v2-3", groupName: "Verse", text: "Cahaya baru" },
      "v2-cel-twos-swoosh",
      { seed: 77 }
    );
    expect(cel.animation.posterizeFps).toBe(15);
    expect(cel.effects.rgbSplit).toBe(10);
    expect(cel.effects.rgbSplitY).toBe(-8);

    // Custom cubicBezier evaluation works with overshoot
    const mid = evalEasing(0.35, "expo-out", [0.097, 1.174, 0.541, 0.973]);
    expect(mid).toBeGreaterThan(0.5);
    expect(mid).toBeLessThan(1.25);
  });

  it("renders all 35 V2 packs across build-up and sequential frames cleanly", () => {
    const mockCtx = {
      font: "",
      fillStyle: "",
      strokeStyle: "",
      textAlign: "center",
      textBaseline: "middle",
      globalAlpha: 1,
      globalCompositeOperation: "source-over",
      shadowColor: "",
      shadowBlur: 0,
      shadowOffsetX: 0,
      shadowOffsetY: 0,
      lineWidth: 1,
      lineJoin: "round",
      lineCap: "round",
      clearRect: () => {},
      fillRect: () => {},
      save: () => {},
      restore: () => {},
      translate: () => {},
      rotate: () => {},
      scale: () => {},
      beginPath: () => {},
      moveTo: () => {},
      arc: () => {},
      quadraticCurveTo: () => {},
      closePath: () => {},
      fill: () => {},
      stroke: () => {},
      rect: () => {},
      clip: () => {},
      createLinearGradient: () => ({ addColorStop: () => {} }),
      createRadialGradient: () => ({ addColorStop: () => {} }),
      measureText: (t) => ({ width: String(t || "").length * 24 }),
      fillText: () => {},
      strokeText: () => {}
    };

    for (const pack of RESOLUME_V2_STYLE_PACKS) {
      for (const mode of ["build-up", "sequential"]) {
        const slide = generateSlideChoreography(
          { uuid: `s-${pack.id}-${mode}`, groupName: "Chorus", text: "Baris satu\nBaris dua" },
          pack.id,
          { phraseMode: mode, seed: 42 }
        );
        for (const t of [0.16, 0.3, 0.65, 1.25]) {
          expect(() =>
            renderMotionFrame(mockCtx, slide, t, 960, 540, { isPreview: true })
          ).not.toThrow();
        }
      }
    }

    // Verify 15fps posterization freezes identical snapshots inside a 1/15s bucket
    const opsA = [];
    const opsB = [];
    const makeSpy = (arr) => ({
      ...mockCtx,
      fillText: (t, x, y) => arr.push([t, Math.round(x), Math.round(y)])
    });
    const celSlide = generateSlideChoreography(
      { uuid: "cel-snap", groupName: "Verse", text: "Cahaya baru" },
      "v2-cel-twos-swoosh",
      { seed: 7 }
    );
    renderMotionFrame(makeSpy(opsA), celSlide, 0.21, 960, 540, { isPreview: true });
    renderMotionFrame(makeSpy(opsB), celSlide, 0.24, 960, 540, { isPreview: true });
    expect(opsA).toEqual(opsB);

    let arcCurves = 0;
    const arcSpy = { ...mockCtx, quadraticCurveTo: () => { arcCurves += 1; } };
    for (const t of [0.05, 0.16, 0.3, 0.65]) {
      renderMotionFrame(arcSpy, celSlide, t, 960, 540, { isPreview: true });
    }
    expect(arcCurves).toBe(0);
  });
});

describe("Motion Lyric Studio — Push-Up Mode (dynamic line reflow)", () => {
  it("keeps every line separate with default pushUpAtSec markers on all lines except the last", () => {
    const twoLine = buildSlidePhrases("Baris satu\nBaris dua", {
      phraseMode: "push-up",
      bpm: 80,
      staggerSec: 0.12
    });
    expect(twoLine.phrases).toHaveLength(2);
    expect(twoLine.phrases.map((p) => p.text)).toEqual(["Baris satu", "Baris dua"]);
    expect(twoLine.phrases[0].pushUpAtSec).toBeGreaterThan(twoLine.phrases[0].startTime);
    expect(twoLine.phrases[0].pushUpAtSec).toBeLessThan(
      twoLine.phrases[0].startTime + twoLine.phrases[0].duration
    );
    expect(twoLine.phrases[1].pushUpAtSec).toBeUndefined();
    expect(twoLine.phrases[1].pushJoinPrev).toBe(false);

    const fourLine = buildSlidePhrases("Satu\nDua\nTiga\nEmpat", {
      phraseMode: "push-up",
      bpm: 80,
      staggerSec: 0.12
    });
    expect(fourLine.phrases).toHaveLength(4);
    expect(fourLine.phrases.map((p) => p.text)).toEqual(["Satu", "Dua", "Tiga", "Empat"]);
    expect(fourLine.phrases[0].pushUpAtSec).toBeTypeOf("number");
    expect(fourLine.phrases[1].pushUpAtSec).toBeTypeOf("number");
    expect(fourLine.phrases[2].pushUpAtSec).toBeTypeOf("number");
    expect(fourLine.phrases[3].pushUpAtSec).toBeUndefined();

    // Verify existing sequential mode keeps its original 2-line split behavior untouched
    const seqTwo = buildSlidePhrases("Baris satu\nBaris dua", {
      phraseMode: "sequential",
      bpm: 80,
      staggerSec: 0.12
    });
    expect(seqTwo.phrases).toHaveLength(2);
  });

  it("triggers Line 1 rise from pushUpAtSec while keeping Line 2 locked at its final Y and supports adjacent group joins", () => {
    const noop = () => {};
    const mockCtx = {
      save: noop,
      restore: noop,
      clearRect: noop,
      fillRect: noop,
      translate: noop,
      rotate: noop,
      scale: noop,
      beginPath: noop,
      moveTo: noop,
      arc: noop,
      quadraticCurveTo: noop,
      closePath: noop,
      fill: noop,
      stroke: noop,
      rect: noop,
      clip: noop,
      createLinearGradient: () => ({ addColorStop: noop }),
      createRadialGradient: () => ({ addColorStop: noop }),
      measureText: (t) => ({ width: String(t || "").length * 24 }),
      fillText: noop,
      strokeText: noop
    };

    const slide = generateSlideChoreography(
      { uuid: "push-1", groupName: "Verse", text: "Baris satu\nBaris dua" },
      "v2-cond-shadow-stagger",
      { phraseMode: "push-up", bpm: 80, seed: 42 }
    );
    slide.idle = { type: "none", intensity: 0 };
    // Put yellow marker intentionally AFTER Line 2 startTime to prove it decouples from Line 2
    const triggerSec = 2.0;
    slide.phrases[0].pushUpAtSec = triggerSec;

    // 1. Before pushUpAtSec (even if Line 2 already started): Line 1 sits right at center (540), Line 2 is already at final Y
    const boxesBefore = [];
    renderMotionFrame(mockCtx, slide, triggerSec - 0.1, 1920, 1080, { hitBoxes: boxesBefore });
    expect(boxesBefore).toHaveLength(2);
    expect(Math.abs(boxesBefore[0].centerY - 540)).toBeLessThan(0.5);
    const line2FinalY = boxesBefore[1].centerY;
    expect(line2FinalY).toBeGreaterThan(540);

    // 2. Midway through rise: Line 1 moves up; Line 2 stays locked at final Y
    const boxesMid = [];
    renderMotionFrame(mockCtx, slide, triggerSec + 0.3, 1920, 1080, { hitBoxes: boxesMid });
    expect(boxesMid[0].centerY).toBeLessThan(540);
    expect(Math.abs(boxesMid[1].centerY - line2FinalY)).toBeLessThan(0.01);

    // 3. After curve settles (0.85s): Line 1 above center, Line 2 still locked at final Y, balanced around 540
    const boxesAfter = [];
    renderMotionFrame(mockCtx, slide, triggerSec + 0.95, 1920, 1080, { hitBoxes: boxesAfter });
    expect(boxesAfter[0].centerY).toBeLessThan(boxesMid[0].centerY);
    expect(Math.abs(boxesAfter[1].centerY - line2FinalY)).toBeLessThan(0.01);
    const pairMidY = (boxesAfter[0].centerY + boxesAfter[1].centerY) / 2;
    expect(Math.abs(pairMidY - 540)).toBeLessThan(0.5);

    // 3b. Strictly monotonic curve: never overshoots upward or drops back down, and Line 2 never moves
    let prevY = 540;
    for (const dt of [0.05, 0.15, 0.3, 0.45, 0.6, 0.75, 0.85, 0.95]) {
      const sampleBoxes = [];
      renderMotionFrame(mockCtx, slide, triggerSec + dt, 1920, 1080, { hitBoxes: sampleBoxes });
      expect(sampleBoxes[0].centerY).toBeLessThanOrEqual(prevY + 0.001);
      expect(sampleBoxes[0].centerY).toBeGreaterThanOrEqual(boxesAfter[0].centerY - 0.001);
      expect(Math.abs(sampleBoxes[1].centerY - line2FinalY)).toBeLessThan(0.01);
      prevY = sampleBoxes[0].centerY;
    }

    // 4. Adjacent group join on 4-line slide: join 1+2 (pushJoinPrev on #2), keep #3 & #4 separate
    const fourSlide = generateSlideChoreography(
      { uuid: "push-4", groupName: "Chorus", text: "Baris satu\nBaris dua\nBaris tiga\nBaris empat" },
      "v2-cond-shadow-stagger",
      { phraseMode: "push-up", bpm: 80, seed: 11 }
    );
    fourSlide.idle = { type: "none", intensity: 0 };
    fourSlide.phrases[1].pushJoinPrev = true;
    fourSlide.phrases[1].pushUpAtSec = 1.5;
    fourSlide.phrases[2].pushUpAtSec = 3.0;

    const gBefore = [];
    const gMid = [];
    const gSettled = [];
    renderMotionFrame(mockCtx, fourSlide, 1.4, 1920, 1080, { hitBoxes: gBefore });
    renderMotionFrame(mockCtx, fourSlide, 1.85, 1920, 1080, { hitBoxes: gMid });
    renderMotionFrame(mockCtx, fourSlide, 4.1, 1920, 1080, { hitBoxes: gSettled });

    // Lines 1 & 2 maintain rigid constant spacing as they rise together on Baris 2's marker
    const spacingBefore = gBefore[1].centerY - gBefore[0].centerY;
    const spacingMid = gMid[1].centerY - gMid[0].centerY;
    expect(Math.abs(spacingMid - spacingBefore)).toBeLessThan(0.01);
    expect(gMid[0].centerY).toBeLessThan(gBefore[0].centerY);
    expect(gMid[1].centerY).toBeLessThan(gBefore[1].centerY);
    // Line 4 stays locked at its final Y throughout
    expect(Math.abs(gBefore[3].centerY - gSettled[3].centerY)).toBeLessThan(0.01);
    expect(Math.abs(gMid[3].centerY - gSettled[3].centerY)).toBeLessThan(0.01);
    // Final 4 lines sit symmetrically centered around 540
    expect(Math.abs((gSettled[0].centerY + gSettled[3].centerY) / 2 - 540)).toBeLessThan(0.5);

    // 5. Smoke render across packs in push-up mode
    for (const packId of ["worship-cinema-glow", "v2-cond-shadow-stagger", "v2-cel-twos-swoosh"]) {
      const s = generateSlideChoreography(
        { uuid: `push-${packId}`, groupName: "Chorus", text: "Baris satu\nBaris dua\nBaris tiga\nBaris empat" },
        packId,
        { phraseMode: "push-up", seed: 11 }
      );
      expect(() => renderMotionFrame(mockCtx, s, 0.5, 960, 540, { isPreview: true })).not.toThrow();
      expect(() => renderMotionFrame(mockCtx, s, 1.8, 960, 540, { isPreview: true })).not.toThrow();
    }
  });

  it("preserves phraseMode 'push-up', pushUpAtSec, and pushJoinPrev through normalizeSongProject persistence", () => {
    const normalized = normalizeSongProject({
      songId: "song-push-test",
      title: "Push Test",
      slides: [
        {
          slideId: "s1",
          text: "Satu\nDua",
          phraseMode: "push-up",
          phrases: [
            { id: "p1", text: "Satu", startTime: 0.1, duration: 1.2, pushUpAtSec: 1.0 },
            { id: "p2", text: "Dua", startTime: 1.5, duration: 1.2, pushJoinPrev: true }
          ]
        },
        { slideId: "s2", text: "Tiga\nEmpat", phraseMode: "sequential" },
        { slideId: "s3", text: "Lima\nEnam", phraseMode: "unknown-mode" }
      ]
    });
    expect(normalized.slides[0].phraseMode).toBe("push-up");
    expect(normalized.slides[0].phrases[0].pushUpAtSec).toBe(1.0);
    expect(normalized.slides[0].phrases[1].pushJoinPrev).toBe(true);
    expect(normalized.slides[1].phraseMode).toBe("sequential");
    expect(normalized.slides[2].phraseMode).toBe("build-up");
  });
});

describe("Motion Lyric Studio — Preserve Edits on Mode Switch & ProPresenter Refresh", () => {
  it("preserves Inspector overrides, Hero words, canvas offsets, timeline timing, push-up markers, and totalDurationSec when switching phraseMode", () => {
    const slide2 = generateSlideChoreography(
      { uuid: "", groupName: "Verse 1", text: "Baris satu mulia\nBaris dua kudus" },
      "worship-cinema-glow",
      { phraseMode: "build-up", bpm: 80, seed: 5 }
    );
    slide2.totalDurationSec = 7.5;
    slide2.phrases[0] = {
      ...slide2.phrases[0],
      startTime: 0.8,
      duration: 2.1,
      offsetX: 40,
      offsetY: -22,
      independent: true,
      styleOverride: {
        fontFamily: "Oswald",
        fontSize: 132,
        color: "#ffd166",
        entranceType: "pop-slam",
        easing: "elastic-overshoot",
        effects: { glowIntensity: 28, rgbSplit: 6 }
      },
      words: slide2.phrases[0].words.map((w, i) =>
        i === 2 ? { ...w, isHero: true, colorOverride: "#f43f5e", scaleOverride: 1.25 } : w
      )
    };
    slide2.phrases[1] = {
      ...slide2.phrases[1],
      startTime: 3.1,
      duration: 2.4,
      offsetX: -18,
      offsetY: 16
    };

    // build-up -> push-up -> sequential -> build-up (2-line slide: 100% lossless)
    const toPush = switchSlidePhraseMode(slide2, "push-up", 0);
    expect(toPush.selectedPhraseIdx).toBe(0);
    expect(toPush.slide.phraseMode).toBe("push-up");
    expect(toPush.slide.totalDurationSec).toBe(7.5);
    expect(toPush.slide.phrases[0].startTime).toBe(0.8);
    expect(toPush.slide.phrases[0].duration).toBe(2.1);
    expect(toPush.slide.phrases[0].offsetX).toBe(40);
    expect(toPush.slide.phrases[0].offsetY).toBe(-22);
    expect(toPush.slide.phrases[0].independent).toBe(true);
    expect(toPush.slide.phrases[0].styleOverride.fontFamily).toBe("Oswald");
    expect(toPush.slide.phrases[0].styleOverride.fontSize).toBe(132);
    expect(toPush.slide.phrases[0].styleOverride.effects.glowIntensity).toBe(28);
    expect(toPush.slide.phrases[0].words[2].isHero).toBe(true);
    expect(toPush.slide.phrases[0].words[2].colorOverride).toBe("#f43f5e");
    expect(toPush.slide.phrases[0].words[2].scaleOverride).toBe(1.25);
    expect(Number.isFinite(toPush.slide.phrases[0].pushUpAtSec)).toBe(true);
    expect(toPush.slide.phrases[1].pushJoinPrev).toBe(false);

    // Customize push-up marker & join, then round-trip push-up -> build-up -> push-up
    toPush.slide.phrases[0].pushUpAtSec = 2.45;
    toPush.slide.phrases[1].pushJoinPrev = true;
    const backBuild = switchSlidePhraseMode(toPush.slide, "build-up", 1);
    const backPush = switchSlidePhraseMode(backBuild.slide, "push-up", 1);
    expect(backPush.selectedPhraseIdx).toBe(1);
    expect(backPush.slide.phrases[0].pushUpAtSec).toBe(2.45);
    expect(backPush.slide.phrases[1].pushJoinPrev).toBe(true);

    // 4-line slide: build-up -> sequential -> build-up preserves line overrides, hero words, and timing
    const slide4 = generateSlideChoreography(
      { uuid: "", groupName: "Chorus", text: "Satu Yesus\nDua Tuhan\nTiga Raja\nEmpat Mulia" },
      "worship-cinema-glow",
      { phraseMode: "build-up", bpm: 80, seed: 9 }
    );
    slide4.totalDurationSec = 10.2;
    slide4.phrases[0] = {
      ...slide4.phrases[0],
      startTime: 0.6,
      duration: 1.8,
      offsetX: 25,
      independent: true,
      styleOverride: { color: "#38bdf8", fontSize: 110 },
      words: slide4.phrases[0].words.map((w, i) => (i === 1 ? { ...w, isHero: true } : w))
    };
    slide4.phrases[1] = { ...slide4.phrases[1], startTime: 2.2, duration: 2.0 };
    slide4.phrases[2] = { ...slide4.phrases[2], startTime: 4.5, duration: 2.1 };
    slide4.phrases[3] = { ...slide4.phrases[3], startTime: 6.8, duration: 2.2 };

    const seq = switchSlidePhraseMode(slide4, "sequential", 2);
    expect(seq.slide.phraseMode).toBe("sequential");
    expect(seq.slide.phrases).toHaveLength(2);
    expect(seq.selectedPhraseIdx).toBe(1);
    expect(seq.slide.totalDurationSec).toBe(10.2);
    expect(seq.slide.phrases[0].startTime).toBeCloseTo(0.6, 1);
    expect(seq.slide.phrases[0].duration).toBeGreaterThanOrEqual(3.2);
    expect(seq.slide.phrases[0].independent).toBe(true);
    expect(seq.slide.phrases[0].styleOverride.color).toBe("#38bdf8");
    expect(seq.slide.phrases[0].offsetX).toBe(25);
    expect(seq.slide.phrases[0].words.some((w) => w.text === "Yesus" && w.isHero)).toBe(true);

    const rebuiltBuild = switchSlidePhraseMode(seq.slide, "build-up", 1);
    expect(rebuiltBuild.slide.phraseMode).toBe("build-up");
    expect(rebuiltBuild.slide.phrases).toHaveLength(4);
    expect(rebuiltBuild.selectedPhraseIdx).toBe(2);
    expect(rebuiltBuild.slide.totalDurationSec).toBe(10.2);
    expect(rebuiltBuild.slide.phrases[0].independent).toBe(true);
    expect(rebuiltBuild.slide.phrases[0].styleOverride.color).toBe("#38bdf8");
    expect(rebuiltBuild.slide.phrases[0].words.some((w) => w.text === "Yesus" && w.isHero)).toBe(true);
    expect(rebuiltBuild.slide.phrases[2].startTime).toBeCloseTo(4.5, 1);
  });

  it("preserves timeline timing, Hero words, and push-up markers when ProPresenter text changes on refresh", () => {
    const baseSlides = generateSongChoreography(
      [{ uuid: "", groupName: "Verse 1", text: "Gita sorga bergema\nLahir Raja muliya" }],
      "worship-cinema-glow",
      { phraseMode: "push-up", bpm: 78 }
    );
    baseSlides[0].totalDurationSec = 8.4;
    baseSlides[0].phrases[0] = {
      ...baseSlides[0].phrases[0],
      startTime: 0.75,
      duration: 2.35,
      pushUpAtSec: 2.65,
      offsetX: 12,
      independent: true,
      styleOverride: { color: "#ffd166" },
      words: baseSlides[0].phrases[0].words.map((w, i) =>
        i === 0 ? { ...w, isHero: true, colorOverride: "#38bdf8" } : w
      )
    };
    baseSlides[0].phrases[1] = {
      ...baseSlides[0].phrases[1],
      startTime: 3.1,
      duration: 2.8,
      pushJoinPrev: true,
      words: baseSlides[0].phrases[1].words.map((w, i) =>
        i === 2 ? { ...w, isHero: true, startTime: 4.9, duration: 0.9 } : w
      )
    };

    const existingSong = {
      songId: "gita",
      title: "Gita Surga Bergema",
      stylePackId: "worship-cinema-glow",
      bpm: 78,
      slides: baseSlides
    };

    const res = syncSlidesFromProPresenter(existingSong, [
      { uuid: "", groupName: "Verse 1", text: "Gita sorga bergema\nLahir Raja mulia" }
    ]);

    expect(res.updatedCount).toBe(1);
    const updated = res.slides[0];
    expect(updated.totalDurationSec).toBe(8.4);
    expect(updated.phrases[0].startTime).toBe(0.75);
    expect(updated.phrases[0].duration).toBe(2.35);
    expect(updated.phrases[0].pushUpAtSec).toBe(2.65);
    expect(updated.phrases[0].offsetX).toBe(12);
    expect(updated.phrases[0].independent).toBe(true);
    expect(updated.phrases[0].styleOverride.color).toBe("#ffd166");
    expect(updated.phrases[0].words[0].isHero).toBe(true);
    expect(updated.phrases[0].words[0].colorOverride).toBe("#38bdf8");
    expect(updated.phrases[1].startTime).toBe(3.1);
    expect(updated.phrases[1].duration).toBe(2.8);
    expect(updated.phrases[1].pushJoinPrev).toBe(true);
    expect(updated.phrases[1].words[2].isHero).toBe(true);
    expect(updated.phrases[1].words[2].startTime).toBe(4.9);
  });

  it("keeps edits attached to Slide 1 when it shifts to Slide 2 on refresh with empty ProPresenter UUIDs", () => {
    // Real ProPresenter /v1/presentation/active returns NO slide UUIDs!
    const baseSlides = generateSongChoreography(
      [
        { uuid: "", groupName: "Verse 1", text: "Gita sorga bergema\nLahir Raja mulia" },
        { uuid: "", groupName: "Verse 1", text: "Damai dan sejahtera\nturun dalam dunia" }
      ],
      "worship-cinema-glow",
      { bpm: 80 }
    );
    baseSlides[0].layoutMode = "stacked-poster";
    baseSlides[0].typography = { ...baseSlides[0].typography, fontFamily: "Oswald", fontSize: 140, color: "#ffd166" };
    baseSlides[0].totalDurationSec = 6.8;
    baseSlides[0].audioStartSec = 14.2;
    baseSlides[0].phrases[0] = {
      ...baseSlides[0].phrases[0],
      startTime: 0.9,
      duration: 2.4,
      offsetY: -30,
      independent: true,
      styleOverride: { color: "#f43f5e" }
    };
    baseSlides[0].renderState = {
      status: "rendered",
      webmPath: "slide1.webm",
      movPath: "",
      renderedSpecHash: "hash1"
    };

    const existingSong = {
      songId: "gita-no-uuid",
      title: "Gita Surga Bergema",
      stylePackId: "worship-cinema-glow",
      bpm: 80,
      slides: baseSlides
    };

    // New Intro slide inserted at top -> edited old Slide 1 shifts to Slide 2 (index 1)
    const incoming = [
      { uuid: "", groupName: "Intro", text: "Selamat Hari Natal\nHaleluya" },
      { uuid: "", groupName: "Verse 1", text: "Gita sorga bergema\nLahir Raja mulia" },
      { uuid: "", groupName: "Verse 1", text: "Damai dan sejahtera\nturun dalam dunia" }
    ];

    const res = syncSlidesFromProPresenter(existingSong, incoming);
    expect(res.addedCount).toBe(1);
    expect(res.unchangedCount).toBe(2);
    expect(res.updatedCount).toBe(0);
    expect(res.matchedPrevIndices).toEqual([-1, 0, 1]);

    // Slide 1 (new Intro) must NOT steal old Slide 1's edits
    expect(res.slides[0].text).toBe("Selamat Hari Natal\nHaleluya");
    expect(res.slides[0].layoutMode).not.toBe("stacked-poster");
    expect(res.slides[0].typography.fontSize).not.toBe(140);
    expect(res.slides[0].renderState.status).toBe("draft");

    // Slide 2 (old Slide 1 shifted) keeps ALL edits & rendered cache intact
    expect(res.slides[1].text).toBe("Gita sorga bergema\nLahir Raja mulia");
    expect(res.slides[1].layoutMode).toBe("stacked-poster");
    expect(res.slides[1].typography.fontFamily).toBe("Oswald");
    expect(res.slides[1].typography.fontSize).toBe(140);
    expect(res.slides[1].typography.color).toBe("#ffd166");
    expect(res.slides[1].totalDurationSec).toBe(6.8);
    expect(res.slides[1].audioStartSec).toBe(14.2);
    expect(res.slides[1].phrases[0].startTime).toBe(0.9);
    expect(res.slides[1].phrases[0].duration).toBe(2.4);
    expect(res.slides[1].phrases[0].offsetY).toBe(-30);
    expect(res.slides[1].phrases[0].independent).toBe(true);
    expect(res.slides[1].phrases[0].styleOverride.color).toBe("#f43f5e");
    expect(res.slides[1].renderState.status).toBe("rendered");
    expect(res.slides[1].renderState.webmPath).toBe("slide1.webm");

    // Every slideId must remain unique so live .webm cleanup never deletes shifted slides
    const slideIds = res.slides.map((s) => s.slideId);
    expect(new Set(slideIds).size).toBe(slideIds.length);
  });

  it("matches duplicate refrain slides in order, typo-edited shifted slides, and deleted top slides without UUIDs", () => {
    // 1. Shifted by 2 slides with duplicate Verse 1 refrain (like real Gita Surga Bergema)
    const dupBase = generateSongChoreography(
      [
        { uuid: "", groupName: "Verse 1", text: "Gita sorga bergema\nLahir Raja mulia" },
        { uuid: "", groupName: "Verse 1", text: "Damai dan sejahtera\nturun dalam dunia" },
        { uuid: "", groupName: "Verse 1", text: "Gita sorga bergema\nLahir Raja mulia" }
      ],
      "worship-cinema-glow"
    );
    dupBase[0].typography = { ...dupBase[0].typography, color: "#ffd166" };
    dupBase[2].typography = { ...dupBase[2].typography, color: "#38bdf8" };
    const dupRes = syncSlidesFromProPresenter(
      { songId: "dup", stylePackId: "worship-cinema-glow", bpm: 80, slides: dupBase },
      [
        { uuid: "", groupName: "Intro", text: "Intro satu" },
        { uuid: "", groupName: "Intro", text: "Intro dua" },
        { uuid: "", groupName: "Verse 1", text: "Gita sorga bergema\nLahir Raja mulia" },
        { uuid: "", groupName: "Verse 1", text: "Damai dan sejahtera\nturun dalam dunia" },
        { uuid: "", groupName: "Verse 1", text: "Gita sorga bergema\nLahir Raja mulia" }
      ]
    );
    expect(dupRes.addedCount).toBe(2);
    expect(dupRes.unchangedCount).toBe(3);
    expect(dupRes.slides[2].typography.color).toBe("#ffd166");
    expect(dupRes.slides[4].typography.color).toBe("#38bdf8");

    // 2. Slide 1 has typo fix AND shifts to Slide 2 when new Intro is inserted above
    const typoBase = generateSongChoreography(
      [{ uuid: "", groupName: "Verse 1", text: "Gita sorga bergema\nLahir Raja muliya" }],
      "worship-cinema-glow"
    );
    typoBase[0].layoutMode = "editorial-left";
    typoBase[0].typography = { ...typoBase[0].typography, fontSize: 128 };
    const typoRes = syncSlidesFromProPresenter(
      { songId: "typo", stylePackId: "worship-cinema-glow", bpm: 80, slides: typoBase },
      [
        { uuid: "", groupName: "Intro", text: "Pembukaan ibadah minggu" },
        { uuid: "", groupName: "Verse 1", text: "Gita sorga bergema\nLahir Raja mulia" }
      ]
    );
    expect(typoRes.addedCount).toBe(1);
    expect(typoRes.updatedCount).toBe(1);
    expect(typoRes.slides[0].layoutMode).not.toBe("editorial-left");
    expect(typoRes.slides[1].layoutMode).toBe("editorial-left");
    expect(typoRes.slides[1].typography.fontSize).toBe(128);

    // 3. Deleting Slide 1 keeps Slide 2's edits on Slide 2 (now index 0)
    const delBase = generateSongChoreography(
      [
        { uuid: "", groupName: "Verse 1", text: "Slide pertama dihapus" },
        { uuid: "", groupName: "Verse 1", text: "Slide kedua tetap utuh" }
      ],
      "worship-cinema-glow"
    );
    delBase[0].typography = { ...delBase[0].typography, color: "#f43f5e" };
    delBase[1].typography = { ...delBase[1].typography, color: "#34d399" };
    const delRes = syncSlidesFromProPresenter(
      { songId: "del", stylePackId: "worship-cinema-glow", bpm: 80, slides: delBase },
      [{ uuid: "", groupName: "Verse 1", text: "Slide kedua tetap utuh" }]
    );
    expect(delRes.removedCount).toBe(1);
    expect(delRes.unchangedCount).toBe(1);
    expect(delRes.slides[0].typography.color).toBe("#34d399");
  });

  it("preserves phraseMode, timeline bars, word timings, push-up markers, totalDurationSec, and whisperMatched when switching Style Pack", () => {
    const base = generateSlideChoreography(
      { uuid: "", groupName: "Verse 1", text: "Baris satu mulia\nBaris dua kudus\nBaris tiga agung\nBaris empat kekal" },
      "worship-cinema-glow",
      { phraseMode: "push-up", bpm: 92, seed: 3 }
    );
    base.totalDurationSec = 11.4;
    base.holdDurationSec = 2.5;
    base.audioStartSec = 18.7;
    base.whisperMatched = true;
    base.phrases[0] = {
      ...base.phrases[0],
      startTime: 1.15,
      duration: 2.2,
      pushUpAtSec: 2.95,
      offsetX: 32,
      offsetY: -18,
      independent: true,
      styleOverride: { color: "#f43f5e", fontFamily: "Oswald" },
      words: base.phrases[0].words.map((w, i) =>
        i === 1 ? { ...w, isHero: true, startTime: 1.65, duration: 0.55 } : w
      )
    };
    base.phrases[1] = {
      ...base.phrases[1],
      startTime: 3.4,
      duration: 2.5,
      pushJoinPrev: true
    };
    base.phrases[2] = {
      ...base.phrases[2],
      startTime: 6.1,
      duration: 2.3,
      pushUpAtSec: 7.9
    };
    base.phrases[3] = {
      ...base.phrases[3],
      startTime: 8.5,
      duration: 2.4
    };

    const nextPack = MOTION_STYLE_PACKS[1];
    const switched = applyStylePackToSlide(base, nextPack.id, { bpm: 80 });
    expect(switched.stylePackId).toBe(nextPack.id);
    expect(switched.typography.fontFamily).toBe(nextPack.typography.fontFamily);
    expect(switched.phraseMode).toBe("push-up");
    expect(switched.bpm).toBe(92);
    expect(switched.totalDurationSec).toBe(11.4);
    expect(switched.holdDurationSec).toBe(2.5);
    expect(switched.audioStartSec).toBe(18.7);
    expect(switched.whisperMatched).toBe(true);
    expect(switched.phrases).toHaveLength(4);
    expect(switched.phrases[0].startTime).toBe(1.15);
    expect(switched.phrases[0].duration).toBe(2.2);
    expect(switched.phrases[0].pushUpAtSec).toBe(2.95);
    expect(switched.phrases[0].offsetX).toBe(32);
    expect(switched.phrases[0].offsetY).toBe(-18);
    expect(switched.phrases[0].independent).toBe(false);
    expect(switched.phrases[0].styleOverride).toEqual({});
    expect(switched.phrases[0].words[1].isHero).toBe(true);
    expect(switched.phrases[0].words[1].startTime).toBe(1.65);
    expect(switched.phrases[1].startTime).toBe(3.4);
    expect(switched.phrases[1].pushJoinPrev).toBe(true);
    expect(switched.phrases[2].pushUpAtSec).toBe(7.9);
    expect(switched.phrases[3].startTime).toBe(8.5);
  });

  it("remaps word durations and legacy offsets in applySlideSettingsToTarget and remaps pushUpAtSec in Whisper alignment", () => {
    const src = {
      slideId: "s1",
      groupName: "Verse 1",
      text: "Satu dua\nTiga empat",
      phraseMode: "push-up",
      totalDurationSec: 6.0,
      phrases: [
        {
          id: "p1",
          text: "Satu dua",
          startTime: 0.5,
          duration: 2.0,
          pushUpAtSec: 2.0,
          independent: true,
          styleOverride: { offsetX: 44, offsetY: -16 },
          words: [
            { text: "Satu", startTime: 0.5, duration: 0.5 },
            { text: "dua", startTime: 1.0, duration: 0.5 }
          ]
        },
        {
          id: "p2",
          text: "Tiga empat",
          startTime: 2.8,
          duration: 2.2,
          words: [
            { text: "Tiga", startTime: 2.8, duration: 0.5 },
            { text: "empat", startTime: 3.3, duration: 0.5 }
          ]
        }
      ]
    };
    const tgt = {
      slideId: "s2",
      groupName: "Verse 2",
      text: "Lima enam\nTujuh delapan",
      phraseMode: "push-up",
      totalDurationSec: 4.0,
      phrases: [
        {
          id: "t1",
          text: "Lima enam",
          startTime: 0.1,
          duration: 1.2,
          words: [
            { text: "Lima", startTime: 0.1, duration: 9.9 },
            { text: "enam", startTime: 0.4, duration: 9.9 }
          ]
        },
        {
          id: "t2",
          text: "Tujuh delapan",
          startTime: 1.5,
          duration: 1.2,
          words: [
            { text: "Tujuh", startTime: 1.5, duration: 9.9 },
            { text: "delapan", startTime: 1.8, duration: 9.9 }
          ]
        }
      ]
    };
    const applied = applySlideSettingsToTarget(src, tgt, { includeTimeline: true });
    expect(applied.phrases[0].offsetX).toBe(44);
    expect(applied.phrases[0].offsetY).toBe(-16);
    expect(applied.phrases[0].words[0].duration).toBeGreaterThan(0);
    expect(applied.phrases[0].words[0].duration).toBeLessThanOrEqual(2.0);

    // Whisper alignment remaps pushUpAtSec proportionally inside new phrase timing
    const aligned = alignWhisperToSlides(
      [src],
      [
        { word: "satu", start: 10.0, end: 10.6 },
        { word: "dua", start: 10.6, end: 11.2 },
        { word: "tiga", start: 12.0, end: 12.6 },
        { word: "empat", start: 12.6, end: 13.4 }
      ],
      80
    )[0];
    const p0Start = aligned.phrases[0].startTime;
    const p0Dur = aligned.phrases[0].duration;
    // src p0 had relative push ratio (2.0 - 0.5) / 2.0 = 0.75
    expect(aligned.phrases[0].pushUpAtSec).toBeCloseTo(p0Start + p0Dur * 0.75, 1);
  });

  it("never auto-realigns slides marked audioStartManual, preserves the flag in normalizeSongProject, and clears it on explicit Whisper align", () => {
    const manualSlide = {
      slideId: "s-manual",
      groupName: "Verse 1",
      text: "Satu dua\nTiga empat",
      audioStartSec: 5.0,
      audioStartManual: true,
      totalDurationSec: 7.2,
      phrases: [
        {
          id: "p1",
          text: "Satu dua",
          startTime: 0.9,
          duration: 2.1,
          words: [
            { text: "Satu", startTime: 0.9, duration: 0.5 },
            { text: "dua", startTime: 1.5, duration: 0.5 }
          ]
        },
        {
          id: "p2",
          text: "Tiga empat",
          startTime: 3.4,
          duration: 2.3,
          words: [
            { text: "Tiga", startTime: 3.4, duration: 0.5 },
            { text: "empat", startTime: 4.0, duration: 0.5 }
          ]
        }
      ]
    };

    const whisperWords = [
      { word: "satu", start: 12.0, end: 12.5 },
      { word: "dua", start: 12.5, end: 13.0 },
      { word: "tiga", start: 13.4, end: 13.9 },
      { word: "empat", start: 13.9, end: 14.5 }
    ];

    // 1. Auto-realign refuses to touch a manually calibrated slide
    const skipped = realignSingleSlideAfterTime(manualSlide, whisperWords, 10.0, 80, null, 10.0);
    expect(skipped).toBe(manualSlide);
    expect(skipped.audioStartSec).toBe(5.0);
    expect(skipped.totalDurationSec).toBe(7.2);
    expect(skipped.phrases[0].startTime).toBe(0.9);

    // 2. normalizeSongProject persists audioStartManual
    const norm = normalizeSongProject({
      songId: "manual-flag-test",
      title: "Manual Test",
      slides: [manualSlide]
    });
    expect(norm.slides[0].audioStartManual).toBe(true);

    // 3. Explicit alignWhisperToSlides clears audioStartManual so future non-manual rules apply again
    const reanalyzed = alignWhisperToSlides([manualSlide], whisperWords, 80)[0];
    expect(reanalyzed.audioStartManual).toBe(false);
    expect(reanalyzed.whisperMatched).toBe(true);
  });

  it("isSlidePendingWebmSave identifies only slides needing live .webm render while keeping legacy empty hashes safe", () => {
    const base = generateSongChoreography(
      [
        { uuid: "u1", groupName: "Verse 1", text: "Satu dua" },
        { uuid: "u2", groupName: "Verse 1", text: "Tiga empat" }
      ],
      "worship-cinema-glow"
    )[0];
    const hash = computeSlideSpecHash(base);

    // Up-to-date rendered slide -> skip
    expect(
      isSlidePendingWebmSave({
        ...base,
        renderState: { status: "rendered", webmPath: "u1.webm", renderedSpecHash: hash }
      })
    ).toBe(false);

    // Legacy rendered slide with empty renderedSpecHash -> keep safe (do not false-positive)
    expect(
      isSlidePendingWebmSave({
        ...base,
        renderState: { status: "rendered", webmPath: "u1.webm", renderedSpecHash: "" }
      })
    ).toBe(false);

    // Stale, draft, error, missing webmPath, or hash mismatch -> needs render
    expect(
      isSlidePendingWebmSave({
        ...base,
        renderState: { status: "stale", webmPath: "u1.webm", renderedSpecHash: hash }
      })
    ).toBe(true);
    expect(
      isSlidePendingWebmSave({
        ...base,
        renderState: { status: "draft", webmPath: "", renderedSpecHash: "" }
      })
    ).toBe(true);
    expect(
      isSlidePendingWebmSave({
        ...base,
        renderState: { status: "error", webmPath: "u1.webm", renderedSpecHash: hash }
      })
    ).toBe(true);
    expect(
      isSlidePendingWebmSave({
        ...base,
        renderState: { status: "rendered", webmPath: "", renderedSpecHash: hash }
      })
    ).toBe(true);
    expect(
      isSlidePendingWebmSave({
        ...base,
        renderState: { status: "rendered", webmPath: "u1.webm", renderedSpecHash: "deadbeef" }
      })
    ).toBe(true);
    expect(isSlidePendingWebmSave(null)).toBe(false);
  });

  it("matches computeSlideSpecHash between ESM schema and CJS project store and handles background queue safely", () => {
    const req = createRequire(import.meta.url);
    const { computeSlideSpecHash: cjsHash } = req("../../../electron/motion/motionProjectStore.cjs");
    const {
      createRenderQueueState,
      enqueueRenderJobs,
      takeNextRenderJob,
      completeActiveRenderJob,
      cancelRenderJobs,
      getQueueSnapshot,
      applyRenderResultToSong
    } = req("../../../electron/motion/motionRenderQueue.cjs");

    const slides = generateSongChoreography(
      [
        { uuid: "u1", groupName: "Verse 1", text: "Tuhan baik, kasih-Nya kekal selamanya!" },
        { uuid: "u2", groupName: "Chorus", text: "Haleluya\nPuji Dia selamanya" }
      ],
      "worship-cinema-glow"
    );
    expect(cjsHash(null)).toBe(computeSlideSpecHash(null));
    expect(cjsHash(slides[0])).toBe(computeSlideSpecHash(slides[0]));
    expect(cjsHash(slides[1])).toBe(computeSlideSpecHash(slides[1]));

    const q = createRenderQueueState();
    const h0 = computeSlideSpecHash(slides[0]);
    const h1 = computeSlideSpecHash(slides[1]);

    // Enqueue 2 slides for song-a + 1 for song-b
    enqueueRenderJobs(q, [
      { songId: "song-a", slideId: slides[0].slideId, slideSpec: slides[0], specHash: h0 },
      { songId: "song-a", slideId: slides[1].slideId, slideSpec: slides[1], specHash: h1 },
      { songId: "song-b", slideId: "b-1", slideSpec: slides[0], specHash: h0 }
    ]);
    expect(getQueueSnapshot(q).queuedCount).toBe(3);

    // Duplicate waiting job replaces snapshot in-place (count stays 3)
    const dupRes = enqueueRenderJobs(q, [
      { songId: "song-a", slideId: slides[1].slideId, slideSpec: slides[1], specHash: "new-hash" }
    ]);
    expect(dupRes.replaced).toBe(1);
    expect(dupRes.added).toBe(0);
    expect(getQueueSnapshot(q).queuedCount).toBe(3);

    // Start first job, then re-enqueue same slideId while active -> MUST NOT be dropped
    const active = takeNextRenderJob(q);
    expect(active.songId).toBe("song-a");
    const reEnqueueActive = enqueueRenderJobs(q, [
      { songId: "song-a", slideId: slides[0].slideId, slideSpec: slides[0], specHash: "newer-hash" }
    ]);
    expect(reEnqueueActive.added).toBe(1);

    // Cancel song-a -> leaves song-b queued and reports active song-a job to cancel
    const cancelA = cancelRenderJobs(q, "song-a");
    expect(cancelA.cancelActiveJobId).toBe(active.jobId);
    expect(cancelA.removedCount).toBe(2);
    expect(getQueueSnapshot(q).queuedCount).toBe(1);
    expect(takeNextRenderJob(q).songId).toBe("song-b");

    // Completing wrong/canceled jobId is ignored safely
    expect(completeActiveRenderJob(q, "wrong-id")).toBeNull();

    // applyRenderResultToSong: deleted song -> no-op
    expect(applyRenderResultToSong(null, active, { ok: true, webmPath: "x.webm", specHash: h0 }).updated).toBe(false);

    // applyRenderResultToSong: matching hash -> "rendered"
    const song = { songId: "song-a", slides: [slides[0], slides[1]] };
    const matched = applyRenderResultToSong(song, active, { ok: true, webmPath: "s0.webm", specHash: h0 });
    expect(matched.updated).toBe(true);
    expect(matched.renderState.status).toBe("rendered");

    // applyRenderResultToSong: slide edited mid-render -> stays "stale"
    const editedSong = {
      ...song,
      slides: [{ ...slides[0], text: "Teks sudah diubah saat render" }, slides[1]]
    };
    const mismatched = applyRenderResultToSong(editedSong, active, { ok: true, webmPath: "s0.webm", specHash: h0 });
    expect(mismatched.updated).toBe(true);
    expect(mismatched.renderState.status).toBe("stale");
  });
});
