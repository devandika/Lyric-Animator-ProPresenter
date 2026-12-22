const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");

const MOTION_SCHEMA_VERSION = 1;

function normalizeLyricText(text) {
  return String(text || "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .trim();
}

function computeTextHash(text) {
  const input = normalizeLyricText(text);
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

/**
 * Exact CJS parity with src/lib/motion/motionSchema.js computeSlideSpecHash
 * (verified by unit test in motionStudio.test.js).
 */
function computeSlideSpecHash(slideSpec) {
  if (!slideSpec) return "00000000";
  const clone = {
    text: slideSpec.text,
    stylePackId: slideSpec.stylePackId,
    layoutMode: slideSpec.layoutMode,
    phraseMode: slideSpec.phraseMode,
    bpm: slideSpec.bpm,
    seed: slideSpec.seed,
    totalDurationSec: slideSpec.totalDurationSec,
    holdDurationSec: slideSpec.holdDurationSec,
    fps: slideSpec.fps,
    typography: slideSpec.typography,
    transform: slideSpec.transform,
    animation: slideSpec.animation,
    effects: slideSpec.effects,
    idle: slideSpec.idle,
    phrases: slideSpec.phrases
  };
  return computeTextHash(JSON.stringify(clone));
}

function normalizeSlideSpec(slide, idx = 0) {
  const s = slide && typeof slide === "object" ? slide : {};
  return {
    ...s,
    slideId: String(s.slideId || s.slideUuid || `slide-${idx + 1}`),
    slideUuid: String(s.slideUuid || "").toLowerCase(),
    index: Number.isFinite(Number(s.index)) ? Number(s.index) : idx,
    groupName: String(s.groupName || "Verse").trim() || "Verse",
    label: String(s.label || "").trim(),
    text: String(s.text || ""),
    stylePackId: String(s.stylePackId || "worship-cinema-glow"),
    layoutMode: String(s.layoutMode || "centered-hero"),
    phraseMode:
      s.phraseMode === "sequential" || s.phraseMode === "push-up"
        ? s.phraseMode
        : "build-up",
    bpm: Number(s.bpm) || 80,
    totalDurationSec: Number(s.totalDurationSec) || 4.5,
    holdDurationSec: Number(s.holdDurationSec) || 1.6,
    fps: Number(s.fps) || 30,
    ...(Number.isFinite(Number(s.audioStartSec))
      ? { audioStartSec: Math.max(0, Number(s.audioStartSec)) }
      : {}),
    ...(typeof s.audioStartManual === "boolean" ? { audioStartManual: s.audioStartManual } : {}),
    ...(typeof s.whisperMatched === "boolean" ? { whisperMatched: s.whisperMatched } : {}),
    typography: {
      fontFamily: "Montserrat",
      secondaryFontFamily: "Oswald",
      fontWeight: 600,
      heroFontWeight: 900,
      fontSize: 96,
      heroScale: 1.48,
      scaleX: 1,
      scaleY: 1,
      letterSpacing: 4,
      lineHeight: 1.12,
      uppercase: true,
      italicHero: false,
      color: "#ffffff",
      accentColor: "#ffd166",
      secondaryColor: "#e2e8f0",
      strokeWidth: 0,
      strokeColor: "#6d28d9",
      ...(s.typography && typeof s.typography === "object" ? s.typography : {})
    },
    transform: {
      offsetX: 0,
      offsetY: 0,
      rotation: 0,
      ...(s.transform && typeof s.transform === "object" ? s.transform : {})
    },
    animation: {
      entranceType: "blur-rise",
      unit: "word",
      easing: "snappy-pop",
      staggerSec: 0.12,
      animDurationSec: 0.65,
      ...(s.animation && typeof s.animation === "object" ? s.animation : {})
    },
    effects: {
      glowIntensity: 10,
      glowColor: "#ffffff",
      rgbSplit: 2.5,
      turbulenceAmount: 0,
      motionBlur: 0.25,
      sheenIntensity: 0,
      echoCount: 0,
      lightRays: 0,
      accentSparks: 0,
      gradientSweep: 0,
      repeatWallColor: "#ec4899",
      shadowBlur: 18,
      shadowOpacity: 0.55,
      ...(s.effects && typeof s.effects === "object" ? s.effects : {})
    },
    idle: {
      type: "slow-push",
      intensity: 0.35,
      ...(s.idle && typeof s.idle === "object" ? s.idle : {})
    },
    phrases: Array.isArray(s.phrases) ? s.phrases : [],
    renderState: {
      status: "draft",
      webmPath: "",
      movPath: "",
      renderedSpecHash: "",
      renderedAt: null,
      error: "",
      ...(s.renderState && typeof s.renderState === "object" ? s.renderState : {})
    }
  };
}

function normalizeSongProject(raw) {
  if (!raw || typeof raw !== "object") return null;
  const songId = sanitizeId(raw.songId || raw.presentationUuid || raw.title);
  const slides = Array.isArray(raw.slides)
    ? raw.slides.map((s, idx) => normalizeSlideSpec(s, idx))
    : [];
  const audioPath = typeof raw.audioPath === "string" ? raw.audioPath : "";
  const audioUrl =
    audioPath && fs.existsSync(audioPath)
      ? pathToFileURL(audioPath).href
      : typeof raw.audioUrl === "string"
      ? raw.audioUrl
      : "";
  const audioFileName =
    typeof raw.audioFileName === "string" && raw.audioFileName.trim()
      ? raw.audioFileName.trim()
      : audioPath
      ? path.basename(audioPath)
      : "";
  const audioDurationSec = Number.isFinite(Number(raw.audioDurationSec))
    ? Math.max(0, Number(raw.audioDurationSec))
    : 0;
  const audioAnalysisMode = typeof raw.audioAnalysisMode === "string" ? raw.audioAnalysisMode : "";
  const whisperWords = Array.isArray(raw.whisperWords) ? raw.whisperWords : [];
  return {
    ...raw,
    schemaVersion: MOTION_SCHEMA_VERSION,
    songId,
    presentationUuid: String(raw.presentationUuid || "").toLowerCase(),
    title: String(raw.title || "Untitled").trim() || "Untitled",
    stylePackId: String(raw.stylePackId || "worship-cinema-glow"),
    bpm: Number(raw.bpm) || 80,
    audioPath,
    audioUrl,
    audioFileName,
    audioDurationSec,
    audioAnalysisMode,
    whisperWords,
    slides
  };
}

function writeJsonAtomic(filePath, data) {
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), "utf8");
  fs.renameSync(tmpPath, filePath);
}

function sanitizeId(raw) {
  return String(raw || "")
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64) || `song-${Date.now()}`;
}

function sanitizeWindowsName(raw, fallback = "Untitled") {
  const cleaned = String(raw || "")
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\.+$/g, "");
  return (cleaned || fallback).slice(0, 80).trim();
}

function normalizeMatchKey(text) {
  return String(text || "")
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

function createMotionProjectStore(baseRootDir, laguRootDir = null) {
  const rootDir = baseRootDir;
  const projectsDir = path.join(rootDir, "projects");
  const liveCacheDir = path.join(rootDir, ".live-cache");
  const songsOutputRoot = laguRootDir || path.join(rootDir, "Lagu");

  function ensureDirs() {
    fs.mkdirSync(projectsDir, { recursive: true });
    fs.mkdirSync(liveCacheDir, { recursive: true });
    fs.mkdirSync(songsOutputRoot, { recursive: true });
  }

  function getSongDir(songId) {
    return path.join(projectsDir, sanitizeId(songId));
  }

  function getSongLiveCacheDir(songId) {
    const dir = path.join(liveCacheDir, sanitizeId(songId));
    fs.mkdirSync(dir, { recursive: true });
    return dir;
  }

  function getSongMovOutputDir(songTitleOrId) {
    const folderName = sanitizeWindowsName(songTitleOrId, "Lagu");
    const dir = path.join(songsOutputRoot, folderName);
    fs.mkdirSync(dir, { recursive: true });
    return dir;
  }

  // Alias kept for compatibility with existing callers/tests
  function getSongRendersDir(songId) {
    return getSongLiveCacheDir(songId);
  }

  function getSongJsonPath(songId) {
    return path.join(getSongDir(songId), "song.json");
  }

  function listSongs() {
    ensureDirs();
    const entries = fs.readdirSync(projectsDir, { withFileTypes: true });
    const songs = [];
    for (const ent of entries) {
      if (!ent.isDirectory()) continue;
      const jsonPath = path.join(projectsDir, ent.name, "song.json");
      if (!fs.existsSync(jsonPath)) continue;
      try {
        const data = normalizeSongProject(JSON.parse(fs.readFileSync(jsonPath, "utf8")));
        if (data) songs.push(data);
      } catch (_) {}
    }
    songs.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    return songs;
  }

  function getSong(songId) {
    const jsonPath = getSongJsonPath(songId);
    if (!fs.existsSync(jsonPath)) return null;
    try {
      return normalizeSongProject(JSON.parse(fs.readFileSync(jsonPath, "utf8")));
    } catch (_) {
      return null;
    }
  }

  /**
   * Auto-cleanup: removes older live cache (.webm) files for `slideId`
   * AND deletes `previousMovPath` if its filename changed.
   */
  function cleanupOldSlideRenders(songId, slideId, keepFiles = [], previousMovPath = "") {
    const cacheDir = path.join(liveCacheDir, sanitizeId(songId));
    const keepSet = new Set(
      (keepFiles || []).filter(Boolean).map((p) => path.basename(p).toLowerCase())
    );
    const keepFullSet = new Set(
      (keepFiles || []).filter(Boolean).map((p) => path.resolve(p).toLowerCase())
    );
    const prefix = `${sanitizeId(slideId)}_`.toLowerCase();
    let deleted = 0;

    if (fs.existsSync(cacheDir)) {
      for (const file of fs.readdirSync(cacheDir)) {
        const lower = file.toLowerCase();
        if (lower.startsWith(prefix) && !keepSet.has(lower)) {
          try {
            fs.unlinkSync(path.join(cacheDir, file));
            deleted++;
          } catch (_) {}
        }
      }
    }

    if (previousMovPath && fs.existsSync(previousMovPath)) {
      const resolvedPrev = path.resolve(previousMovPath).toLowerCase();
      if (!keepFullSet.has(resolvedPrev)) {
        try {
          fs.unlinkSync(previousMovPath);
          deleted++;
        } catch (_) {}
      }
    }

    return { deleted };
  }

  function cleanupOrphanRendersForSong(song) {
    if (!song || !song.songId) return { deleted: 0 };
    const cacheDir = path.join(liveCacheDir, sanitizeId(song.songId));
    if (!fs.existsSync(cacheDir)) return { deleted: 0 };

    const referenced = new Set();
    for (const s of song.slides || []) {
      if (s?.renderState?.webmPath) {
        referenced.add(path.basename(s.renderState.webmPath).toLowerCase());
      }
    }

    let deleted = 0;
    for (const file of fs.readdirSync(cacheDir)) {
      if (!referenced.has(file.toLowerCase())) {
        try {
          fs.unlinkSync(path.join(cacheDir, file));
          deleted++;
        } catch (_) {}
      }
    }
    return { deleted };
  }

  /**
   * Purges all legacy renders from old projects/<songId>/renders/ folders
   * and clears stale render references so old files are completely removed.
   */
  function purgeLegacyProjectRenders() {
    ensureDirs();
    let deletedFiles = 0;
    for (const ent of fs.readdirSync(projectsDir, { withFileTypes: true })) {
      if (!ent.isDirectory()) continue;
      const legacyDir = path.join(projectsDir, ent.name, "renders");
      if (fs.existsSync(legacyDir)) {
        try {
          const items = fs.readdirSync(legacyDir);
          deletedFiles += items.length;
          fs.rmSync(legacyDir, { recursive: true, force: true });
        } catch (_) {}
      }
      // Clear any stale references pointing into the removed legacy renders folder
      const jsonPath = path.join(projectsDir, ent.name, "song.json");
      if (fs.existsSync(jsonPath)) {
        try {
          const data = JSON.parse(fs.readFileSync(jsonPath, "utf8"));
          let changed = false;
          for (const s of data.slides || []) {
            if (s?.renderState?.webmPath && !fs.existsSync(s.renderState.webmPath)) {
              s.renderState.webmPath = "";
              s.renderState.status = "draft";
              changed = true;
            }
            if (s?.renderState?.movPath && !fs.existsSync(s.renderState.movPath)) {
              s.renderState.movPath = "";
              changed = true;
            }
          }
          if (changed) {
            fs.writeFileSync(jsonPath, JSON.stringify(data, null, 2), "utf8");
          }
        } catch (_) {}
      }
    }
    return { deletedFiles };
  }

  function saveSong(songData) {
    ensureDirs();
    const songId = sanitizeId(songData.songId || songData.presentationUuid || songData.title);
    const songDir = getSongDir(songId);
    fs.mkdirSync(songDir, { recursive: true });
    fs.mkdirSync(getSongLiveCacheDir(songId), { recursive: true });
    if (songData.title) {
      getSongMovOutputDir(songData.title);
    }

    const normalized = normalizeSongProject({
      ...songData,
      songId,
      updatedAt: Date.now(),
      createdAt: songData.createdAt || Date.now()
    });

    writeJsonAtomic(getSongJsonPath(songId), normalized);
    cleanupOrphanRendersForSong(normalized);
    return normalized;
  }

  function deleteSong(songId) {
    const existing = getSong(songId);
    const safeSongId = sanitizeId(songId);
    const songDir = getSongDir(safeSongId);
    const cacheDir = path.join(liveCacheDir, safeSongId);
    if (fs.existsSync(songDir)) {
      fs.rmSync(songDir, { recursive: true, force: true });
    }
    if (fs.existsSync(cacheDir)) {
      fs.rmSync(cacheDir, { recursive: true, force: true });
    }
    // Safely delete only .mov files explicitly owned by this song's slides
    // (prevents wiping another song's folder if two songs share a title!)
    if (existing) {
      const candidateDirs = new Set();
      for (const slide of existing.slides || []) {
        const movPath = slide?.renderState?.movPath;
        if (movPath && fs.existsSync(movPath)) {
          const resolvedMov = path.resolve(movPath);
          const resolvedRoot = path.resolve(songsOutputRoot);
          if (resolvedMov.toLowerCase().startsWith(resolvedRoot.toLowerCase() + path.sep)) {
            candidateDirs.add(path.dirname(resolvedMov));
            try { fs.unlinkSync(resolvedMov); } catch (_) {}
          }
        }
      }
      if (existing.title) {
        candidateDirs.add(path.join(songsOutputRoot, sanitizeWindowsName(existing.title, "Lagu")));
      }
      // Only remove the song output directory if it is now completely empty
      for (const dir of candidateDirs) {
        try {
          if (fs.existsSync(dir) && fs.readdirSync(dir).length === 0) {
            fs.rmdirSync(dir);
          }
        } catch (_) {}
      }
    }
    return { ok: true, deleted: true };
  }

  function runGlobalOrphanGc() {
    const legacy = purgeLegacyProjectRenders();
    const songs = listSongs();
    let totalDeleted = legacy.deletedFiles || 0;
    for (const song of songs) {
      totalDeleted += cleanupOrphanRendersForSong(song).deleted;
    }
    return { deleted: totalDeleted };
  }

  function buildLiveMotionIndex() {
    const songs = listSongs();
    const bySlideUuid = {};
    const byPresAndIndex = {};
    const byTitleAndIndex = {};
    const byPresAndText = {};
    const byTitleAndText = {};
    const byTextOnly = {};

    for (const song of songs) {
      const presUuid = String(song.presentationUuid || "").toLowerCase();
      const titleKey = normalizeMatchKey(song.title || "");
      for (let sIdx = 0; sIdx < (song.slides || []).length; sIdx++) {
        const slide = song.slides[sIdx];
        const textKey = normalizeMatchKey(slide.text);
        if (!textKey) continue;

        const rawWebmPath = slide?.renderState?.webmPath || "";
        const hasWebm = Boolean(rawWebmPath && fs.existsSync(rawWebmPath));
        const { renderState: _omitRenderState, ...cleanSlideSpec } = slide;
        const slideIndex = Number.isFinite(Number(slide.index)) ? Number(slide.index) : sIdx;

        const entry = {
          songId: song.songId,
          songTitle: song.title || "",
          slideId: slide.slideId,
          slideUuid: String(slide.slideUuid || "").toLowerCase(),
          index: slideIndex,
          textKey,
          hasWebm,
          webmPath: hasWebm ? rawWebmPath : "",
          webmUrl: hasWebm ? pathToFileURL(rawWebmPath).href : "",
          movPath: slide?.renderState?.movPath || "",
          durationSec: slide.totalDurationSec || 4.5,
          slideSpec: cleanSlideSpec
        };

        if (entry.slideUuid) {
          bySlideUuid[entry.slideUuid] = entry;
        }
        if (presUuid) {
          byPresAndIndex[`${presUuid}::${slideIndex}`] = entry;
          const ptKey = `${presUuid}::${textKey}`;
          if (!byPresAndText[ptKey] || (hasWebm && !byPresAndText[ptKey].hasWebm)) {
            byPresAndText[ptKey] = entry;
          }
        }
        if (titleKey) {
          byTitleAndIndex[`${titleKey}::${slideIndex}`] = entry;
          const ttKey = `${titleKey}::${textKey}`;
          if (!byTitleAndText[ttKey] || (hasWebm && !byTitleAndText[ttKey].hasWebm)) {
            byTitleAndText[ttKey] = entry;
          }
        }
        if (!byTextOnly[textKey] || (hasWebm && !byTextOnly[textKey].hasWebm)) {
          byTextOnly[textKey] = entry;
        }
      }
    }

    return {
      songCount: songs.length,
      bySlideUuid,
      byPresAndIndex,
      byTitleAndIndex,
      byPresAndText,
      byTitleAndText,
      byTextOnly
    };
  }

  return {
    rootDir,
    projectsDir,
    liveCacheDir,
    songsOutputRoot,
    getSongDir,
    getSongRendersDir,
    getSongLiveCacheDir,
    getSongMovOutputDir,
    listSongs,
    getSong,
    saveSong,
    deleteSong,
    cleanupOldSlideRenders,
    cleanupOrphanRendersForSong,
    purgeLegacyProjectRenders,
    runGlobalOrphanGc,
    buildLiveMotionIndex
  };
}

module.exports = {
  createMotionProjectStore,
  normalizeSongProject,
  computeTextHash,
  computeSlideSpecHash,
  MOTION_SCHEMA_VERSION,
  sanitizeId,
  sanitizeWindowsName
};
