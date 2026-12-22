import { useState, useEffect, useRef, useMemo } from "react";
import { createPortal } from "react-dom";
import { loadInitialConfig } from "../../lib/appConfig";
import { FavoriteSelect } from "../FavoriteSelect";
import {
  LAYOUT_MODES,
  ENTRANCE_TYPES,
  RESOLUME_V2_ENTRANCE_TYPES,
  EASING_TYPES,
  IDLE_TYPES,
  computeTextHash,
  computeSlideSpecHash,
  isSlidePendingWebmSave,
  formatSlideMovFileBaseName,
  findMatchingVersePositionSlides,
  applySlideSettingsToTarget
} from "../../lib/motion/motionSchema";
import { MOTION_STYLE_PACKS, RESOLUME_V2_STYLE_PACKS, INK_BRUSH_STYLE_PACKS } from "../../lib/motion/stylePacks";
import {
  generateSlideChoreography,
  generateSongChoreography,
  syncSlidesFromProPresenter,
  switchSlidePhraseMode,
  applyStylePackToSlide
} from "../../lib/motion/autoChoreographer";
import { renderMotionFrame } from "../../lib/motion/motionCanvasEngine";
import {
  CURATED_GOOGLE_FONT_FAMILIES,
  ensureMotionFontsLoaded
} from "../../lib/motion/fontLoader";
import { renderSlideToVideo } from "../../lib/motion/motionRenderClient";
import {
  alignWhisperToSlides,
  detectLyricsLanguage,
  getSlideAudioEndSec,
  realignSingleSlideAfterTime
} from "../../lib/motion/whisperAligner";
import {
  getGroupedLegacyEntrances,
  getLegacyPresetByEntranceId,
  mapLegacyTargetToUnit
} from "../../lib/motion/legacyPresetAdapter";
import "./motionStudio.css";

const GROUPED_LEGACY_ENTRANCES = getGroupedLegacyEntrances();
const MOTION_FAVORITES_STORAGE_KEY = "motion_studio_favorites_v1";
const MOTION_SESSION_STORAGE_KEY = "motion_studio_last_session_v1";

function formatMmSs(totalSec, withDecimal = false) {
  const s = Math.max(0, Number(totalSec) || 0);
  const mins = Math.floor(s / 60);
  const rem = s - mins * 60;
  if (withDecimal) {
    const whole = Math.floor(rem);
    const dec = Math.floor((rem - whole) * 10);
    return `${mins}:${String(whole).padStart(2, "0")}.${dec}`;
  }
  return `${mins}:${String(Math.floor(rem)).padStart(2, "0")}`;
}

function loadLastMotionSession() {
  try {
    const raw = localStorage.getItem(MOTION_SESSION_STORAGE_KEY);
    if (!raw) return { songId: "", slideIdx: 0, fullAudioTime: null };
    const parsed = JSON.parse(raw);
    return {
      songId: String(parsed?.songId || ""),
      slideIdx: Math.max(0, Number(parsed?.slideIdx || 0)),
      fullAudioTime: Number.isFinite(Number(parsed?.fullAudioTime))
        ? Math.max(0, Number(parsed.fullAudioTime))
        : null
    };
  } catch (_) {
    return { songId: "", slideIdx: 0, fullAudioTime: null };
  }
}

function loadMotionFavorites() {
  try {
    const raw = localStorage.getItem(MOTION_FAVORITES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (_) {
    return {};
  }
}

const DEMO_SLIDES = [
  { uuid: "demo-1", groupName: "Verse 1", text: "Dari utara ke selatan\nTerdengar pujian bagi Allah" },
  { uuid: "demo-2", groupName: "Pre-Chorus", text: "Engkaulah Raja\nAtas dunia" },
  { uuid: "demo-3", groupName: "Chorus", text: "Allahku dahsyat\nAllahku berkuasa" },
  { uuid: "demo-4", groupName: "Bridge", text: "Serukan nama-Nya\nYesus Tuhan Raja" }
];

async function fetchActivePresentationFromProPresenter() {
  const cfg = loadInitialConfig();
  const host = String(cfg.proHost || cfg.host || "127.0.0.1").trim();
  const port = Number(cfg.proPort || cfg.port || 50001);
  const baseUrl = `http://${host}:${port}`;

  const activeRes = await fetch(`${baseUrl}/v1/presentation/active`);
  if (!activeRes.ok) {
    throw new Error(`ProPresenter tidak merespons (${activeRes.status}). Pastikan Network API aktif.`);
  }
  const activeJson = await activeRes.json();
  const pres = activeJson?.presentation;
  if (!pres || !Array.isArray(pres.groups)) {
    throw new Error("Tidak ada presentasi lagu yang sedang aktif di ProPresenter.");
  }

  let orderedGroups = pres.groups;
  if (pres.current_arrangement && Array.isArray(pres.arrangements)) {
    const arr = pres.arrangements.find((a) => a?.id?.uuid === pres.current_arrangement);
    if (arr && Array.isArray(arr.groups) && arr.groups.length > 0) {
      const mapped = arr.groups
        .map((ref) => {
          const key = typeof ref === "string" ? ref : ref?.uuid || ref?.name;
          return pres.groups.find((g) => g.uuid === key || g.name === key);
        })
        .filter(Boolean);
      if (mapped.length > 0) orderedGroups = mapped;
    }
  }

  const slides = [];
  for (const g of orderedGroups) {
    for (const s of g?.slides || []) {
      if (s?.enabled === false) continue;
      const text = String(s?.text || "").replace(/\r\n/g, "\n").trim();
      if (!text) continue;
      slides.push({
        uuid: String(s?.id?.uuid || s?.uuid || "").toLowerCase(),
        groupName: String(g?.name || "Verse").trim(),
        label: String(s?.label || "").trim(),
        text
      });
    }
  }

  return {
    presentationUuid: String(pres?.id?.uuid || pres?.uuid || "").toLowerCase(),
    title: String(pres?.id?.name || pres?.name || "Lagu ProPresenter").trim(),
    slides
  };
}

function getSectionHeaderColor(groupName = "", runIndex = 0) {
  const lower = String(groupName || "").trim().toLowerCase();
  const numMatch = lower.match(/(\d+)/);
  const num = numMatch ? Number(numMatch[1]) : 0;

  if (/pre[\s-]*chorus|pre[\s-]*reff/.test(lower)) return "#eab308";
  if (/chorus|reff|refrain/.test(lower)) return "#f59e0b";
  if (/bridge|jembatan/.test(lower)) return "#a855f7";
  if (/intro|outro|ending/.test(lower)) return "#f43f5e";
  if (/tag|interlude/.test(lower)) return "#38bdf8";
  if (/verse|bait/.test(lower)) {
    const versePalette = ["#3b82f6", "#10b981", "#06b6d4", "#818cf8", "#14b8a6"];
    if (num >= 1) return versePalette[(num - 1) % versePalette.length];
    return versePalette[runIndex % versePalette.length];
  }
  const fallbackPalette = ["#3b82f6", "#10b981", "#f59e0b", "#a855f7", "#06b6d4"];
  return fallbackPalette[runIndex % fallbackPalette.length];
}

function formatEditableNum(raw, factor = 1, decimals = 0) {
  const scaled = (Number(raw) || 0) * factor;
  if (decimals <= 0) return String(Math.round(scaled));
  return String(Number(scaled.toFixed(decimals)));
}

function EditableNumberValue({
  value,
  min,
  max,
  step = 1,
  factor = 1,
  unit = "",
  decimals = 0,
  onChange
}) {
  const formatted = formatEditableNum(value, factor, decimals);
  const [draft, setDraft] = useState(formatted);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setDraft(formatEditableNum(value, factor, decimals));
    }
  }, [value, factor, decimals, focused]);

  const commit = (rawText) => {
    const cleaned = String(rawText ?? "")
      .trim()
      .replace(",", ".")
      .replace(/[^0-9.\-+]/g, "");
    const parsed = Number(cleaned);
    if (!cleaned || !Number.isFinite(parsed)) {
      setDraft(formatEditableNum(value, factor, decimals));
      return;
    }
    let nextRaw = parsed / factor;
    if (Number.isFinite(min)) nextRaw = Math.max(min, nextRaw);
    if (Number.isFinite(max)) nextRaw = Math.min(max, nextRaw);
    const precision = step < 1 ? Math.max(decimals, String(step).split(".")[1]?.length || 2) : 0;
    nextRaw = precision > 0 ? Number(nextRaw.toFixed(precision)) : Math.round(nextRaw);
    onChange?.(nextRaw);
    setDraft(formatEditableNum(nextRaw, factor, decimals));
  };

  return (
    <span className={`ms-num-box ${focused ? "focused" : ""}`}>
      <input
        type="text"
        inputMode="decimal"
        className="ms-num-input"
        style={{ width: `${Math.max(2, Math.min(5.5, (draft || "0").length + 0.4))}ch` }}
        value={draft}
        onFocus={(e) => {
          setFocused(true);
          e.target.select();
        }}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          setFocused(false);
          commit(draft);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            e.currentTarget.blur();
          } else if (e.key === "Escape") {
            e.preventDefault();
            setDraft(formatEditableNum(value, factor, decimals));
            setFocused(false);
            e.currentTarget.blur();
          } else if (e.key === "ArrowUp" || e.key === "ArrowDown") {
            e.preventDefault();
            const delta = (e.key === "ArrowUp" ? 1 : -1) * step;
            let nextRaw = (Number(value) || 0) + delta;
            if (Number.isFinite(min)) nextRaw = Math.max(min, nextRaw);
            if (Number.isFinite(max)) nextRaw = Math.min(max, nextRaw);
            const precision = step < 1 ? Math.max(decimals, String(step).split(".")[1]?.length || 2) : 0;
            nextRaw = precision > 0 ? Number(nextRaw.toFixed(precision)) : Math.round(nextRaw);
            onChange?.(nextRaw);
            setDraft(formatEditableNum(nextRaw, factor, decimals));
          }
        }}
        title="Klik untuk mengetik angka langsung (Enter untuk menerapkan)"
      />
      {unit && <span className="ms-num-unit">{unit}</span>}
    </span>
  );
}

export function MotionStudioView({ onBack = null } = {}) {
  const [songs, setSongs] = useState([]);
  const [activeSongId, setActiveSongId] = useState("");
  const [activeSlideIdx, setActiveSlideIdx] = useState(0);
  const [selectedPhraseIdx, setSelectedPhraseIdx] = useState(null); // null = Gabung (global), number = Baris tertentu
  const [previewBg, setPreviewBg] = useState("checker"); // checker | dark | worship

  const [isPlaying, setIsPlaying] = useState(false);
  const [isLooping, setIsLooping] = useState(false);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [exportMenuPos, setExportMenuPos] = useState(null);
  const [exportModalOpen, setExportModalOpen] = useState(false);
  const [exportSelectedIds, setExportSelectedIds] = useState([]);
  const [exportPackName, setExportPackName] = useState("Paket_Ibadah");
  const [showApplyMenu, setShowApplyMenu] = useState(false);
  const [applyMenuPos, setApplyMenuPos] = useState(null);
  const [applyIncludeTimeline, setApplyIncludeTimeline] = useState(true);
  const [applyModalOpen, setApplyModalOpen] = useState(false);
  const [applySelectedIndices, setApplySelectedIndices] = useState([]);
  const exportMenuRef = useRef(null);
  const exportDropdownRef = useRef(null);
  const leftPanelRef = useRef(null);
  const centerPaneRef = useRef(null);
  const songListRef = useRef(null);
  const slideListRef = useRef(null);
  const [bottomDockHeight, setBottomDockHeight] = useState(() => {
    try {
      const saved = Number(localStorage.getItem("ms_bottom_dock_height"));
      return Number.isFinite(saved) && saved > 0 ? Math.max(256, saved) : 262;
    } catch {
      return 262;
    }
  });
  const [isResizingBottomDock, setIsResizingBottomDock] = useState(false);

  function handleBottomDockResizeStart(e) {
    e.preventDefault();
    const startY = e.clientY;
    const startHeight = bottomDockHeight;
    const paneHeight = centerPaneRef.current?.clientHeight || 700;
    const minHeight = 256;
    const maxHeight = Math.max(minHeight, paneHeight - 210);
    setIsResizingBottomDock(true);

    let latestHeight = startHeight;
    const onMove = (ev) => {
      latestHeight = Math.round(Math.min(maxHeight, Math.max(minHeight, startHeight - (ev.clientY - startY))));
      setBottomDockHeight(latestHeight);
    };
    const onUp = () => {
      setIsResizingBottomDock(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      try {
        localStorage.setItem("ms_bottom_dock_height", String(latestHeight));
      } catch {
        // ignore storage errors
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  function handleBottomDockResizeReset() {
    setBottomDockHeight(262);
    try {
      localStorage.removeItem("ms_bottom_dock_height");
    } catch {
      // ignore storage errors
    }
  }
  const [songListHeight, setSongListHeight] = useState(() => {
    try {
      const saved = Number(localStorage.getItem("ms_song_list_height"));
      return Number.isFinite(saved) && saved >= 74 ? saved : 220;
    } catch {
      return 220;
    }
  });
  const [isResizingSongList, setIsResizingSongList] = useState(false);

  function handleSongListResizeStart(e) {
    e.preventDefault();
    const startY = e.clientY;
    const startHeight = songListHeight;
    const panelHeight = leftPanelRef.current?.clientHeight || 600;
    const activeCard = songListRef.current?.querySelector(".ms-song-card.active") || songListRef.current?.querySelector(".ms-song-card");
    const minHeight = Math.max(74, (activeCard?.offsetHeight || 54) + 20);
    const maxHeight = Math.max(120, panelHeight - 220);
    setIsResizingSongList(true);

    let latestHeight = startHeight;
    const onMove = (ev) => {
      latestHeight = Math.round(Math.min(maxHeight, Math.max(minHeight, startHeight + (ev.clientY - startY))));
      setSongListHeight(latestHeight);
    };
    const onUp = () => {
      setIsResizingSongList(false);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      try {
        localStorage.setItem("ms_song_list_height", String(latestHeight));
      } catch {
        // ignore storage errors
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  function handleSongListResizeReset() {
    setSongListHeight(220);
    try {
      localStorage.removeItem("ms_song_list_height");
    } catch {
      // ignore storage errors
    }
  }
  const applyMenuRef = useRef(null);
  const applyDropdownRef = useRef(null);
  const [pxPerSec, setPxPerSec] = useState(140); // Timeline zoom scale (minPxPerSec..360 px/sec)
  const [trackViewportW, setTrackViewportW] = useState(600);
  const minPxPerSec = Math.max(10, Number(((Math.max(300, trackViewportW) - 18) / 30).toFixed(2)));
  const minPxPerSecRef = useRef(minPxPerSec);
  minPxPerSecRef.current = minPxPerSec;

  const [fontCatalog, setFontCatalog] = useState({
    bundledFamilies: CURATED_GOOGLE_FONT_FAMILIES,
    systemFamilies: []
  });
  const [whisperStatus, setWhisperStatus] = useState(null);
  const [audioBusy, setAudioBusy] = useState(false);
  const [whisperAnalyzeProgress, setWhisperAnalyzeProgress] = useState(null);
  const [audioMuted, setAudioMuted] = useState(false);
  const [fullAudioPlaying, setFullAudioPlaying] = useState(false);
  const [fullAudioTime, setFullAudioTime] = useState(0);
  const [fullAudioDuration, setFullAudioDuration] = useState(0);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const fullAudioPlayingRef = useRef(false);
  const isPlayingRef = useRef(true);
  isPlayingRef.current = isPlaying;
  const isLoopingRef = useRef(false);
  isLoopingRef.current = isLooping;
  const fullAudioTimeRef = useRef(0);
  fullAudioTimeRef.current = fullAudioTime;
  const restoredAudioTimeRef = useRef(null);
  const [whisperDownloadPct, setWhisperDownloadPct] = useState(null);
  const [movCodec, setMovCodec] = useState("prores_4444"); // "prores_4444" | "qtrle"
  const [renderBusy, setRenderBusy] = useState(false);
  const [renderProgress, setRenderProgress] = useState(null);
  const [bgQueueStatus, setBgQueueStatus] = useState({
    active: null,
    queuedCount: 0,
    completedCount: 0,
    batchTotal: 0,
    busy: false
  });
  const [toastMsg, setToastMsg] = useState("");
  const [isDraggingAudio, setIsDraggingAudio] = useState(false);
  const [favorites, setFavorites] = useState(() => loadMotionFavorites());

  const songsRef = useRef([]);
  songsRef.current = songs;
  const activeSongIdRef = useRef("");
  activeSongIdRef.current = activeSongId;
  const activeSlideIdxRef = useRef(0);
  activeSlideIdxRef.current = activeSlideIdx;

  function toggleFavorite(bucket, id) {
    setFavorites((prev) => {
      const list = Array.isArray(prev[bucket]) ? prev[bucket] : [];
      const exists = list.includes(id);
      const nextList = exists ? list.filter((x) => x !== id) : [...list, id];
      const next = { ...prev, [bucket]: nextList };
      try {
        localStorage.setItem(MOTION_FAVORITES_STORAGE_KEY, JSON.stringify(next));
      } catch (_) { }
      return next;
    });
  }

  const canvasRef = useRef(null);
  const audioRef = useRef(null);
  const rafRef = useRef(null);
  const lastFrameTsRef = useRef(0);
  const currentTimeRef = useRef(0);
  const timeLabelRef = useRef(null);
  const playheadRef = useRef(null);
  const rulerRef = useRef(null);
  const timelineScrollRef = useRef(null);
  const pxPerSecRef = useRef(140);
  pxPerSecRef.current = Math.max(minPxPerSec, pxPerSec);
  const renderAbortRef = useRef(null);
  const saveTimerRef = useRef(null);
  const pendingSaveSongRef = useRef(null);
  const replayTimerRef = useRef(null);
  const dragStateRef = useRef(null);
  const canvasDragRef = useRef(null);
  const lineHitBoxesRef = useRef([]);
  const previewBoundsRef = useRef({ phrases: {}, union: null });
  const undoStackRef = useRef([]);
  const redoStackRef = useRef([]);
  const lastUndoPushTsRef = useRef(0);
  const undoForceNextRef = useRef(false);
  const [historyCounts, setHistoryCounts] = useState({ undo: 0, redo: 0 });
  const [historyFlash, setHistoryFlash] = useState({ type: "", seq: 0 });
  const historyFlashTimerRef = useRef(null);
  const [toastState, setToastState] = useState(null); // { text, tone: "success"|"error"|"info", exiting: boolean, id: number }
  const toastHideTimerRef = useRef(null);
  const toastClearTimerRef = useRef(null);
  const [previewBounds, setPreviewBounds] = useState({ phrases: {}, union: null });
  const [transformBadge, setTransformBadge] = useState("");
  const [canvasGuide, setCanvasGuide] = useState({ active: false, snapX: false, snapY: false });

  function syncPreviewBounds(nextBounds) {
    previewBoundsRef.current = nextBounds;
    setPreviewBounds((prev) => {
      const prevU = prev?.union;
      const nextU = nextBounds?.union;
      const prevKeys = Object.keys(prev?.phrases || {});
      const nextKeys = Object.keys(nextBounds?.phrases || {});
      if (prevKeys.length !== nextKeys.length) return nextBounds;
      if (Boolean(prevU) !== Boolean(nextU)) return nextBounds;
      if (prevU && nextU) {
        if (
          Math.abs(prevU.x - nextU.x) > 0.002 ||
          Math.abs(prevU.y - nextU.y) > 0.002 ||
          Math.abs(prevU.width - nextU.width) > 0.002 ||
          Math.abs(prevU.height - nextU.height) > 0.002
        ) {
          return nextBounds;
        }
      }
      for (const k of nextKeys) {
        const a = prev.phrases[k];
        const b = nextBounds.phrases[k];
        if (
          !a ||
          Math.abs(a.x - b.x) > 0.002 ||
          Math.abs(a.y - b.y) > 0.002 ||
          Math.abs(a.width - b.width) > 0.002 ||
          Math.abs(a.height - b.height) > 0.002
        ) {
          return nextBounds;
        }
      }
      return prev;
    });
  }

  const COLOR_SWATCHES = ["#ffffff", "#facc15", "#38bdf8", "#fb923c", "#c084fc", "#f43f5e"];

  const PREVIEW_W = 960;
  const PREVIEW_H = 540;

  function syncTimeDom(t, maxDur) {
    currentTimeRef.current = t;
    if (timeLabelRef.current) {
      timeLabelRef.current.textContent = `${t.toFixed(2)}s / ${maxDur.toFixed(2)}s`;
    }
    if (playheadRef.current) {
      playheadRef.current.style.left = `${Math.max(0, t * pxPerSecRef.current)}px`;
    }
  }

  function handleRulerScrubStart(e) {
    if (!activeSlide || !rulerRef.current) return;
    e.preventDefault();
    const rect = rulerRef.current.getBoundingClientRect();
    const maxDur = Math.max(1.2, activeSlide.totalDurationSec || 4.5);
    const wasPlaying = isPlayingRef.current;

    if (fullAudioPlayingRef.current) {
      fullAudioPlayingRef.current = false;
      setFullAudioPlaying(false);
    }
    setIsPlaying(false);
    try { audioRef.current?.pause?.(); } catch (_) { }

    const applyClientX = (clientX) => {
      const px = Math.max(0, clientX - rect.left);
      const t = Math.max(0, Math.min(maxDur, px / Math.max(8, pxPerSecRef.current)));
      seekTo(t);
    };

    applyClientX(e.clientX);

    const onMove = (ev) => applyClientX(ev.clientX);
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      if (wasPlaying && currentTimeRef.current < maxDur - 0.05) {
        setIsPlaying(true);
      }
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  function handleWorkAreaEndPointerDown(e) {
    if (!activeSlide) return;
    e.preventDefault();
    e.stopPropagation();
    const startX = e.clientX;
    const origDur = Math.max(1.2, Number(activeSlide.totalDurationSec || 4.5));
    const wasPlaying = isPlayingRef.current;

    if (fullAudioPlayingRef.current) {
      fullAudioPlayingRef.current = false;
      setFullAudioPlaying(false);
    }
    setIsPlaying(false);
    try { audioRef.current?.pause?.(); } catch (_) { }

    const onMove = (ev) => {
      const dx = ev.clientX - startX;
      const deltaSec = dx / Math.max(8, pxPerSecRef.current);
      const nextDur = Number(
        Math.max(1.2, Math.min(30, Math.round((origDur + deltaSec) * 10) / 10)).toFixed(2)
      );
      if (timeLabelRef.current) {
        timeLabelRef.current.textContent = `${Math.min(currentTimeRef.current, nextDur).toFixed(2)}s / ${nextDur.toFixed(2)}s`;
      }
      updateActiveSlide(
        (s) => ({ ...s, totalDurationSec: nextDur }),
        { autoReplay: false }
      );
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      const curSong = songsRef.current.find((s) => s.songId === activeSongIdRef.current);
      const curIdx = activeSlideIdxRef.current;
      const curSlide = curSong?.slides?.[curIdx];
      if (curSong?.audioUrl && curSlide) {
        const realigned = realignNextSlideAfterPrevEnd(curSong, curIdx);
        if (realigned) {
          const nextSlides = curSong.slides.map((s, idx) =>
            idx === realigned.nextIdx ? realigned.updatedNext : s
          );
          persistSong({ ...curSong, slides: nextSlides }, { immediate: true });
          notify(`Slide #${realigned.nextIdx + 1} dideteksi ulang ke ${formatMmSs(realigned.updatedNext.audioStartSec, true)}.`);
        }
      }
      if (wasPlaying) {
        const maxDur = Math.max(1.2, Number(curSlide?.totalDurationSec || 4.5));
        if (currentTimeRef.current < maxDur - 0.05) {
          setIsPlaying(true);
        }
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  function handleTimelineWheel(e) {
    if (e.ctrlKey || e.altKey) {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.15 : 0.87;
      const minZ = minPxPerSecRef.current;
      setPxPerSec((prev) => Math.max(minZ, Math.min(360, Number((prev * factor).toFixed(2)))));
      return;
    }
    if (timelineScrollRef.current) {
      const delta = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
      if (delta !== 0) {
        e.preventDefault();
        timelineScrollRef.current.scrollLeft += delta;
      }
    }
  }

  function seekTo(t, { redrawIfPaused = true } = {}) {
    const curSong = songsRef.current.find((s) => s.songId === activeSongIdRef.current);
    const curSlide = curSong?.slides?.[activeSlideIdxRef.current] || null;
    const maxDur = Math.max(2, curSlide?.totalDurationSec || 4.5);
    const clamped = Math.max(0, Math.min(maxDur, Number(t) || 0));
    syncTimeDom(clamped, maxDur);
    if (audioRef.current && curSong?.audioUrl) {
      const targetAudioTime = Math.max(0, Number(curSlide?.audioStartSec || 0)) + clamped;
      setFullAudioTime(targetAudioTime);
      try {
        if (Number.isFinite(targetAudioTime) && audioRef.current.readyState >= 1) {
          audioRef.current.currentTime = targetAudioTime;
        }
      } catch (_) { }
    }
    if (redrawIfPaused && canvasRef.current) {
      const boxes = [];
      const boundsOut = { phrases: {}, union: null };
      renderMotionFrame(
        canvasRef.current.getContext("2d"),
        curSlide,
        clamped,
        PREVIEW_W,
        PREVIEW_H,
        { isPreview: true, hitBoxes: boxes, boundsOut }
      );
      lineHitBoxesRef.current = boxes;
      syncPreviewBounds(boundsOut);
    }
  }

  const api = window.electronAPI?.motionStudio;

  function inferToastTone(msg, explicitTone) {
    if (explicitTone) return explicitTone;
    const lower = String(msg || "").toLowerCase();
    if (
      /gagal|tidak valid|tidak ditemukan|tidak ada|berhenti|error|minimal 1|batal|belum/.test(lower)
    ) {
      return "error";
    }
    if (/berhasil|selesai|tersimpan|diterapkan|sukses|✅|📦|📥/.test(lower)) {
      return "success";
    }
    return "info";
  }

  function notify(msg, explicitTone = null) {
    const text = String(msg || "").trim();
    if (!text) return;
    if (toastHideTimerRef.current) clearTimeout(toastHideTimerRef.current);
    if (toastClearTimerRef.current) clearTimeout(toastClearTimerRef.current);

    const tone = inferToastTone(text, explicitTone);
    const id = Date.now();
    setToastState({ text, tone, exiting: false, id });

    toastHideTimerRef.current = setTimeout(() => {
      setToastState((prev) => (prev && prev.id === id ? { ...prev, exiting: true } : prev));
      toastClearTimerRef.current = setTimeout(() => {
        setToastState((prev) => (prev && prev.id === id ? null : prev));
      }, 260);
    }, 3000);
  }

  useEffect(() => {
    return () => {
      if (toastHideTimerRef.current) clearTimeout(toastHideTimerRef.current);
      if (toastClearTimerRef.current) clearTimeout(toastClearTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (!onBack) {
      document.title = "Motion Lyric Studio — ProPresenter Lyric Animator";
    }
    ensureMotionFontsLoaded();

    if (api) {
      api.listSongs().then((list) => {
        const items = list || [];
        setSongs(items);
        if (items.length > 0) {
          const last = loadLastMotionSession();
          const matched = items.find((s) => s.songId === last.songId) || items[0];
          setActiveSongId(matched.songId);
          const safeIdx = Math.min(Math.max(0, last.slideIdx), Math.max(0, (matched.slides?.length || 1) - 1));
          setActiveSlideIdx(safeIdx);
          if (matched.songId === last.songId && last.fullAudioTime !== null) {
            restoredAudioTimeRef.current = last.fullAudioTime;
            setFullAudioTime(last.fullAudioTime);
          }
        }
      });
      api.getFonts().then((cat) => {
        if (cat) setFontCatalog(cat);
      });
      api.getWhisperStatus().then((st) => setWhisperStatus(st));
    }

    let unsubWhisperDl = null;
    if (api?.onWhisperDownloadProgress) {
      unsubWhisperDl = api.onWhisperDownloadProgress((prog) => {
        if (prog && typeof prog.percent === "number") {
          setWhisperDownloadPct(prog.percent);
        }
      });
    }
    let unsubWhisperAnalyze = null;
    if (api?.onWhisperAnalyzeProgress) {
      unsubWhisperAnalyze = api.onWhisperAnalyzeProgress((prog) => {
        if (prog && typeof prog.percent === "number") {
          setWhisperAnalyzeProgress(prog);
        }
      });
    }
    let unsubRenderQueue = null;
    if (api?.getRenderQueueStatus) {
      api.getRenderQueueStatus().then((st) => {
        if (st) {
          setBgQueueStatus({
            active: st.active || null,
            queuedCount: Number(st.queuedCount) || 0,
            completedCount: Number(st.completedCount) || 0,
            batchTotal: Number(st.batchTotal) || 0,
            busy: Boolean(st.busy)
          });
        }
      }).catch(() => {});
    }
    if (api?.onRenderQueueUpdated) {
      unsubRenderQueue = api.onRenderQueueUpdated((ev) => {
        if (!ev) return;
        setBgQueueStatus({
          active: ev.active || null,
          queuedCount: Number(ev.queuedCount) || 0,
          completedCount: Number(ev.completedCount) || 0,
          batchTotal: Number(ev.batchTotal) || 0,
          busy: Boolean(ev.busy)
        });
        if (ev.type === "job-finished" && ev.songId && ev.slideId && ev.renderState) {
          setSongs((prev) =>
            prev.map((song) => {
              if (song.songId !== ev.songId) return song;
              return {
                ...song,
                slides: song.slides.map((s) => {
                  if (s.slideId !== ev.slideId) return s;
                  const hashMatches =
                    !ev.renderState.renderedSpecHash ||
                    computeSlideSpecHash(s) === ev.renderState.renderedSpecHash;
                  return {
                    ...s,
                    renderState: hashMatches
                      ? ev.renderState
                      : { ...ev.renderState, status: "stale" }
                  };
                })
              };
            })
          );
          if (ev.queueFinished) {
            if (ev.renderMov) {
              const outHint = ev.movPath
                ? ev.movPath.replace(/[\\/][^\\/]+$/, "")
                : `Lagu/${ev.songTitle || ""}`;
              notify(`✅ Render background (.MOV Alpha) selesai ke ${outHint}!`);
            } else {
              notify("✅ Simpan Lagu di latar belakang selesai! Semua file cache live (.webm) siap.");
            }
          }
        } else if (ev.type === "job-error") {
          notify(ev.error || "Render background gagal.", "error");
        }
      });
    }

    const flushPendingSave = () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      if (pendingSaveSongRef.current && api) {
        const toSave = pendingSaveSongRef.current;
        pendingSaveSongRef.current = null;
        api.saveSong(toSave).catch(() => { });
      }
    };

    window.addEventListener("beforeunload", flushPendingSave);
    return () => {
      if (typeof unsubWhisperDl === "function") unsubWhisperDl();
      if (typeof unsubWhisperAnalyze === "function") unsubWhisperAnalyze();
      if (typeof unsubRenderQueue === "function") unsubRenderQueue();
      try { audioRef.current?.pause?.(); } catch (_) { }
      window.removeEventListener("beforeunload", flushPendingSave);
      flushPendingSave();
    };
  }, []);

  useEffect(() => {
    if (!activeSongId) return;
    try {
      localStorage.setItem(
        MOTION_SESSION_STORAGE_KEY,
        JSON.stringify({
          songId: activeSongId,
          slideIdx: activeSlideIdx,
          fullAudioTime: Number((fullAudioTimeRef.current || 0).toFixed(2))
        })
      );
    } catch (_) { }
  }, [activeSongId, activeSlideIdx, Math.floor(fullAudioTime)]);

  const activeSong = useMemo(
    () => songs.find((s) => s.songId === activeSongId) || null,
    [songs, activeSongId]
  );

  const pendingSaveCount = useMemo(
    () => (activeSong?.slides || []).filter((s) => isSlidePendingWebmSave(s)).length,
    [activeSong?.slides]
  );

  const activeSlide = activeSong?.slides?.[activeSlideIdx] || null;
  const hasActiveSlide = Boolean(activeSlide);

  useEffect(() => {
    const el = timelineScrollRef.current;
    if (!el) return undefined;
    const updateWidth = () => {
      const w = el.clientWidth;
      if (w > 0) setTrackViewportW(w);
    };
    updateWidth();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(updateWidth);
      ro.observe(el);
      return () => ro.disconnect();
    }
    window.addEventListener("resize", updateWidth);
    return () => window.removeEventListener("resize", updateWidth);
  }, [hasActiveSlide]);

  useEffect(() => {
    setHasUnsavedChanges(false);
    fullAudioPlayingRef.current = false;
    setFullAudioPlaying(false);
    setFullAudioDuration(Number(activeSong?.audioDurationSec || 0));
    if (restoredAudioTimeRef.current !== null) {
      const restored = restoredAudioTimeRef.current;
      restoredAudioTimeRef.current = null;
      fullAudioTimeRef.current = restored;
      setFullAudioTime(restored);
      return;
    }
    const initialSlideOffset = Math.max(0, Number(activeSlide?.audioStartSec || 0));
    fullAudioTimeRef.current = initialSlideOffset;
    setFullAudioTime(initialSlideOffset);
  }, [activeSongId, activeSong?.audioUrl]);

  // Auto re-detect ONLY non-manual slides when switching onto a slide still stuck behind the previous slide's end pin.
  // Never fires just because the user clicked -0.5s / +0.5s / Set on the current slide.
  useEffect(() => {
    if (!activeSong?.audioUrl || !activeSlide) return;
    if (fullAudioPlayingRef.current) return;
    if (activeSlideIdx <= 0 || activeSlide.audioStartManual) return;

    const prevSlide = activeSong.slides?.[activeSlideIdx - 1];
    const prevStart = Number(prevSlide?.audioStartSec);
    const curStart = Number(activeSlide.audioStartSec ?? 0);
    const audioDur = Number(activeSong.audioDurationSec || 0);
    const prevEnd = getSlideAudioEndSec(prevSlide, audioDur > 0 ? audioDur : Infinity);
    if (Number.isFinite(prevStart) && curStart < prevEnd - 0.05) {
      const minCurStart = prevEnd;
      const fallbackCurStart = prevEnd;
      const nextSlide = activeSong.slides?.[activeSlideIdx + 1];
      const maxCurEnd =
        nextSlide && Number(nextSlide.audioStartSec ?? 0) > minCurStart + 1.2
          ? Number(nextSlide.audioStartSec)
          : null;
      const updatedCur = realignSingleSlideAfterTime(
        activeSlide,
        activeSong.whisperWords || [],
        minCurStart,
        activeSong.bpm || 80,
        maxCurEnd,
        fallbackCurStart
      );
      if (updatedCur === activeSlide) return;
      const nextSlides = activeSong.slides.map((s, idx) =>
        idx === activeSlideIdx ? updatedCur : s
      );
      persistSong({ ...activeSong, slides: nextSlides }, { immediate: true });
      fullAudioTimeRef.current = updatedCur.audioStartSec;
      setFullAudioTime(updatedCur.audioStartSec);
      if (audioRef.current && audioRef.current.readyState >= 1) {
        try {
          audioRef.current.currentTime = updatedCur.audioStartSec;
        } catch (_) { }
      }
    }
  }, [activeSongId, activeSlideIdx, activeSong?.audioUrl]);

  // Keep full-song audio progress bar synced to the selected slide's start timestamp (pure playhead sync, never mutates timeline)
  useEffect(() => {
    if (!activeSong?.audioUrl || !activeSlide) return;
    if (fullAudioPlayingRef.current) return;

    const slideStart = Math.max(0, Number(activeSlide.audioStartSec || 0));
    fullAudioTimeRef.current = slideStart;
    setFullAudioTime(slideStart);
    if (audioRef.current && audioRef.current.readyState >= 1) {
      try {
        audioRef.current.currentTime = slideStart;
      } catch (_) { }
    }
  }, [activeSlideIdx, activeSlide?.audioStartSec, activeSong?.audioUrl]);

  // Keep canvas rendered at locked 60fps outside React's render cycle (zero setState during playback!)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const maxDur = Math.max(2, activeSlide?.totalDurationSec || 4.5);

    const draw = (t) => {
      const boxes = [];
      const boundsOut = { phrases: {}, union: null };
      renderMotionFrame(ctx, activeSlide, t, PREVIEW_W, PREVIEW_H, {
        isPreview: true,
        hitBoxes: boxes,
        boundsOut
      });
      lineHitBoxesRef.current = boxes;
      syncPreviewBounds(boundsOut);
    };

    const audioEl = audioRef.current;
    const hasAudio = Boolean(activeSong?.audioUrl && audioEl);
    const slideAudioStart = Math.max(0, Number(activeSlide?.audioStartSec || 0));

    const startAudioAt = (slideTimeSec) => {
      if (!hasAudio) return;
      try {
        audioEl.muted = audioMuted;
        const targetTime = slideAudioStart + Math.max(0, slideTimeSec);
        if (audioEl.readyState >= 1 && Math.abs((audioEl.currentTime || 0) - targetTime) > 0.14) {
          audioEl.currentTime = targetTime;
        }
        if (!audioMuted) {
          const p = audioEl.play();
          if (p && typeof p.catch === "function") p.catch(() => { });
        } else {
          audioEl.pause();
        }
      } catch (_) { }
    };

    if (!isPlaying || !activeSlide) {
      if (audioEl && !fullAudioPlayingRef.current) {
        try { audioEl.pause(); } catch (_) { }
      }
      const frozen = Math.min(maxDur, currentTimeRef.current);
      syncTimeDom(frozen, maxDur);
      draw(frozen);
      return;
    }

    if (fullAudioPlayingRef.current) {
      fullAudioPlayingRef.current = false;
      setFullAudioPlaying(false);
    }
    startAudioAt(currentTimeRef.current);
    lastFrameTsRef.current = performance.now();

    const tick = (now) => {
      const dt = Math.min(0.05, (now - lastFrameTsRef.current) / 1000);
      lastFrameTsRef.current = now;
      let nextTime = currentTimeRef.current + dt;
      if (nextTime > maxDur) {
        if (isLooping) {
          nextTime = 0;
          startAudioAt(0);
        } else {
          nextTime = maxDur;
          syncTimeDom(nextTime, maxDur);
          draw(nextTime);
          if (audioEl && !fullAudioPlayingRef.current) {
            try { audioEl.pause(); } catch (_) { }
          }
          setIsPlaying(false);
          return;
        }
      }
      syncTimeDom(nextTime, maxDur);
      draw(nextTime);
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      if (audioEl && !fullAudioPlayingRef.current) {
        try { audioEl.pause(); } catch (_) { }
      }
    };
  }, [isPlaying, isLooping, activeSlide, activeSong?.audioUrl, audioMuted]);

  // Global Spacebar shortcut for instant Play / Pause inside Motion Studio
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.code !== "Space" && e.key !== " ") return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = String(e.target?.tagName || "").toLowerCase();
      const inputType = String(e.target?.type || "").toLowerCase();
      if (
        tag === "textarea" ||
        e.target?.isContentEditable ||
        (tag === "input" && !["range", "checkbox", "radio", "button"].includes(inputType))
      ) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      if (tag === "button" || tag === "select") {
        try { e.target.blur(); } catch (_) { }
      }

      if (fullAudioPlayingRef.current) {
        handleToggleFullAudio();
        return;
      }

      const curSong = songsRef.current.find((s) => s.songId === activeSongIdRef.current);
      const curSlide = curSong?.slides?.[activeSlideIdxRef.current] || null;
      if (!curSlide) return;

      const maxDur = Math.max(1.2, curSlide.totalDurationSec || 4.5);
      if (!isPlayingRef.current && currentTimeRef.current >= maxDur - 0.05) {
        seekTo(0);
      }
      setIsPlaying((p) => !p);
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, []);

  // Keep the currently edited song visible in the song list when resizing or switching songs
  useEffect(() => {
    const container = songListRef.current;
    if (!container) return;
    const activeEl = container.querySelector(".ms-song-card.active");
    if (!activeEl) return;
    const cRect = container.getBoundingClientRect();
    const elRect = activeEl.getBoundingClientRect();
    if (elRect.top < cRect.top + 8 || elRect.bottom > cRect.bottom - 8) {
      container.scrollTop += elRect.top - cRect.top - 10;
    }
  }, [activeSongId, songListHeight, songs.length]);

  // Auto-scroll left slide list so the active slide stays visible when navigating with Up/Down or audio pins
  useEffect(() => {
    const container = slideListRef.current;
    if (!container) return;
    const activeEl = container.querySelector(".ms-slide-item.active");
    if (activeEl && typeof activeEl.scrollIntoView === "function") {
      activeEl.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [activeSlideIdx, activeSongId]);

  // Reset Undo/Redo history when switching songs
  useEffect(() => {
    undoStackRef.current = [];
    redoStackRef.current = [];
    lastUndoPushTsRef.current = 0;
    undoForceNextRef.current = false;
    setHistoryCounts({ undo: 0, redo: 0 });
  }, [activeSongId]);

  // Hide selection box when clicking outside preview, timeline, or inspector
  useEffect(() => {
    if (selectedPhraseIdx === null) return undefined;
    const onOutsidePointerDown = (e) => {
      const target = e.target;
      if (!target || typeof target.closest !== "function") return;
      if (
        target.closest(".ms-canvas-frame") ||
        target.closest(".ms-ae-timeline") ||
        target.closest(".ms-panel-right") ||
        target.closest(".fav-select-menu") ||
        target.closest(".ms-export-dropdown") ||
        target.closest(".ms-modal-card")
      ) {
        return;
      }
      setSelectedPhraseIdx(null);
    };
    document.addEventListener("pointerdown", onOutsidePointerDown, true);
    return () => document.removeEventListener("pointerdown", onOutsidePointerDown, true);
  }, [selectedPhraseIdx]);

  function triggerHistoryFlash(type) {
    if (historyFlashTimerRef.current) clearTimeout(historyFlashTimerRef.current);
    setHistoryFlash((prev) => ({ type, seq: prev.seq + 1 }));
    historyFlashTimerRef.current = setTimeout(() => {
      setHistoryFlash((prev) => ({ ...prev, type: "" }));
    }, 280);
  }

  function handleUndo() {
    const curSongId = activeSongIdRef.current;
    const curSong = songsRef.current.find((s) => s.songId === curSongId);
    if (!curSong || undoStackRef.current.length === 0) return;

    const prevSlides = undoStackRef.current.pop();
    try {
      redoStackRef.current.push(JSON.parse(JSON.stringify(curSong.slides || [])));
      if (redoStackRef.current.length > 40) redoStackRef.current.shift();
    } catch (_) { }

    setHistoryCounts({ undo: undoStackRef.current.length, redo: redoStackRef.current.length });
    triggerHistoryFlash("undo");
    persistSong({ ...curSong, slides: prevSlides }, { immediate: true, recordHistory: false });
  }

  function handleRedo() {
    const curSongId = activeSongIdRef.current;
    const curSong = songsRef.current.find((s) => s.songId === curSongId);
    if (!curSong || redoStackRef.current.length === 0) return;

    const nextSlides = redoStackRef.current.pop();
    try {
      undoStackRef.current.push(JSON.parse(JSON.stringify(curSong.slides || [])));
      if (undoStackRef.current.length > 40) undoStackRef.current.shift();
    } catch (_) { }

    setHistoryCounts({ undo: undoStackRef.current.length, redo: redoStackRef.current.length });
    triggerHistoryFlash("redo");
    persistSong({ ...curSong, slides: nextSlides }, { immediate: true, recordHistory: false });
  }

  // Global Motion Studio keyboard shortcuts (Undo/Redo, Save, Mute, Loop, Seek, Slide Nav, Zoom, Esc)
  useEffect(() => {
    const onStudioKeyDown = (e) => {
      const tag = String(e.target?.tagName || "").toLowerCase();
      const inputType = String(e.target?.type || "").toLowerCase();
      const isTextField =
        tag === "textarea" ||
        e.target?.isContentEditable ||
        (tag === "input" && !["range", "checkbox", "radio", "button"].includes(inputType));

      const key = String(e.key || "").toLowerCase();

      // Ctrl/Cmd + S -> Save explicitly (works even from sliders/fields)
      if ((e.ctrlKey || e.metaKey) && !e.altKey && key === "s") {
        e.preventDefault();
        e.stopPropagation();
        handleSaveSongExplicit();
        return;
      }

      if (isTextField) return;

      // Ctrl/Cmd + Z / Y -> Undo / Redo
      if ((e.ctrlKey || e.metaKey) && !e.altKey) {
        if (key === "z" || key === "y") {
          e.preventDefault();
          e.stopPropagation();
          if (key === "z" && !e.shiftKey) {
            handleUndo();
          } else {
            handleRedo();
          }
        }
        return;
      }

      if (e.altKey) return;

      // Esc -> Deselect line box
      if (e.key === "Escape") {
        setSelectedPhraseIdx(null);
        if (tag === "button" || tag === "select" || tag === "input") {
          try { e.target.blur(); } catch (_) { }
        }
        return;
      }

      // M -> Toggle Mute / Unmute audio
      if (key === "m") {
        e.preventDefault();
        e.stopPropagation();
        setAudioMuted((m) => !m);
        return;
      }

      // L -> Toggle Loop
      if (key === "l") {
        e.preventDefault();
        e.stopPropagation();
        setIsLooping((l) => !l);
        return;
      }

      // Home or 0 -> Jump to start (0.00s)
      if (e.key === "Home" || key === "0") {
        e.preventDefault();
        e.stopPropagation();
        seekTo(0);
        return;
      }

      // Up / Down / PageUp / PageDown -> Previous / Next Slide
      if (e.key === "ArrowUp" || e.key === "ArrowDown" || e.key === "PageUp" || e.key === "PageDown") {
        const curSong = songsRef.current.find((s) => s.songId === activeSongIdRef.current);
        const total = curSong?.slides?.length || 0;
        if (total <= 1) return;
        e.preventDefault();
        e.stopPropagation();
        const goNext = e.key === "ArrowDown" || e.key === "PageDown";
        const nextIdx = Math.max(0, Math.min(total - 1, activeSlideIdxRef.current + (goNext ? 1 : -1)));
        if (nextIdx !== activeSlideIdxRef.current) {
          setActiveSlideIdx(nextIdx);
          setSelectedPhraseIdx(null);
          seekTo(0);
        }
      }
    };
    window.addEventListener("keydown", onStudioKeyDown, true);
    return () => window.removeEventListener("keydown", onStudioKeyDown, true);
  }, []);

  function persistSong(updatedSong, { immediate = false, recordHistory = true } = {}) {
    if (recordHistory) {
      const prevSong = songsRef.current.find((s) => s.songId === updatedSong.songId);
      if (prevSong && Array.isArray(prevSong.slides)) {
        const now = Date.now();
        if (undoForceNextRef.current || now - lastUndoPushTsRef.current > 550) {
          try {
            undoStackRef.current.push(JSON.parse(JSON.stringify(prevSong.slides)));
            if (undoStackRef.current.length > 40) undoStackRef.current.shift();
            redoStackRef.current = [];
            lastUndoPushTsRef.current = now;
            undoForceNextRef.current = false;
            setHistoryCounts({ undo: undoStackRef.current.length, redo: 0 });
          } catch (_) { }
        } else {
          // Extend active drag window so continuous drag coalesces into 1 undo step
          lastUndoPushTsRef.current = now;
        }
      }
    }

    setSongs((prev) => {
      const exists = prev.some((s) => s.songId === updatedSong.songId);
      if (!exists) return [updatedSong, ...prev];
      return prev.map((s) => (s.songId === updatedSong.songId ? updatedSong : s));
    });
    if (!api) return Promise.resolve(updatedSong);
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (immediate) {
      pendingSaveSongRef.current = null;
      setHasUnsavedChanges(false);
      return api.saveSong(updatedSong);
    }
    setHasUnsavedChanges(true);
    pendingSaveSongRef.current = updatedSong;
    saveTimerRef.current = setTimeout(() => {
      saveTimerRef.current = null;
      const toSave = pendingSaveSongRef.current;
      pendingSaveSongRef.current = null;
      if (toSave) {
        api.saveSong(toSave).then(() => setHasUnsavedChanges(false)).catch(() => { });
      }
    }, 220);
    return Promise.resolve(updatedSong);
  }

  async function handleSaveSongExplicit() {
    const curSongId = activeSongIdRef.current;
    const latestSong = songsRef.current.find((s) => s.songId === curSongId);
    if (!latestSong) return;

    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    pendingSaveSongRef.current = null;

    try {
      if (api?.saveSong) {
        await api.saveSong(latestSong);
      }
      localStorage.setItem(
        MOTION_SESSION_STORAGE_KEY,
        JSON.stringify({
          songId: curSongId,
          slideIdx: activeSlideIdxRef.current,
          fullAudioTime: Number((fullAudioTimeRef.current || 0).toFixed(2))
        })
      );
      setHasUnsavedChanges(false);
      notify(`✅ "${latestSong.title}" berhasil disimpan permanen!`);
    } catch (err) {
      notify(err?.message || "Gagal menyimpan proyek lagu.");
    }
  }

  function scheduleAutoReplay() {
    if (replayTimerRef.current) {
      clearTimeout(replayTimerRef.current);
    }
    replayTimerRef.current = setTimeout(() => {
      replayTimerRef.current = null;
      currentTimeRef.current = 0;
      setIsPlaying(true);
    }, 180);
  }

  function updateActiveSlide(mutator, { autoReplay = false } = {}) {
    const curSongId = activeSongIdRef.current;
    const curSlideIdx = activeSlideIdxRef.current;
    const currentSong = songsRef.current.find((s) => s.songId === curSongId);
    if (!currentSong || !currentSong.slides?.[curSlideIdx]) return;
    const nextSlides = currentSong.slides.map((s, idx) => {
      if (idx !== curSlideIdx) return s;
      const mutated = mutator(s);
      const newHash = computeSlideSpecHash(mutated);
      const isStale =
        mutated.renderState?.status === "rendered" &&
        mutated.renderState?.renderedSpecHash &&
        mutated.renderState.renderedSpecHash !== newHash;
      return {
        ...mutated,
        renderState: {
          ...mutated.renderState,
          status: isStale ? "stale" : mutated.renderState?.status || "draft"
        }
      };
    });
    persistSong({ ...currentSong, slides: nextSlides });
    if (autoReplay && !dragStateRef.current) {
      scheduleAutoReplay();
    }
  }

  const selectedPhrase =
    selectedPhraseIdx !== null && activeSlide?.phrases?.[selectedPhraseIdx]
      ? activeSlide.phrases[selectedPhraseIdx]
      : null;
  const isEditingIndependentLine = Boolean(selectedPhrase && selectedPhrase.independent);
  const effectiveTypo = useMemo(() => {
    if (!activeSlide) return null;
    if (isEditingIndependentLine && selectedPhrase?.styleOverride) {
      return { ...activeSlide.typography, ...selectedPhrase.styleOverride };
    }
    return activeSlide.typography;
  }, [activeSlide, isEditingIndependentLine, selectedPhrase]);

  const effectiveAnim = useMemo(() => {
    if (!activeSlide) return null;
    const base = activeSlide.animation || {};
    if (isEditingIndependentLine && selectedPhrase?.styleOverride) {
      const ov = selectedPhrase.styleOverride;
      return {
        ...base,
        entranceType: ov.entranceType || base.entranceType,
        unit: ov.unit || base.unit,
        easing: ov.easing || base.easing
      };
    }
    return base;
  }, [activeSlide, isEditingIndependentLine, selectedPhrase]);

  const effectiveEffects = useMemo(() => {
    if (!activeSlide) return null;
    const base = activeSlide.effects || {};
    if (isEditingIndependentLine && selectedPhrase?.styleOverride?.effects) {
      return { ...base, ...selectedPhrase.styleOverride.effects };
    }
    return base;
  }, [activeSlide, isEditingIndependentLine, selectedPhrase]);

  function updateTargetAnimation(patch, opts = { autoReplay: true }) {
    if (isEditingIndependentLine && selectedPhraseIdx !== null) {
      updateActiveSlide(
        (s) => ({
          ...s,
          phrases: s.phrases.map((ph, idx) =>
            idx !== selectedPhraseIdx
              ? ph
              : {
                ...ph,
                styleOverride: { ...(ph.styleOverride || {}), ...patch }
              }
          )
        }),
        opts
      );
    } else {
      updateActiveSlide(
        (s) => ({
          ...s,
          animation: { ...s.animation, ...patch }
        }),
        opts
      );
    }
  }

  function updateTargetEffects(patch) {
    if (isEditingIndependentLine && selectedPhraseIdx !== null) {
      updateActiveSlide(
        (s) => ({
          ...s,
          phrases: s.phrases.map((ph, idx) =>
            idx !== selectedPhraseIdx
              ? ph
              : {
                ...ph,
                styleOverride: {
                  ...(ph.styleOverride || {}),
                  effects: { ...(ph.styleOverride?.effects || {}), ...patch }
                }
              }
          )
        }),
        { autoReplay: false }
      );
    } else {
      updateActiveSlide(
        (s) => ({
          ...s,
          effects: { ...s.effects, ...patch }
        }),
        { autoReplay: false }
      );
    }
  }

  function updateTargetTypography(patch) {
    if (isEditingIndependentLine && selectedPhraseIdx !== null) {
      updateActiveSlide((s) => ({
        ...s,
        phrases: s.phrases.map((ph, idx) =>
          idx !== selectedPhraseIdx
            ? ph
            : {
              ...ph,
              styleOverride: { ...(ph.styleOverride || {}), ...patch }
            }
        )
      }));
    } else {
      updateActiveSlide((s) => ({
        ...s,
        typography: { ...s.typography, ...patch }
      }));
    }
  }

  function pickExactPhraseIdxAtPoint(x1920, y1080) {
    const boxes = lineHitBoxesRef.current || [];
    for (let i = boxes.length - 1; i >= 0; i--) {
      const b = boxes[i];
      if (
        x1920 >= b.x - 14 &&
        x1920 <= b.x + b.width + 14 &&
        y1080 >= b.y - 10 &&
        y1080 <= b.y + b.height + 10
      ) {
        return b.phraseIdx;
      }
    }
    return null;
  }

  function pickPhraseIdxAtPoint(x1920, y1080) {
    const exact = pickExactPhraseIdxAtPoint(x1920, y1080);
    if (exact !== null) return exact;
    const boxes = lineHitBoxesRef.current || [];
    if (boxes.length === 0) return selectedPhraseIdx ?? 0;
    // Otherwise pick nearest line vertically
    let bestIdx = boxes[0].phraseIdx;
    let bestDist = Infinity;
    for (const b of boxes) {
      const d = Math.abs(y1080 - b.centerY);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = b.phraseIdx;
      }
    }
    return bestIdx;
  }

  function startBoxDrag(e, targetMode, phraseIdx = null) {
    if (!activeSlide || !canvasRef.current) return;
    undoForceNextRef.current = true;
    const rect = canvasRef.current.getBoundingClientRect();
    const scaleXTo1920 = 1920 / Math.max(1, rect.width);
    const scaleYTo1080 = 1080 / Math.max(1, rect.height);

    let origX = 0;
    let origY = 0;
    if (targetMode === "phrase" && phraseIdx !== null) {
      const targetPhrase = activeSlide.phrases?.[phraseIdx];
      if (!targetPhrase) return;
      origX = Number(targetPhrase.offsetX ?? targetPhrase.styleOverride?.offsetX ?? 0);
      origY = Number(targetPhrase.offsetY ?? targetPhrase.styleOverride?.offsetY ?? 0);
    } else {
      origX = Number(activeSlide.transform?.offsetX || 0);
      origY = Number(activeSlide.transform?.offsetY || 0);
    }

    canvasDragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX,
      origY,
      scaleXTo1920,
      scaleYTo1080,
      targetMode,
      phraseIdx
    };
    setCanvasGuide({ active: true, snapX: origX === 0, snapY: origY === 0 });

    const onMove = (ev) => {
      const st = canvasDragRef.current;
      if (!st) return;
      let nextX = Math.round(st.origX + (ev.clientX - st.startX) * st.scaleXTo1920);
      let nextY = Math.round(st.origY + (ev.clientY - st.startY) * st.scaleYTo1080);

      const snapX = Math.abs(nextX) <= 14;
      const snapY = Math.abs(nextY) <= 14;
      if (snapX) nextX = 0;
      if (snapY) nextY = 0;

      nextX = Math.max(-720, Math.min(720, nextX));
      nextY = Math.max(-420, Math.min(420, nextY));
      setCanvasGuide({ active: true, snapX, snapY });

      if (st.targetMode === "phrase" && st.phraseIdx !== null) {
        updateActiveSlide(
          (s) => ({
            ...s,
            phrases: s.phrases.map((ph, idx) =>
              idx !== st.phraseIdx
                ? ph
                : {
                  ...ph,
                  offsetX: nextX,
                  offsetY: nextY,
                  styleOverride: { ...(ph.styleOverride || {}), offsetX: nextX, offsetY: nextY }
                }
            )
          }),
          { autoReplay: false }
        );
      } else {
        updateActiveSlide(
          (s) => ({
            ...s,
            transform: { ...(s.transform || { rotation: 0 }), offsetX: nextX, offsetY: nextY }
          }),
          { autoReplay: false }
        );
      }
    };

    const onUp = () => {
      canvasDragRef.current = null;
      setCanvasGuide({ active: false, snapX: false, snapY: false });
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  function handleCanvasPointerDown(e) {
    if (!activeSlide || !canvasRef.current) return;
    if (e.button !== 0) return;
    const phrases = activeSlide.phrases || [];
    if (phrases.length === 0) return;

    e.preventDefault();
    const rect = canvasRef.current.getBoundingClientRect();
    const scaleXTo1920 = 1920 / Math.max(1, rect.width);
    const scaleYTo1080 = 1080 / Math.max(1, rect.height);
    const clickX1920 = (e.clientX - rect.left) * scaleXTo1920;
    const clickY1080 = (e.clientY - rect.top) * scaleYTo1080;

    const exactIdx = pickExactPhraseIdxAtPoint(clickX1920, clickY1080);
    if (exactIdx !== null) {
      setSelectedPhraseIdx(exactIdx);
      startBoxDrag(e, "phrase", exactIdx);
    } else {
      // Clicking outside any text line hides the selection box
      setSelectedPhraseIdx(null);
    }
  }

  function handleTransformHandlePointerDown(e, handleType) {
    if (!activeSlide || !canvasRef.current) return;
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    undoForceNextRef.current = true;

    const rect = canvasRef.current.getBoundingClientRect();
    const activeBox =
      selectedPhraseIdx !== null
        ? previewBoundsRef.current?.phrases?.[selectedPhraseIdx]
        : previewBoundsRef.current?.union;
    if (!activeBox) return;

    const boxWpx = Math.max(36, activeBox.width * rect.width);
    const boxHpx = Math.max(24, activeBox.height * rect.height);
    const startX = e.clientX;
    const startY = e.clientY;
    const isCorner = handleType.length === 2;
    const isHorizontal = handleType === "e" || handleType === "w";
    const isVertical = handleType === "n" || handleType === "s";
    const signX = handleType.includes("e") ? 1 : -1;
    const signY = handleType.includes("s") ? 1 : -1;

    const targetPhrase =
      selectedPhraseIdx !== null ? activeSlide.phrases?.[selectedPhraseIdx] : null;
    const isIndependent = Boolean(targetPhrase?.independent);
    const startTypo = {
      ...(activeSlide.typography || {}),
      ...(isIndependent ? targetPhrase.styleOverride || {} : {})
    };
    const origFontSize = Number(startTypo.fontSize || 96);
    const origScaleX = Number(startTypo.scaleX || 1);
    const origScaleY = Number(startTypo.scaleY || 1);

    const applyTypographyPatch = (patch) => {
      if (isIndependent && selectedPhraseIdx !== null) {
        updateActiveSlide(
          (s) => ({
            ...s,
            phrases: s.phrases.map((ph, idx) =>
              idx !== selectedPhraseIdx
                ? ph
                : {
                  ...ph,
                  styleOverride: {
                    ...(ph.styleOverride || {}),
                    ...patch
                  }
                }
            )
          }),
          { autoReplay: false }
        );
      } else {
        updateActiveSlide(
          (s) => ({
            ...s,
            typography: { ...(s.typography || {}), ...patch }
          }),
          { autoReplay: false }
        );
      }
    };

    const onMove = (ev) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;

      if (isCorner) {
        const deltaW = dx * signX * 2;
        const deltaH = dy * signY * 2;
        const ratio = Math.max(
          0.3,
          Math.min(3.0, 1 + (deltaW / boxWpx + deltaH / boxHpx) * 0.5)
        );
        const nextFontSize = Math.max(42, Math.min(220, Math.round(origFontSize * ratio)));
        applyTypographyPatch({ fontSize: nextFontSize });
        setTransformBadge(`${nextFontSize}px`);
      } else if (isHorizontal) {
        const deltaW = dx * signX * 2;
        const nextScaleX = Number(
          Math.max(0.6, Math.min(1.6, origScaleX * (1 + deltaW / boxWpx))).toFixed(2)
        );
        applyTypographyPatch({ scaleX: nextScaleX });
        setTransformBadge(`Lebar ${Math.round(nextScaleX * 100)}%`);
      } else if (isVertical) {
        const deltaH = dy * signY * 2;
        const nextScaleY = Number(
          Math.max(0.6, Math.min(1.6, origScaleY * (1 + deltaH / boxHpx))).toFixed(2)
        );
        applyTypographyPatch({ scaleY: nextScaleY });
        setTransformBadge(`Tinggi ${Math.round(nextScaleY * 100)}%`);
      }
    };

    const onUp = () => {
      setTransformBadge("");
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  function handleResetPosition(e) {
    if (!activeSlide || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const clickX1920 = (e.clientX - rect.left) * (1920 / Math.max(1, rect.width));
    const clickY1080 = (e.clientY - rect.top) * (1080 / Math.max(1, rect.height));
    const targetPhraseIdx = pickPhraseIdxAtPoint(clickX1920, clickY1080);

    updateActiveSlide(
      (s) => ({
        ...s,
        phrases: s.phrases.map((ph, idx) =>
          idx !== targetPhraseIdx
            ? ph
            : {
              ...ph,
              offsetX: 0,
              offsetY: 0,
              styleOverride: { ...(ph.styleOverride || {}), offsetX: 0, offsetY: 0 }
            }
        )
      }),
      { autoReplay: false }
    );
  }

  function getDefaultPushUpAtSec(phrase) {
    const start = Number(phrase?.startTime ?? 0);
    const dur = Math.max(0.2, Number(phrase?.duration ?? 1.2));
    return Number((start + dur * 0.75).toFixed(2));
  }

  function togglePhrasePushJoinPrev(pIdx) {
    if (pIdx <= 0) return;
    updateActiveSlide(
      (s) => {
        const current = s.phrases?.[pIdx];
        if (!current) return s;
        const nextJoin = !current.pushJoinPrev;
        return {
          ...s,
          phrases: s.phrases.map((ph, idx) => {
            if (idx === pIdx) {
              return { ...ph, pushJoinPrev: nextJoin };
            }
            // Ensure the line above has a visible yellow marker immediately when unlinked
            if (idx === pIdx - 1 && !nextJoin && !Number.isFinite(Number(ph.pushUpAtSec))) {
              return { ...ph, pushUpAtSec: getDefaultPushUpAtSec(ph) };
            }
            return ph;
          })
        };
      },
      { autoReplay: false }
    );
  }

  function togglePhraseIndependent(pIdx) {
    updateActiveSlide((s) => ({
      ...s,
      phrases: s.phrases.map((ph, idx) => {
        if (idx !== pIdx) return ph;
        const nextIndep = !ph.independent;
        const liftedOffX = Number(ph.offsetX ?? ph.styleOverride?.offsetX);
        const liftedOffY = Number(ph.offsetY ?? ph.styleOverride?.offsetY);
        return {
          ...ph,
          ...(Number.isFinite(liftedOffX) ? { offsetX: liftedOffX } : {}),
          ...(Number.isFinite(liftedOffY) ? { offsetY: liftedOffY } : {}),
          independent: nextIndep,
          styleOverride: nextIndep ? { ...(ph.styleOverride || {}) } : {}
        };
      })
    }));
    setSelectedPhraseIdx(pIdx);
  }

  function rescalePhraseWords(words, newStart, newDur) {
    const list = words || [];
    if (list.length === 0) return list;
    const step = list.length > 1 ? (newDur * 0.58) / (list.length - 1) : 0;
    const wordAnimDur = Math.max(0.18, Math.min(newDur, list.length === 1 ? newDur : newDur * 0.48));
    return list.map((w, i) => ({
      ...w,
      startTime: Number((newStart + i * step).toFixed(2)),
      duration: Number(wordAnimDur.toFixed(2))
    }));
  }

  function computeEndOfLastLine(phrases) {
    let maxEnd = 1.2;
    for (const p of phrases || []) {
      const end = (p.startTime ?? 0) + (p.duration ?? 1.0);
      if (end > maxEnd) maxEnd = end;
    }
    return Number((maxEnd + 0.3).toFixed(2));
  }

  function handleLineBarPointerDown(e, phraseIdx, dragType) {
    if (!activeSlide) return;
    e.preventDefault();
    e.stopPropagation();
    const phrase = activeSlide.phrases[phraseIdx];
    if (!phrase) return;

    // Pause audio & playhead briefly while dragging; resume cleanly from red playhead on release
    const wasPlaying = isPlayingRef.current;
    if (fullAudioPlayingRef.current) {
      fullAudioPlayingRef.current = false;
      setFullAudioPlaying(false);
    }
    setIsPlaying(false);
    try { audioRef.current?.pause?.(); } catch (_) { }

    setSelectedPhraseIdx(phraseIdx);
    const origPushUpAt = Number.isFinite(Number(phrase.pushUpAtSec))
      ? Number(phrase.pushUpAtSec)
      : dragType === "pushup-marker"
        ? getDefaultPushUpAtSec(phrase)
        : null;
    dragStateRef.current = {
      phraseIdx,
      dragType, // "move" | "resize-left" | "resize-right" | "pushup-marker"
      startX: e.clientX,
      origStart: phrase.startTime ?? 0,
      origDur: phrase.duration ?? 1.2,
      origPushUpAt
    };

    const onMove = (ev) => {
      const st = dragStateRef.current;
      if (!st) return;
      const dx = ev.clientX - st.startX;
      const deltaSec = dx / Math.max(8, pxPerSecRef.current);

      updateActiveSlide(
        (s) => {
          const maxWorkArea = Math.max(1.2, Math.min(30, Number(s.totalDurationSec || 4.5)));
          const nextPhrases = s.phrases.map((ph, idx) => {
            if (idx !== st.phraseIdx) return ph;
            if (st.dragType === "pushup-marker") {
              const basePush = Number.isFinite(st.origPushUpAt)
                ? st.origPushUpAt
                : getDefaultPushUpAtSec(ph);
              const nextPushUpAt = Number(
                Math.max(0.05, Math.min(maxWorkArea, basePush + deltaSec)).toFixed(2)
              );
              return {
                ...ph,
                pushUpAtSec: nextPushUpAt
              };
            }
            if (st.dragType === "move") {
              const nextStart = Number(Math.max(0.05, st.origStart + deltaSec).toFixed(2));
              const shiftedPush =
                Number.isFinite(st.origPushUpAt)
                  ? { pushUpAtSec: Number(Math.max(0.05, Math.min(30, st.origPushUpAt + deltaSec)).toFixed(2)) }
                  : {};
              return {
                ...ph,
                startTime: nextStart,
                ...shiftedPush,
                words: rescalePhraseWords(ph.words, nextStart, ph.duration ?? st.origDur)
              };
            }
            if (st.dragType === "resize-left") {
              const origEnd = st.origStart + st.origDur;
              const nextStart = Number(Math.max(0.05, Math.min(origEnd - 0.25, st.origStart + deltaSec)).toFixed(2));
              const nextDur = Number(Math.max(0.25, origEnd - nextStart).toFixed(2));
              return {
                ...ph,
                startTime: nextStart,
                duration: nextDur,
                words: rescalePhraseWords(ph.words, nextStart, nextDur)
              };
            }
            // resize-right: bar length = 1x animation duration
            const nextDur = Number(Math.max(0.25, Math.min(30, st.origDur + deltaSec)).toFixed(2));
            return {
              ...ph,
              duration: nextDur,
              words: rescalePhraseWords(ph.words, ph.startTime ?? st.origStart, nextDur)
            };
          });
          // Keep user's chosen Work Area duration; only expand if a bar is pushed past it (up to 30s)
          const minNeeded = computeEndOfLastLine(nextPhrases);
          const nextTotalDur = Math.min(30, Math.max(Number(s.totalDurationSec || 4.5), minNeeded));
          return { ...s, phrases: nextPhrases, totalDurationSec: nextTotalDur };
        },
        { autoReplay: false }
      );
    };

    const onUp = () => {
      dragStateRef.current = null;
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      const curSong = songsRef.current.find((s) => s.songId === activeSongIdRef.current);
      const curIdx = activeSlideIdxRef.current;
      const curSlide = curSong?.slides?.[curIdx];
      if (curSong?.audioUrl && curSlide) {
        const realigned = realignNextSlideAfterPrevEnd(curSong, curIdx);
        if (realigned) {
          const nextSlides = curSong.slides.map((s, idx) =>
            idx === realigned.nextIdx ? realigned.updatedNext : s
          );
          persistSong({ ...curSong, slides: nextSlides }, { immediate: true });
        }
      }
      // Do NOT reset red playhead to 0; keep exact position and resume if previously playing
      if (wasPlaying) {
        const maxDur = Math.max(1.2, Number(curSlide?.totalDurationSec || 4.5));
        if (currentTimeRef.current < maxDur - 0.05) {
          setIsPlaying(true);
        }
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  async function handleImportFromProPresenter() {
    try {
      const pres = await fetchActivePresentationFromProPresenter();
      if (!pres.slides.length) {
        notify("Presentasi aktif di ProPresenter tidak memiliki slide teks.");
        return;
      }

      const existing = songsRef.current.find(
        (s) =>
          (pres.presentationUuid && s.presentationUuid === pres.presentationUuid) ||
          s.title.toLowerCase() === pres.title.toLowerCase()
      );

      if (existing) {
        const wasActiveSong = existing.songId === activeSongIdRef.current;
        const prevActiveIdx = activeSlideIdxRef.current;
        const syncRes = syncSlidesFromProPresenter(existing, pres.slides);
        const updated = {
          ...existing,
          presentationUuid: pres.presentationUuid || existing.presentationUuid || "",
          title: pres.title,
          slides: syncRes.slides
        };
        await persistSong(updated, { immediate: true });
        setActiveSongId(updated.songId);
        if (wasActiveSong) {
          const remappedIdx = Array.isArray(syncRes.matchedPrevIndices)
            ? syncRes.matchedPrevIndices.indexOf(prevActiveIdx)
            : -1;
          const nextActiveIdx =
            remappedIdx >= 0
              ? remappedIdx
              : Math.min(prevActiveIdx, Math.max(0, syncRes.slides.length - 1));
          setActiveSlideIdx(nextActiveIdx);
          setSelectedPhraseIdx((prevSel) => {
            if (remappedIdx < 0 || prevSel === null) return null;
            const phraseCount = syncRes.slides[nextActiveIdx]?.phrases?.length || 0;
            return prevSel < phraseCount ? prevSel : null;
          });
        } else {
          setActiveSlideIdx((prev) => Math.min(prev, Math.max(0, syncRes.slides.length - 1)));
        }
        notify(
          `Sinkronisasi "${pres.title}" selesai (${syncRes.updatedCount} diperbarui, ${syncRes.unchangedCount} tetap utuh).`,
          "success"
        );
        return;
      }

      const defaultPack = "worship-cinema-glow";
      const generatedSlides = generateSongChoreography(pres.slides, defaultPack);
      const newSong = {
        songId: pres.presentationUuid || `song-${Date.now()}`,
        presentationUuid: pres.presentationUuid,
        title: pres.title,
        stylePackId: defaultPack,
        bpm: 80,
        slides: generatedSlides
      };
      await persistSong(newSong);
      setActiveSongId(newSong.songId);
      setActiveSlideIdx(0);
      seekTo(0);
      setIsPlaying(true);
      notify(`Lagu "${pres.title}" terdaftar & otomatis di-generate (${generatedSlides.length} slide)!`);
    } catch (err) {
      notify(err?.message || "Gagal mengambil lagu dari ProPresenter.", "error");
    }
  }

  async function handleRefreshActiveSongFromProPresenter() {
    if (!activeSong || renderBusy) return;
    const targetSongId = activeSong.songId;
    const prevActiveIdx = activeSlideIdxRef.current;
    try {
      const pres = await fetchActivePresentationFromProPresenter();
      if (!pres.slides.length) {
        notify("Presentasi aktif di ProPresenter tidak memiliki slide teks.", "error");
        return;
      }

      const latestSong = songsRef.current.find((s) => s.songId === targetSongId) || activeSong;
      const sameUuid =
        pres.presentationUuid &&
        latestSong.presentationUuid &&
        pres.presentationUuid === latestSong.presentationUuid;
      const sameTitle =
        String(pres.title || "").trim().toLowerCase() ===
        String(latestSong.title || "").trim().toLowerCase();

      if (!sameUuid && !sameTitle) {
        notify(
          `Lagu aktif di ProPresenter ("${pres.title}") berbeda dengan "${latestSong.title}". Buka lagu yang sama di ProPresenter lalu klik Refresh.`,
          "error"
        );
        return;
      }

      const syncRes = syncSlidesFromProPresenter(latestSong, pres.slides);
      const updated = {
        ...latestSong,
        presentationUuid: pres.presentationUuid || latestSong.presentationUuid || "",
        title: pres.title || latestSong.title,
        slides: syncRes.slides
      };

      await persistSong(updated, { immediate: true });
      const remappedIdx = Array.isArray(syncRes.matchedPrevIndices)
        ? syncRes.matchedPrevIndices.indexOf(prevActiveIdx)
        : -1;
      const nextActiveIdx =
        remappedIdx >= 0
          ? remappedIdx
          : Math.min(prevActiveIdx, Math.max(0, syncRes.slides.length - 1));
      setActiveSlideIdx(nextActiveIdx);
      setSelectedPhraseIdx((prevSel) => {
        if (remappedIdx < 0 || prevSel === null) return null;
        const phraseCount = syncRes.slides[nextActiveIdx]?.phrases?.length || 0;
        return prevSel < phraseCount ? prevSel : null;
      });

      const shiftedCount = (syncRes.matchedPrevIndices || []).filter(
        (oldIdx, newIdx) => oldIdx >= 0 && oldIdx !== newIdx
      ).length;

      if (
        syncRes.updatedCount === 0 &&
        syncRes.addedCount === 0 &&
        syncRes.removedCount === 0 &&
        shiftedCount === 0
      ) {
        notify("Slide sudah sinkron dengan ProPresenter (tidak ada perubahan).", "info");
      } else {
        const parts = [];
        if (syncRes.updatedCount > 0) parts.push(`${syncRes.updatedCount} diperbarui`);
        if (syncRes.addedCount > 0) parts.push(`${syncRes.addedCount} ditambah`);
        if (syncRes.removedCount > 0) parts.push(`${syncRes.removedCount} dihapus`);
        if (shiftedCount > 0) parts.push(`${shiftedCount} bergeser`);
        if (syncRes.unchangedCount > 0) parts.push(`${syncRes.unchangedCount} tetap utuh`);
        notify(`↻ Refresh selesai: ${parts.join(", ")}.`, "success");
      }
    } catch (err) {
      notify(err?.message || "Gagal menyegarkan slide dari ProPresenter.", "error");
    }
  }

  async function handleCreateDemoSong() {
    const packId = "worship-cinema-glow";
    const generatedSlides = generateSongChoreography(DEMO_SLIDES, packId);
    const newSong = {
      songId: `demo-${Date.now()}`,
      presentationUuid: "",
      title: `Demo Ibadah (${new Date().toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })})`,
      stylePackId: packId,
      bpm: 80,
      slides: generatedSlides
    };
    await persistSong(newSong);
    setActiveSongId(newSong.songId);
    setActiveSlideIdx(0);
    seekTo(0);
    setIsPlaying(true);
    notify("Lagu demo dibuat! Silakan coba ganti Style Pack, Re-roll, atau atur properti di panel kanan.");
  }

  async function handleDeleteSong(songId) {
    if (!api) {
      setSongs((prev) => prev.filter((s) => s.songId !== songId));
      return;
    }
    await api.deleteSong(songId);
    setSongs((prev) => {
      const next = prev.filter((s) => s.songId !== songId);
      if (activeSongId === songId) {
        setActiveSongId(next[0]?.songId || "");
        setActiveSlideIdx(0);
      }
      return next;
    });
    notify("Lagu & seluruh file render lamanya berhasil dihapus bersih.");
  }

  function handleApplyPackToActiveSlide(packId) {
    if (!activeSong || !activeSlide) return;
    undoForceNextRef.current = true;
    updateActiveSlide((s) =>
      applyStylePackToSlide(s, packId, { bpm: activeSong.bpm || 80 })
    );
    seekTo(0);
    setIsPlaying(true);
  }

  async function handleApplyActiveSlideSettings({
    targetIndices = null,
    includeTimeline = applyIncludeTimeline,
    scopeLabel = ""
  } = {}) {
    const curSongId = activeSongIdRef.current;
    const curSlideIdx = activeSlideIdxRef.current;
    const currentSong = songsRef.current.find((s) => s.songId === curSongId);
    const sourceSlide = currentSong?.slides?.[curSlideIdx];
    if (!currentSong || !sourceSlide || (currentSong.slides?.length || 0) <= 1) return;

    const targetSet = Array.isArray(targetIndices)
      ? new Set(targetIndices.filter((i) => Number.isInteger(i) && i >= 0 && i < currentSong.slides.length && i !== curSlideIdx))
      : new Set(currentSong.slides.map((_, idx) => idx).filter((idx) => idx !== curSlideIdx));

    if (targetSet.size === 0) {
      notify("Tidak ada slide tujuan yang cocok untuk diterapkan.");
      return;
    }

    undoForceNextRef.current = true;
    const nextSlides = currentSong.slides.map((s, idx) => {
      if (!targetSet.has(idx)) return s;
      const modeMatchedTarget =
        sourceSlide.phraseMode && s.phraseMode !== sourceSlide.phraseMode
          ? switchSlidePhraseMode(s, sourceSlide.phraseMode).slide
          : s;
      return applySlideSettingsToTarget(sourceSlide, modeMatchedTarget, { includeTimeline });
    });

    await persistSong({ ...currentSong, slides: nextSlides }, { immediate: true });
    setApplyModalOpen(false);
    const timelineNote = includeTimeline ? " (+ durasi & timebar)" : "";
    notify(
      scopeLabel
        ? `Slide #${curSlideIdx + 1} diterapkan ke ${scopeLabel}${timelineNote}!`
        : `Pengaturan Slide #${curSlideIdx + 1} diterapkan ke ${targetSet.size} slide${timelineNote}!`
    );
  }

  function handleApplyActiveSlideSettingsToAll() {
    return handleApplyActiveSlideSettings({
      targetIndices: null,
      includeTimeline: applyIncludeTimeline,
      scopeLabel: `semua ${(activeSong?.slides?.length || 1) - 1} slide lain`
    });
  }

  function openApplyTargetModal() {
    const verseMatch = findMatchingVersePositionSlides(activeSong?.slides || [], activeSlideIdx);
    setApplySelectedIndices(verseMatch.targetIndices);
    setApplyModalOpen(true);
  }

  function handleResetSlide() {
    if (!activeSlide) return;
    setSelectedPhraseIdx(null);
    undoForceNextRef.current = true;
    updateActiveSlide((s) => {
      const fresh = generateSlideChoreography(
        {
          slideId: s.slideId,
          slideUuid: s.slideUuid,
          index: s.index,
          groupName: s.groupName,
          label: s.label,
          text: s.text
        },
        s.stylePackId || activeSong?.stylePackId || "worship-cinema-glow",
        {
          bpm: activeSong?.bpm || 80,
          phraseMode: s.phraseMode,
          allowVariation: false
        }
      );
      return { ...fresh, audioStartSec: s.audioStartSec, renderState: s.renderState };
    });
    seekTo(0);
    setIsPlaying(true);
    notify("Pengaturan slide dikembalikan ke setelan awal.");
  }

  function buildRerolledAnimAndEffects(currentSlide, excludeEntrance = "") {
    const pickRandom = (arr, excludeVal = null) => {
      const pool = excludeVal ? arr.filter((x) => x !== excludeVal) : arr;
      const src = pool.length > 0 ? pool : arr;
      return src[Math.floor(Math.random() * src.length)];
    };

    const entranceIds = ENTRANCE_TYPES.map((e) => e.id);
    const easingIds = EASING_TYPES.map((e) => e.id);
    const idleIds = IDLE_TYPES.map((i) => i.id).filter((id) => id !== "beat-pulse");
    const unitPool = ["word", "word", "char", "line"];

    const nextEntrance = pickRandom(
      entranceIds,
      excludeEntrance || currentSlide?.animation?.entranceType || ""
    );
    const nextEasing = pickRandom(easingIds, currentSlide?.animation?.easing || "");
    const nextUnit = pickRandom(unitPool);
    const nextIdleType = pickRandom(idleIds, currentSlide?.idle?.type || "");

    // Curated visual effect combos so every re-roll looks genuinely distinct & polished
    const effectPresets = [
      { glowIntensity: 13, rgbSplit: 2.5, turbulenceAmount: 0, motionBlur: 0.3, sheenIntensity: 0.35, echoCount: 0, lightRays: 0, accentSparks: 0 },
      { glowIntensity: 7, rgbSplit: 5.5, turbulenceAmount: 0, motionBlur: 0.45, sheenIntensity: 0, echoCount: 3, lightRays: 0, accentSparks: 0.4 },
      { glowIntensity: 17, rgbSplit: 1.5, turbulenceAmount: 0, motionBlur: 0.2, sheenIntensity: 0.6, echoCount: 0, lightRays: 0, accentSparks: 0.35 },
      { glowIntensity: 5, rgbSplit: 0, turbulenceAmount: 14, motionBlur: 0.35, sheenIntensity: 0.25, echoCount: 0, lightRays: 0, accentSparks: 0 },
      { glowIntensity: 10, rgbSplit: 4.0, turbulenceAmount: 0, motionBlur: 0.5, sheenIntensity: 0.5, echoCount: 0, lightRays: 0, accentSparks: 0.55 },
      { glowIntensity: 3, rgbSplit: 0, turbulenceAmount: 0, motionBlur: 0.15, sheenIntensity: 0.7, echoCount: 0, lightRays: 0, accentSparks: 0 },
      { glowIntensity: 14, rgbSplit: 3.0, turbulenceAmount: 8, motionBlur: 0.4, sheenIntensity: 0, echoCount: 3, lightRays: 0, accentSparks: 0.25 }
    ];
    const pickedFx = pickRandom(effectPresets);

    return {
      animation: {
        ...(currentSlide?.animation || {}),
        entranceType: nextEntrance,
        easing: nextEasing,
        unit: nextUnit
      },
      effects: {
        ...(currentSlide?.effects || {}),
        ...pickedFx
      },
      idle: {
        type: nextIdleType,
        intensity: nextIdleType === "none" ? 0 : Number((0.25 + Math.random() * 0.25).toFixed(2))
      }
    };
  }

  function handleRerollSlide() {
    if (!activeSlide) return;
    undoForceNextRef.current = true;
    updateActiveSlide((s) => {
      const rolled = buildRerolledAnimAndEffects(s, s.animation?.entranceType);
      return {
        ...s,
        ...rolled,
        seed: Math.floor(Math.random() * 999999),
        // Clear per-line animation/effect overrides so the new re-roll is immediately visible
        phrases: (s.phrases || []).map((ph) =>
          ph.independent && ph.styleOverride
            ? {
              ...ph,
              styleOverride: {
                ...ph.styleOverride,
                entranceType: rolled.animation.entranceType,
                easing: rolled.animation.easing,
                unit: rolled.animation.unit
              }
            }
            : ph
        )
      };
    });
    seekTo(0);
    setIsPlaying(true);
  }

  function handleRerollSong() {
    if (!activeSong) return;
    undoForceNextRef.current = true;
    let lastEntrance = "";
    const rerolledSlides = (activeSong.slides || []).map((s) => {
      const rolled = buildRerolledAnimAndEffects(s, lastEntrance || s.animation?.entranceType);
      lastEntrance = rolled.animation.entranceType;
      return {
        ...s,
        ...rolled,
        seed: Math.floor(Math.random() * 999999),
        phrases: (s.phrases || []).map((ph) =>
          ph.independent && ph.styleOverride
            ? {
              ...ph,
              styleOverride: {
                ...ph.styleOverride,
                entranceType: rolled.animation.entranceType,
                easing: rolled.animation.easing,
                unit: rolled.animation.unit
              }
            }
            : ph
        ),
        renderState: {
          ...s.renderState,
          status: s.renderState?.status === "rendered" ? "stale" : s.renderState?.status || "draft"
        }
      };
    });
    persistSong({ ...activeSong, slides: rerolledSlides }, { immediate: true });
    seekTo(0);
    setIsPlaying(true);
    notify("Semua slide di-roll ulang dengan animasi & efek baru!", "success");
  }

  function openMultiExportModal() {
    const initialIds = activeSong?.songId
      ? [activeSong.songId]
      : songs.slice(0, 1).map((s) => s.songId);
    setExportSelectedIds(initialIds);
    setExportPackName("Paket_Ibadah");
    setExportModalOpen(true);
  }

  async function handleExportPack({ all = false, customSongIds = null, customPackName = "" } = {}) {
    if (!api?.exportPack) return;
    const songIds = Array.isArray(customSongIds)
      ? customSongIds.filter(Boolean)
      : all
        ? songs.map((s) => s.songId)
        : activeSong
          ? [activeSong.songId]
          : [];
    if (songIds.length === 0) {
      notify("Pilih minimal 1 lagu untuk di-export.");
      return;
    }
    const packName =
      String(customPackName || "").trim() ||
      (songIds.length === 1
        ? songs.find((s) => s.songId === songIds[0])?.title || activeSong?.title || "Lagu"
        : `Paket_Ibadah_${songIds.length}_Lagu`);
    try {
      const res = await api.exportPack({ songIds, packName });
      if (res?.canceled) return;
      if (!res?.ok) {
        notify(res?.error || "Gagal meng-export paket lagu.");
        return;
      }
      setExportModalOpen(false);
      notify(
        `📦 Paket tersimpan (${res.songCount} lagu, ${res.slideCount} slide)! Tinggal drag & drop file .lyricpack ini ke laptop lain.`
      );
    } catch (err) {
      notify(err?.message || "Gagal meng-export paket lagu.");
    }
  }

  async function handleImportPack() {
    if (!api?.importPackDialog) return;
    try {
      const res = await api.importPackDialog();
      if (res?.canceled) return;
      if (!res?.ok) {
        notify(res?.error || "Gagal meng-import paket lagu.");
        return;
      }
      const list = await api.listSongs();
      setSongs(Array.isArray(list) ? list : []);
      const firstId = res.songs?.[0]?.songId;
      if (firstId) {
        setActiveSongId(firstId);
        setActiveSlideIdx(0);
      }
      notify(
        `📥 Berhasil import ${res.importedCount} lagu (${res.totalSlides} slide)! Nyalakan tombol Motion di layar utama untuk langsung tampil.`
      );
    } catch (err) {
      notify(err?.message || "Gagal meng-import paket lagu.");
    }
  }

  async function handleRenderSlides({ onlyCurrent = false, includeMov = true, onlyPending = false } = {}) {
    if (!activeSong || renderBusy) return;
    const targetSongId = activeSong.songId;
    const targetSongTitle = activeSong.title;

    const indices = onlyCurrent
      ? [activeSlideIdx]
      : onlyPending
      ? activeSong.slides
          .map((slide, idx) => (isSlidePendingWebmSave(slide) ? idx : -1))
          .filter((idx) => idx >= 0)
      : activeSong.slides.map((_, idx) => idx);

    const skippedCount = onlyPending ? activeSong.slides.length - indices.length : 0;

    if (onlyPending && indices.length === 0) {
      if (hasUnsavedChanges) {
        await persistSong(activeSong, { immediate: true });
        setHasUnsavedChanges(false);
      }
      notify("Semua slide sudah tersimpan (0 perlu di-render ulang).");
      return;
    }

    // Preferred path: non-blocking background render queue inside hidden worker BrowserWindow
    if (api?.enqueueRenderJobs) {
      await persistSong(activeSong, { immediate: true });
      setHasUnsavedChanges(false);
      const jobs = indices.map((idx) => {
        const slide = activeSong.slides[idx];
        return {
          songId: targetSongId,
          songTitle: targetSongTitle,
          slideId: slide.slideId,
          slideSpec: slide,
          movFileBaseName: formatSlideMovFileBaseName(slide, activeSong.slides, idx),
          previousMovPath: slide.renderState?.movPath || "",
          specHash: computeSlideSpecHash(slide),
          width: 1920,
          height: 1080,
          fps: slide.fps || 30,
          renderWebm: true,
          renderMov: includeMov,
          movCodec
        };
      });
      await api.enqueueRenderJobs(jobs);
      notify(
        includeMov
          ? `⏳ ${jobs.length} slide (.MOV) masuk antrian render background — tetap bisa edit lagu lain!`
          : `⏳ Menyimpan ${jobs.length} slide di background` +
            (skippedCount > 0 ? ` (${skippedCount} sudah up-to-date)` : "") +
            ` — tetap bisa edit lagu lain!`
      );
      return;
    }

    setRenderBusy(true);
    const ac = new AbortController();
    renderAbortRef.current = ac;

    let updatedSlides = [...activeSong.slides];
    const renderedIndices = new Set();
    let renderedCount = 0;
    let cleanedCount = 0;
    let lastMovPath = "";

    try {
      for (let i = 0; i < indices.length; i++) {
        const idx = indices[i];
        const slide = updatedSlides[idx];
        const movFileBaseName = formatSlideMovFileBaseName(slide, updatedSlides, idx);

        setRenderProgress({
          label: includeMov
            ? `Rendering ${movFileBaseName}.mov (${i + 1}/${indices.length})...`
            : `Menyimpan lagu: ${movFileBaseName} (${i + 1}/${indices.length})...`,
          percent: 0
        });

        const res = await renderSlideToVideo({
          songId: targetSongId,
          songTitle: targetSongTitle,
          slideSpec: slide,
          movFileBaseName,
          previousMovPath: slide.renderState?.movPath || "",
          width: 1920,
          height: 1080,
          fps: slide.fps || 30,
          renderWebm: true,
          renderMov: includeMov,
          movCodec,
          signal: ac.signal,
          onProgress: (p) => {
            setRenderProgress({
              label: includeMov
                ? `Rendering ${movFileBaseName}.mov (${p.frame}/${p.totalFrames} frame)`
                : `Menyimpan lagu: ${movFileBaseName} (${p.frame}/${p.totalFrames} frame)`,
              percent: p.percent
            });
          }
        });

        if (!res.ok) {
          notify(res.error || "Render berhenti.");
          break;
        }

        renderedCount++;
        renderedIndices.add(idx);
        cleanedCount += res.cleanedOldFiles || 0;
        if (res.movPath) lastMovPath = res.movPath;
        const finishedRenderState = {
          status: "rendered",
          webmPath: res.webmPath,
          movPath: res.movPath || slide.renderState?.movPath || "",
          renderedSpecHash: res.specHash,
          renderedAt: Date.now(),
          error: ""
        };
        updatedSlides[idx] = {
          ...slide,
          renderState: finishedRenderState
        };
        // Immediately reflect WEBM / MOV badge in the left Slide list as each slide finishes
        // (guard against user editing this exact slide while it was rendering)
        setSongs((prev) =>
          prev.map((song) =>
            song.songId !== targetSongId
              ? song
              : {
                  ...song,
                  slides: song.slides.map((s, sIdx) => {
                    if (sIdx !== idx) return s;
                    const stillMatches =
                      !finishedRenderState.renderedSpecHash ||
                      computeSlideSpecHash(s) === finishedRenderState.renderedSpecHash;
                    return {
                      ...s,
                      renderState: stillMatches
                        ? finishedRenderState
                        : { ...finishedRenderState, status: "stale" }
                    };
                  })
                }
          )
        );
      }

      // Only persist if the song still exists (do not resurrect deleted songs!)
      const latestSong = songsRef.current.find((s) => s.songId === targetSongId);
      if (latestSong && renderedCount > 0) {
        const mergedSlides = latestSong.slides.map((s, idx) => {
          if (!renderedIndices.has(idx)) return s;
          const finished = updatedSlides[idx]?.renderState;
          if (!finished) return s;
          const stillMatches =
            !finished.renderedSpecHash ||
            computeSlideSpecHash(s) === finished.renderedSpecHash;
          return {
            ...s,
            renderState: stillMatches ? finished : { ...finished, status: "stale" }
          };
        });
        await persistSong({ ...latestSong, slides: mergedSlides }, { immediate: true });
      }
      if (renderedCount > 0) {
        if (!includeMov) {
          notify(
            `✅ Simpan Lagu selesai! ${renderedCount} slide diperbarui` +
            (skippedCount > 0 ? ` (${skippedCount} slide sudah up-to-date)` : "") +
            ` di cache live (.webm).`
          );
        } else {
          const outHint = lastMovPath ? lastMovPath.replace(/[\\/][^\\/]+$/, "") : `Lagu/${targetSongTitle}`;
          notify(
            `Selesai render ${renderedCount} slide (.MOV Alpha) ke ${outHint}!` +
            (cleanedCount > 0 ? ` (${cleanedCount} file lama dihapus)` : "")
          );
        }
      }
    } finally {
      setRenderBusy(false);
      setRenderProgress(null);
      renderAbortRef.current = null;
    }
  }

  async function handleDownloadWhisperModel() {
    if (!api?.downloadWhisperModel || whisperDownloadPct !== null) return;
    setWhisperDownloadPct(0);
    notify("Mengunduh model Whisper lokal (~57 MB, sekali saja)...");
    try {
      const res = await api.downloadWhisperModel();
      if (res?.ok) {
        const st = await api.getWhisperStatus();
        setWhisperStatus(st);
        notify("Model Whisper berhasil diunduh! Siap sinkronisasi audio otomatis.");
      } else {
        notify(res?.error || "Gagal mengunduh model Whisper.");
      }
    } catch (err) {
      notify(err?.message || "Gagal mengunduh model Whisper.");
    } finally {
      setWhisperDownloadPct(null);
    }
  }

  async function runAudioWhisperSync(audioPath) {
    if (!api || !activeSong || !audioPath || audioBusy) return;
    const targetSongId = activeSong.songId;
    setAudioBusy(true);
    setWhisperAnalyzeProgress({
      phase: "extract",
      percent: 5,
      label: "Memulai analisis audio..."
    });
    let succeeded = false;
    try {
      // Build compact offline vocabulary prompt & detect language from registered slide lyrics
      const lyricsPrompt = (activeSong.slides || [])
        .map((s) => String(s?.text || "").replace(/\s+/g, " ").trim())
        .filter(Boolean)
        .join(", ")
        .slice(0, 220);
      const language = detectLyricsLanguage(activeSong.slides || []);
      const res = await api.analyzeAudio(audioPath, { prompt: lyricsPrompt, language });
      if (!res?.ok) {
        notify(res?.error || "Gagal menganalisis file audio.");
        return;
      }
      const latestSong = songsRef.current.find((s) => s.songId === targetSongId);
      if (!latestSong) return;
      const alignedSlides = alignWhisperToSlides(
        latestSong.slides,
        res.whisperWords || [],
        res.bpm || 80
      );
      const savedSong = await persistSong(
        {
          ...latestSong,
          bpm: res.bpm,
          audioPath: res.audioPath || audioPath,
          audioUrl: res.audioUrl || "",
          audioFileName: String(res.audioPath || audioPath).split(/[\\/]/).pop() || "Audio",
          audioDurationSec: Number(res.durationSec || 0),
          audioAnalysisMode: res.mode || "bpm-onset",
          whisperWords: Array.isArray(res.whisperWords) ? res.whisperWords : [],
          slides: alignedSlides
        },
        { immediate: true }
      );
      succeeded = true;
      setWhisperAnalyzeProgress({
        phase: "done",
        percent: 100,
        label: "Selesai! Memutar audio slide..."
      });
      setAudioMuted(false);
      currentTimeRef.current = 0;
      setIsPlaying(true);
      // Immediately start synced audio playback for the active slide
      const curIdx = activeSlideIdxRef.current;
      const startOffset = Math.max(0, Number(alignedSlides[curIdx]?.audioStartSec || 0));
      const nextAudioUrl = savedSong?.audioUrl || res.audioUrl || "";
      if (audioRef.current && nextAudioUrl) {
        try {
          if (audioRef.current.src !== nextAudioUrl) {
            audioRef.current.src = nextAudioUrl;
            audioRef.current.load();
          }
          audioRef.current.muted = false;
          const tryPlay = () => {
            try {
              audioRef.current.currentTime = startOffset;
              const p = audioRef.current.play();
              if (p && typeof p.catch === "function") p.catch(() => { });
            } catch (_) { }
          };
          if (audioRef.current.readyState >= 1) {
            tryPlay();
          } else {
            audioRef.current.addEventListener("loadedmetadata", tryPlay, { once: true });
          }
        } catch (_) { }
      }
      const matchedSlidesCount = alignedSlides.filter((s) => s.whisperMatched).length;
      notify(
        res.mode === "whisper-local"
          ? matchedSlidesCount > 0
            ? `Whisper cocok pada ${matchedSlidesCount}/${alignedSlides.length} slide · ${res.bpm} BPM (${res.whisperWords.length} kata terdeteksi).`
            : `Whisper selesai (${res.whisperWords.length} kata), tapi lirik nyanyian belum cocok otomatis. Gunakan 📍 Set di panel Audio Lagu.`
          : `BPM terdeteksi: ${res.bpm} BPM (${res.onsetCount} ketukan). Timeline otomatis disesuaikan!` +
          (res.whisperWarning ? ` (Info: fallback BPM aktif)` : "")
      );
    } catch (err) {
      notify(err?.message || "Gagal menganalisis file audio.");
    } finally {
      setAudioBusy(false);
      if (succeeded) {
        setTimeout(() => setWhisperAnalyzeProgress(null), 1100);
      } else {
        setWhisperAnalyzeProgress(null);
      }
    }
  }

  async function handleAudioWhisperSync() {
    if (!api || !activeSong) return;
    const pick = await api.selectAudioFile();
    if (pick?.canceled || !pick?.path) return;
    await runAudioWhisperSync(pick.path);
  }

  async function handleReanalyzeSongAudio() {
    if (!activeSong?.audioPath || audioBusy || renderBusy) return;
    await runAudioWhisperSync(activeSong.audioPath);
  }

  async function handleRemoveSongAudio() {
    if (!activeSong) return;
    setFullAudioPlaying(false);
    setFullAudioTime(0);
    setFullAudioDuration(0);
    try {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.removeAttribute("src");
        audioRef.current.load();
      }
    } catch (_) { }
    const cleanedSlides = (activeSong.slides || []).map((s) => {
      const next = { ...s };
      delete next.audioStartSec;
      delete next.audioStartManual;
      return next;
    });
    await persistSong(
      {
        ...activeSong,
        audioPath: "",
        audioUrl: "",
        audioFileName: "",
        audioDurationSec: 0,
        audioAnalysisMode: "",
        whisperWords: [],
        slides: cleanedSlides
      },
      { immediate: true }
    );
    notify("Audio lagu berhasil dihapus dari proyek ini.");
  }

  function handleToggleFullAudio() {
    const el = audioRef.current;
    if (!el || !activeSong?.audioUrl) return;
    if (fullAudioPlayingRef.current) {
      const pausedAt =
        el.readyState >= 1 && Number.isFinite(el.currentTime)
          ? el.currentTime
          : fullAudioTimeRef.current;
      fullAudioPlayingRef.current = false;
      fullAudioTimeRef.current = pausedAt;
      setFullAudioTime(pausedAt);
      setFullAudioPlaying(false);
      try { el.pause(); } catch (_) { }
      return;
    }
    fullAudioPlayingRef.current = true;
    setFullAudioPlaying(true);
    setIsPlaying(false);
    setAudioMuted(false);
    try {
      el.muted = false;
      const resumeAt = Math.max(0, fullAudioTimeRef.current || 0);
      if (el.readyState >= 1) {
        const dur = el.duration || fullAudioDuration || 0;
        if (dur > 0 && resumeAt >= dur - 0.1) {
          el.currentTime = 0;
          fullAudioTimeRef.current = 0;
          setFullAudioTime(0);
        } else if (Math.abs((el.currentTime || 0) - resumeAt) > 0.08) {
          el.currentTime = resumeAt;
        }
      }
      const p = el.play();
      if (p && typeof p.catch === "function") p.catch(() => { });
    } catch (_) { }
  }

  function handleSeekFullAudio(nextSec) {
    const clamped = Math.max(0, Number(nextSec) || 0);
    const wasPlaying = fullAudioPlayingRef.current || isPlaying;
    fullAudioTimeRef.current = clamped;
    setFullAudioTime(clamped);

    if (wasPlaying) {
      // Switch smoothly into continuous full-song playback from the scrubbed point (never restart from 0!)
      fullAudioPlayingRef.current = true;
      setFullAudioPlaying(true);
      if (isPlaying) setIsPlaying(false);
    }

    const el = audioRef.current;
    if (el && activeSong?.audioUrl) {
      try {
        if (el.readyState >= 1) {
          el.currentTime = clamped;
        }
        if (wasPlaying) {
          el.muted = false;
          const p = el.play();
          if (p && typeof p.catch === "function") p.catch(() => { });
        }
      } catch (_) { }
    }
  }

  function handleSongTrackPointerDown(e, totalAudioDur) {
    if (!e.currentTarget || !totalAudioDur) return;
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const applyX = (clientX) => {
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
      handleSeekFullAudio(Number((ratio * totalAudioDur).toFixed(2)));
    };
    applyX(e.clientX);
    const onMove = (ev) => applyX(ev.clientX);
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  // Rule: Next slide (Slide N+1) MUST start at or after the end pin of Slide N.
  // If Slide N+1 is before Slide N's end pin, immediately re-analyze ONLY Slide N+1 starting from Slide N's end pin.
  // Slide N+2 and beyond are NOT touched so already-aligned later slides never shift.
  function realignNextSlideAfterPrevEnd(song, prevSlideIdx, overrideSlides = null) {
    const slidesArr = overrideSlides || song?.slides;
    if (!song || !Array.isArray(slidesArr)) return null;
    const prevSlide = slidesArr[prevSlideIdx];
    const nextIdx = prevSlideIdx + 1;
    const nextSlide = slidesArr[nextIdx];
    if (!prevSlide || !nextSlide || nextSlide.audioStartManual) return null;

    const prevStart = Number(prevSlide.audioStartSec);
    if (!Number.isFinite(prevStart)) return null;
    const audioDur = Number(song.audioDurationSec || 0);
    const prevEnd = getSlideAudioEndSec(prevSlide, audioDur > 0 ? audioDur : Infinity);
    const nextStart = Number(nextSlide.audioStartSec ?? 0);
    if (nextStart >= prevEnd - 0.05) return null;

    const slideAfterNext = slidesArr[prevSlideIdx + 2];
    const maxNextEnd =
      slideAfterNext && Number(slideAfterNext.audioStartSec ?? 0) > prevEnd + 1.2
        ? Number(slideAfterNext.audioStartSec)
        : null;

    const updatedNext = realignSingleSlideAfterTime(
      nextSlide,
      song.whisperWords || [],
      prevEnd,
      song.bpm || 80,
      maxNextEnd,
      prevEnd
    );
    return { nextIdx, updatedNext };
  }

  function handleSetSlideAudioStart(targetSec) {
    const curSongId = activeSongIdRef.current;
    const curSlideIdx = activeSlideIdxRef.current;
    const currentSong = songsRef.current.find((s) => s.songId === curSongId);
    const curSlide = currentSong?.slides?.[curSlideIdx];
    if (!currentSong || !curSlide) return;

    const clamped = Number(Math.max(0, Number(targetSec) || 0).toFixed(2));
    setFullAudioPlaying(false);

    const nextSlides = currentSong.slides.map((s) => s);
    nextSlides[curSlideIdx] = {
      ...curSlide,
      audioStartSec: clamped,
      audioStartManual: true
    };

    fullAudioPlayingRef.current = false;
    setFullAudioPlaying(false);
    persistSong({ ...currentSong, slides: nextSlides }, { immediate: true });
    currentTimeRef.current = 0;
    setIsPlaying(true);
    notify(`Awal audio Slide #${curSlideIdx + 1} diatur ke ${formatMmSs(clamped, true)}.`);
  }

  function handleNudgeSlideAudioStart(deltaSec) {
    if (!activeSlide) return;
    const cur = Math.max(0, Number(activeSlide.audioStartSec || 0));
    handleSetSlideAudioStart(Math.max(0, cur + deltaSec));
  }

  function handleStudioDragOver(e) {
    if (!e.dataTransfer?.types?.includes("Files")) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "copy";
    if (!isDraggingAudio) setIsDraggingAudio(true);
  }

  function handleStudioDragLeave(e) {
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget)) return;
    setIsDraggingAudio(false);
  }

  async function handleStudioDrop(e) {
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingAudio(false);
    const files = Array.from(e.dataTransfer?.files || []);
    if (files.length === 0) return;

    // 1. Support dragging & dropping .lyricpack (or motion-pack .json) files directly into Motion Studio
    const packFiles = files.filter((f) => {
      const n = String(f.name || "").toLowerCase();
      return n.endsWith(".lyricpack") || n.endsWith(".json");
    });

    if (packFiles.length > 0) {
      if (!api?.importPackJson) {
        notify("Import paket lagu (.lyricpack) hanya tersedia di aplikasi desktop.");
        return;
      }
      let totalSongs = 0;
      let totalSlides = 0;
      let firstImportedId = null;
      for (const pf of packFiles) {
        try {
          const text = await pf.text();
          const res = await api.importPackJson(text);
          if (res?.ok) {
            totalSongs += res.importedCount || 0;
            totalSlides += res.totalSlides || 0;
            if (!firstImportedId && res.songs?.[0]?.songId) {
              firstImportedId = res.songs[0].songId;
            }
          } else {
            notify(`Gagal meng-import "${pf.name}": ${res?.error || "Format .lyricpack tidak valid."}`);
          }
        } catch (err) {
          notify(`Gagal membaca "${pf.name}": ${err?.message || "File tidak dapat dibaca."}`);
        }
      }
      if (totalSongs > 0) {
        const list = await api.listSongs();
        setSongs(Array.isArray(list) ? list : []);
        if (firstImportedId) {
          setActiveSongId(firstImportedId);
          setActiveSlideIdx(0);
          seekTo(0);
        }
        notify(`📥 Berhasil import ${totalSongs} lagu (${totalSlides} slide) dari .lyricpack!`);
      }
      return;
    }

    // 2. Otherwise handle audio/video drop for Whisper & BPM sync
    const file = files[0];
    const name = String(file.name || "").toLowerCase();
    const mime = String(file.type || "").toLowerCase();
    const isSupportedExt = /\.(mp3|m4a|wav|flac|ogg|aac|opus|wma|aiff|aif|alac|amr|mka|weba|mp4|mov|mkv|webm|m4v)$/.test(name);
    const isSupportedMime = mime.startsWith("audio/") || mime.startsWith("video/");
    if (!isSupportedExt && !isSupportedMime) {
      notify("Format file tidak didukung. Seret file .lyricpack atau audio/video (MP3, M4A, WAV, FLAC, MP4, dll.).");
      return;
    }
    if (!activeSong) {
      notify("Pilih atau daftarkan lagu terlebih dahulu sebelum menyeret file audio.");
      return;
    }
    const filePath = api?.getPathForFile ? api.getPathForFile(file) : file.path || "";
    if (!filePath) {
      notify("Path file audio tidak terbaca. Coba lewat tombol Audio / Whisper.");
      return;
    }
    await runAudioWhisperSync(filePath);
  }

  const allFontOptions = useMemo(() => {
    const bundled = fontCatalog.bundledFamilies || CURATED_GOOGLE_FONT_FAMILIES;
    const system = (fontCatalog.systemFamilies || []).filter((f) => !bundled.includes(f));
    return { bundled, system };
  }, [fontCatalog]);

  // Structured categories + itemsById for FavoriteSelect dropdowns
  const stylePackSelectData = useMemo(() => {
    const byCat = new Map();
    const itemsById = {};
    for (const p of MOTION_STYLE_PACKS) {
      const item = { id: p.id, name: `${p.name} — ${p.category}`, category: p.category };
      itemsById[p.id] = item;
      if (!byCat.has(p.category)) byCat.set(p.category, { id: p.category, label: p.category });
    }
    for (const p of RESOLUME_V2_STYLE_PACKS) {
      const item = { id: p.id, name: p.name, category: p.category };
      itemsById[p.id] = item;
      if (!byCat.has(p.category)) byCat.set(p.category, { id: p.category, label: p.category });
    }
    for (const p of INK_BRUSH_STYLE_PACKS) {
      const item = { id: p.id, name: p.name, category: p.category };
      itemsById[p.id] = item;
      if (!byCat.has(p.category)) byCat.set(p.category, { id: p.category, label: p.category });
    }
    return { categories: [...byCat.values()], itemsById };
  }, []);

  const layoutSelectData = useMemo(() => {
    const itemsById = {};
    for (const m of LAYOUT_MODES) {
      itemsById[m.id] = { id: m.id, name: m.label, category: "layout" };
    }
    return { categories: [{ id: "layout", label: "Layout Slide" }], itemsById };
  }, []);

  const fontSelectData = useMemo(() => {
    const itemsById = {};
    const categories = [{ id: "google", label: "Google Fonts Bawaan (Offline)" }];
    for (const f of allFontOptions.bundled) {
      itemsById[f] = { id: f, name: f, category: "google" };
    }
    if (allFontOptions.system.length > 0) {
      categories.push({ id: "windows", label: "Font Terinstall di Windows" });
      for (const f of allFontOptions.system) {
        itemsById[f] = { id: f, name: f, category: "windows" };
      }
    }
    return { categories, itemsById };
  }, [allFontOptions]);

  const entranceSelectData = useMemo(() => {
    const categories = [
      { id: "motion-studio", label: "🎬 Motion Studio (15 Efek Khusus)" },
      { id: "resolume-v2", label: "✨ Efek V2 — Frame-by-Frame (15)" }
    ];
    const itemsById = {};
    for (const t of ENTRANCE_TYPES) {
      itemsById[t.id] = { id: t.id, name: t.label, category: "motion-studio" };
    }
    for (const t of RESOLUME_V2_ENTRANCE_TYPES) {
      itemsById[t.id] = { id: t.id, name: t.label, category: "resolume-v2" };
    }
    for (const grp of GROUPED_LEGACY_ENTRANCES) {
      categories.push({ id: grp.categoryId, label: grp.categoryLabel });
      for (const item of grp.items) {
        itemsById[item.id] = { id: item.id, name: item.label, category: grp.categoryId };
      }
    }
    return { categories, itemsById };
  }, []);

  const easingSelectData = useMemo(() => {
    const itemsById = {};
    for (const t of EASING_TYPES) {
      itemsById[t.id] = { id: t.id, name: t.label, category: "easing" };
    }
    return { categories: [{ id: "easing", label: "Kurva Easing" }], itemsById };
  }, []);

  const idleSelectData = useMemo(() => {
    const itemsById = {};
    for (const t of IDLE_TYPES) {
      itemsById[t.id] = { id: t.id, name: t.label, category: "idle" };
    }
    return { categories: [{ id: "idle", label: "Gerakan Idle" }], itemsById };
  }, []);

  useEffect(() => {
    if (!showExportMenu) return undefined;
    const updatePos = () => {
      const rect = exportMenuRef.current?.getBoundingClientRect();
      if (!rect) return;
      setExportMenuPos({
        top: Math.round(rect.bottom + 6),
        right: Math.max(8, Math.round(window.innerWidth - rect.right))
      });
    };
    updatePos();

    const onMouseDown = (e) => {
      if (
        exportMenuRef.current?.contains(e.target) ||
        exportDropdownRef.current?.contains(e.target)
      ) {
        return;
      }
      setShowExportMenu(false);
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") setShowExportMenu(false);
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", updatePos);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", updatePos);
    };
  }, [showExportMenu]);

  useEffect(() => {
    if (!showApplyMenu) return undefined;
    const updatePos = () => {
      const rect = applyMenuRef.current?.getBoundingClientRect();
      if (!rect) return;
      setApplyMenuPos({
        bottom: Math.max(8, Math.round(window.innerHeight - rect.top + 6)),
        right: Math.max(8, Math.round(window.innerWidth - rect.right)),
        width: Math.max(240, Math.round(rect.width))
      });
    };
    updatePos();

    const onMouseDown = (e) => {
      if (
        applyMenuRef.current?.contains(e.target) ||
        applyDropdownRef.current?.contains(e.target)
      ) {
        return;
      }
      setShowApplyMenu(false);
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") setShowApplyMenu(false);
    };
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", updatePos);
    return () => {
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", updatePos);
    };
  }, [showApplyMenu]);

  const versePositionMatch = useMemo(
    () => findMatchingVersePositionSlides(activeSong?.slides || [], activeSlideIdx),
    [activeSong?.slides, activeSlideIdx]
  );

  return (
    <div
      className="ms-root"
      onDragOver={handleStudioDragOver}
      onDragLeave={handleStudioDragLeave}
      onDrop={handleStudioDrop}
    >
      {/* Single-Row Top Toolbar */}
      <header className="ms-topbar">
        <div className="ms-topbar-left">
          {onBack && (
            <button className="ms-btn ms-btn-sm ms-btn-live-back" onClick={onBack} title="Kembali ke mode Live Operator">
              ← LIVE
            </button>
          )}
          <div className="ms-brand">
            <span>Motion Studio</span>
          </div>
          {activeSong && (
            <button
              type="button"
              className={`ms-save-indicator ${hasUnsavedChanges ? "dirty" : ""}`}
              onClick={handleSaveSongExplicit}
              title="Perubahan tersimpan otomatis · Klik untuk menyimpan sekarang"
            >
              {hasUnsavedChanges ? "● Belum tersimpan" : "✓ Tersimpan"}
            </button>
          )}
        </div>

        <div className="ms-topbar-right">
          {whisperStatus?.hasBinary && !whisperStatus?.hasModel && (
            <button
              className="ms-btn ms-btn-sm"
              onClick={handleDownloadWhisperModel}
              disabled={whisperDownloadPct !== null || renderBusy}
              title="Unduh model AI Whisper (~57 MB, 1x saja) ke perangkat untuk sinkronisasi kata otomatis"
            >
              {whisperDownloadPct !== null
                ? `⬇ Whisper ${whisperDownloadPct}%`
                : "⬇ Unduh Model Whisper"}
            </button>
          )}
          {activeSong && (
            <>
              <button
                className="ms-btn ms-btn-sm ms-btn-ghost"
                onClick={handleRerollSong}
                disabled={renderBusy}
                title="Acak ulang gaya & animasi seluruh slide di lagu ini"
              >
                Re-roll Semua Animasi & Efek
              </button>
              <span className="ms-toolbar-divider" aria-hidden="true" />
              <div className="ms-export-menu-wrap" ref={exportMenuRef}>
                <button
                  type="button"
                  className={`ms-btn ms-btn-sm ms-btn-ghost ${showExportMenu ? "active" : ""}`}
                  onClick={() => setShowExportMenu((v) => !v)}
                  disabled={renderBusy}
                  title="Export paket lagu (.lyricpack) atau render video .MOV Alpha"
                >
                  Export ▾
                </button>
                {showExportMenu &&
                  exportMenuPos &&
                  createPortal(
                    <div
                      ref={exportDropdownRef}
                      className="ms-export-dropdown"
                      role="menu"
                      style={{
                        position: "fixed",
                        top: `${exportMenuPos.top}px`,
                        right: `${exportMenuPos.right}px`
                      }}
                    >
                      <div className="ms-export-section-label">Pindah Laptop (.lyricpack)</div>
                      <button
                        type="button"
                        className="ms-export-item"
                        onClick={() => {
                          setShowExportMenu(false);
                          handleExportPack({ all: false });
                        }}
                      >
                        <span>Export Lagu Ini</span>
                        <small>.lyricpack</small>
                      </button>
                      <button
                        type="button"
                        className="ms-export-item"
                        onClick={() => {
                          setShowExportMenu(false);
                          openMultiExportModal();
                        }}
                      >
                        <span>Pilih Beberapa Lagu...</span>
                        <small>Multi</small>
                      </button>

                      <div className="ms-export-divider" />
                      <div className="ms-export-section-label">Video Eksternal (.MOV Alpha)</div>
                      <button
                        type="button"
                        className="ms-export-item"
                        onClick={() => {
                          setShowExportMenu(false);
                          handleRenderSlides({ onlyCurrent: false, includeMov: true });
                        }}
                      >
                        <span>Render Seluruh Lagu</span>
                        <small>.MOV</small>
                      </button>
                      <button
                        type="button"
                        className="ms-export-item"
                        onClick={() => {
                          setShowExportMenu(false);
                          handleRenderSlides({ onlyCurrent: true, includeMov: true });
                        }}
                      >
                        <span>Render Slide Aktif Saja</span>
                        <small>.MOV</small>
                      </button>
                      <div className="ms-export-codec-row">
                        <span>Codec</span>
                        <select
                          className="ms-select"
                          value={movCodec}
                          onChange={(e) => setMovCodec(e.target.value)}
                        >
                          <option value="prores_4444">ProRes 4444</option>
                          <option value="qtrle">QuickTime RLE</option>
                        </select>
                      </div>

                      {api && (
                        <>
                          <div className="ms-export-divider" />
                          <button
                            type="button"
                            className="ms-export-item"
                            onClick={() => {
                              setShowExportMenu(false);
                              api.openRendersFolder(activeSong.songId);
                            }}
                          >
                            <span>Buka Folder Render</span>
                            <small>Lagu/</small>
                          </button>
                        </>
                      )}
                    </div>,
                    document.body
                  )}
              </div>
              <span className="ms-toolbar-divider" aria-hidden="true" />
              <button
                className="ms-btn ms-btn-sm ms-btn-primary"
                onClick={() => handleRenderSlides({ onlyCurrent: false, includeMov: false, onlyPending: true })}
                disabled={renderBusy}
                title="Simpan slide yang perlu di-render ulang ke cache live (.webm) tanpa mengulang seluruh lagu"
              >
                <span>Simpan Lagu</span>
                {pendingSaveCount > 0 ? (
                  <span className="ms-save-pending-badge" aria-label={`${pendingSaveCount} slide perlu disimpan ulang`}>
                    {pendingSaveCount}
                  </span>
                ) : null}
              </button>
              {(bgQueueStatus.busy || renderBusy) && (
                <button
                  className="ms-btn ms-btn-sm ms-btn-danger"
                  onClick={() => {
                    if (bgQueueStatus.busy && api?.cancelRenderQueue) {
                      api.cancelRenderQueue();
                    } else {
                      renderAbortRef.current?.abort();
                    }
                  }}
                  title="Batalkan antrian render background"
                >
                  ✕ Batal Render
                </button>
              )}
            </>
          )}
        </div>
      </header>

      {/* Main 3-Column Mini-AE Workspace */}
      <div className="ms-workspace">
        {/* LEFT: Songs & Slides */}
        <aside className="ms-panel ms-panel-left" ref={leftPanelRef}>
          <div className="ms-panel-header">
            <span>Lagu Terdaftar ({songs.length})</span>
          </div>
          <div className="ms-song-actions-bar">
            <button
              type="button"
              className="ms-btn ms-btn-sm ms-btn-primary"
              onClick={handleImportFromProPresenter}
              title="Ambil lagu yang sedang aktif di ProPresenter"
            >
              + Lagu
            </button>
            <button
              type="button"
              className="ms-btn ms-btn-sm"
              onClick={handleImportPack}
              disabled={renderBusy}
              title="Import paket lagu (.lyricpack) dari laptop lain"
            >
              Import
            </button>
            <button
              type="button"
              className="ms-btn ms-btn-sm"
              onClick={handleCreateDemoSong}
              title="Buat contoh lagu demo"
            >
              Demo
            </button>
          </div>
          <div className="ms-scroll" ref={songListRef} style={{ flex: "0 0 auto", height: `${songListHeight}px` }}>
            {songs.length === 0 ? (
              <div style={{ fontSize: 12, color: "#64748b", padding: 8 }}>
                Belum ada lagu terdaftar. Klik <b>+ Lagu</b>, <b>Import</b>, atau <b>Demo</b>.
              </div>
            ) : (
              songs.map((song) => (
                <div
                  key={song.songId}
                  className={`ms-song-card ${song.songId === activeSongId ? "active" : ""}`}
                  onClick={() => {
                    setActiveSongId(song.songId);
                    setActiveSlideIdx(0);
                    seekTo(0);
                  }}
                >
                  <div className="ms-song-card-info">
                    <div className="ms-song-title">{song.title}</div>
                    <div className="ms-song-meta">
                      <span>{song.slides?.length || 0} slide</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="ms-transport-icon-btn ms-audio-trash-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteSong(song.songId);
                    }}
                    title="Hapus lagu & seluruh file rendernya"
                    aria-label={`Hapus ${song.title}`}
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <polyline points="3 6 5 6 21 6" />
                      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                      <path d="M10 11v6" />
                      <path d="M14 11v6" />
                      <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                    </svg>
                  </button>
                </div>
              ))
            )}
          </div>

          <div
            className={`ms-split-handle ${isResizingSongList ? "dragging" : ""}`}
            role="separator"
            aria-orientation="horizontal"
            aria-label="Atur tinggi daftar lagu dan slide"
            title="Geser atas/bawah untuk atur tinggi · Klik ganda untuk reset"
            onPointerDown={handleSongListResizeStart}
            onDoubleClick={handleSongListResizeReset}
          />

          <div className="ms-panel-header">
            <span>Slide Lagu ({activeSong?.slides?.length || 0})</span>
            {activeSong && (
              <button
                type="button"
                className="ms-header-icon-btn"
                onClick={handleRefreshActiveSongFromProPresenter}
                disabled={renderBusy}
                title="Refresh teks & baris slide dari ProPresenter tanpa mereset editan Motion Studio"
                aria-label="Refresh slide dari ProPresenter"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M21 12a9 9 0 1 1-2.64-6.36" />
                  <polyline points="21 3 21 9 15 9" />
                </svg>
              </button>
            )}
          </div>
          <div className="ms-scroll" ref={slideListRef}>
            {(() => {
              const allSlides = activeSong?.slides || [];
              const groups = [];
              for (let idx = 0; idx < allSlides.length; idx++) {
                const slide = allSlides[idx];
                const rawGroup = String(slide.groupName || "Slide").trim() || "Slide";
                const normKey = rawGroup.toLowerCase();
                const prev = groups[groups.length - 1];
                if (prev && prev.normKey === normKey) {
                  prev.items.push({ slide, idx });
                } else {
                  groups.push({
                    groupName: rawGroup,
                    normKey,
                    items: [{ slide, idx }]
                  });
                }
              }

              return groups.map((group, gIdx) => {
                const headerColor = getSectionHeaderColor(group.groupName, gIdx);
                return (
                  <div key={`${group.normKey}-${gIdx}`} className="ms-slide-group">
                    <div
                      className="ms-slide-group-header"
                      style={{ color: headerColor }}
                    >
                      {group.groupName}
                    </div>
                    {group.items.map(({ slide, idx }) => {
                      const st = slide.renderState?.status || "draft";
                      const hasWebm = Boolean(slide.renderState?.webmPath);
                      const hasMov = Boolean(slide.renderState?.movPath);
                      const badgeLabel =
                        st === "rendered"
                          ? hasMov && hasWebm
                            ? "WEBM · MOV"
                            : hasMov
                              ? "MOV"
                              : "WEBM"
                          : st === "stale"
                            ? "RE-RENDER"
                            : "LIVE";
                      return (
                        <div
                          key={slide.slideId || idx}
                          className={`ms-slide-item ${idx === activeSlideIdx ? "active" : ""}`}
                          onClick={() => {
                            setActiveSlideIdx(idx);
                            setSelectedPhraseIdx(null);
                            seekTo(0);
                            setIsPlaying(true);
                          }}
                        >
                          <span className="ms-slide-num">{idx + 1}</span>
                          <div className="ms-slide-text">{slide.text}</div>
                          <span className={`ms-status-dot ms-status-${st}`}>
                            {badgeLabel}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                );
              });
            })()}
          </div>
        </aside>

        {/* CENTER: Preview Controls Above + 16:9 Canvas Stage + Transport + AE Timeline */}
        <main className="ms-center" ref={centerPaneRef}>
          {/* Controls ABOVE the Preview Box (Tampilan, Mode, Undo/Redo, Reset, Re-roll) */}
          <div className="ms-preview-topbar">
            <div className="ms-transport-group">
              <select
                className="ms-select"
                style={{ width: 126, flexShrink: 0 }}
                value={previewBg}
                onChange={(e) => setPreviewBg(e.target.value)}
                title="Ubah latar belakang preview"
              >
                <option value="checker">Transparan</option>
                <option value="dark">Latar Gelap</option>
                <option value="worship">Latar Ungu</option>
              </select>
              {activeSlide && (
                <>
                  <select
                    className="ms-select"
                    style={{ width: 148, flexShrink: 0 }}
                    value={activeSlide.phraseMode || "build-up"}
                    onChange={(e) => {
                      const nextMode = e.target.value;
                      undoForceNextRef.current = true;
                      const nextSelected = switchSlidePhraseMode(
                        activeSlide,
                        nextMode,
                        selectedPhraseIdx
                      ).selectedPhraseIdx;
                      updateActiveSlide((s) => switchSlidePhraseMode(s, nextMode).slide);
                      setSelectedPhraseIdx(nextSelected);
                    }}
                  >
                    <option value="build-up">Mode: Build-Up</option>
                    <option value="sequential">Mode: Sequential</option>
                    <option value="push-up">Mode: Push-Up</option>
                  </select>
                </>
              )}
            </div>

            {activeSlide && (
              <div className="ms-transport-group">
                <button
                  key={`undo-${historyFlash.type === "undo" ? historyFlash.seq : 0}`}
                  type="button"
                  className={`ms-btn ms-btn-sm ms-btn-ghost ms-btn-history ${historyFlash.type === "undo" ? "ms-history-flash" : ""}`}
                  onClick={handleUndo}
                  disabled={historyCounts.undo === 0}
                  title="Undo (Ctrl+Z)"
                  aria-label="Undo"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M9 14L4 9l5-5" />
                    <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
                  </svg>
                </button>
                <button
                  key={`redo-${historyFlash.type === "redo" ? historyFlash.seq : 0}`}
                  type="button"
                  className={`ms-btn ms-btn-sm ms-btn-ghost ms-btn-history ${historyFlash.type === "redo" ? "ms-history-flash" : ""}`}
                  onClick={handleRedo}
                  disabled={historyCounts.redo === 0}
                  title="Redo (Ctrl+Y / Ctrl+Shift+Z)"
                  aria-label="Redo"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M15 14l5-5-5-5" />
                    <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
                  </svg>
                </button>
                <span className="ms-toolbar-divider" aria-hidden="true" />
                <button
                  className="ms-btn ms-btn-sm ms-btn-ghost"
                  onClick={handleResetSlide}
                  title="Kembalikan posisi, font, warna, efek, dan timing slide ini ke setelan awal"
                >
                  ↺ Reset
                </button>
                <button
                  className="ms-btn ms-btn-sm ms-btn-ghost"
                  onClick={handleRerollSlide}
                  title="Acak ulang gaya & animasi untuk slide aktif ini saja"
                >
                  Re-roll Slide
                </button>
                <span className="ms-toolbar-divider" aria-hidden="true" />
                <button
                  className="ms-btn ms-btn-sm ms-btn-ghost"
                  disabled={renderBusy}
                  onClick={() => handleRenderSlides({ onlyCurrent: true, includeMov: false })}
                  title="Simpan cache live (.webm) untuk slide aktif ini saja (cepat, tanpa .MOV)"
                >
                  Simpan Slide
                </button>
              </div>
            )}
          </div>

          <div className="ms-stage-wrap">
            <div className="ms-stage-fit">
              <div
                className={`ms-canvas-frame ms-bg-${previewBg} ${canvasGuide.active ? "dragging" : ""}`}
              onPointerDown={handleCanvasPointerDown}
              onDoubleClick={handleResetPosition}
              title="Geser (drag) untuk memindahkan posisi teks · Klik ganda untuk reset ke tengah"
            >
              <canvas ref={canvasRef} width={PREVIEW_W} height={PREVIEW_H} />
              {toastState && (
                <div
                  key={toastState.id}
                  className={`ms-preview-toast tone-${toastState.tone} ${toastState.exiting ? "exiting" : "entering"}`}
                  role="status"
                  aria-live="polite"
                >
                  {toastState.text}
                </div>
              )}
              {activeSlide && !isPlaying && selectedPhraseIdx !== null && (() => {
                const box = previewBounds?.phrases?.[selectedPhraseIdx];
                if (!box || box.width <= 0 || box.height <= 0) return null;
                return (
                  <div
                    className="ms-selection-box single-line"
                    style={{
                      left: `${box.x * 100}%`,
                      top: `${box.y * 100}%`,
                      width: `${box.width * 100}%`,
                      height: `${box.height * 100}%`
                    }}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      startBoxDrag(e, "phrase", selectedPhraseIdx);
                    }}
                  >
                    {/* Edge resize lines (Lebar & Tinggi) */}
                    <div
                      className="ms-sel-edge ms-sel-edge-n"
                      onPointerDown={(e) => handleTransformHandlePointerDown(e, "n")}
                      title="Tarik untuk mengubah Tinggi (Scale Y)"
                    />
                    <div
                      className="ms-sel-edge ms-sel-edge-s"
                      onPointerDown={(e) => handleTransformHandlePointerDown(e, "s")}
                      title="Tarik untuk mengubah Tinggi (Scale Y)"
                    />
                    <div
                      className="ms-sel-edge ms-sel-edge-w"
                      onPointerDown={(e) => handleTransformHandlePointerDown(e, "w")}
                      title="Tarik untuk mengubah Lebar (Scale X)"
                    />
                    <div
                      className="ms-sel-edge ms-sel-edge-e"
                      onPointerDown={(e) => handleTransformHandlePointerDown(e, "e")}
                      title="Tarik untuk mengubah Lebar (Scale X)"
                    />

                    {/* 4 Corner handles (Ukuran font proporsional) */}
                    <div
                      className="ms-sel-corner ms-sel-corner-nw"
                      onPointerDown={(e) => handleTransformHandlePointerDown(e, "nw")}
                      title="Tarik sudut untuk mengubah Ukuran teks"
                    />
                    <div
                      className="ms-sel-corner ms-sel-corner-ne"
                      onPointerDown={(e) => handleTransformHandlePointerDown(e, "ne")}
                      title="Tarik sudut untuk mengubah Ukuran teks"
                    />
                    <div
                      className="ms-sel-corner ms-sel-corner-sw"
                      onPointerDown={(e) => handleTransformHandlePointerDown(e, "sw")}
                      title="Tarik sudut untuk mengubah Ukuran teks"
                    />
                    <div
                      className="ms-sel-corner ms-sel-corner-se"
                      onPointerDown={(e) => handleTransformHandlePointerDown(e, "se")}
                      title="Tarik sudut untuk mengubah Ukuran teks"
                    />

                    {transformBadge && (
                      <div className="ms-sel-live-badge">{transformBadge}</div>
                    )}
                  </div>
                );
              })()}
              {canvasGuide.active && canvasGuide.snapX && <div className="ms-snap-guide-x" />}
              {canvasGuide.active && canvasGuide.snapY && <div className="ms-snap-guide-y" />}
              </div>
            </div>
            {(bgQueueStatus.busy || renderProgress) && (() => {
              const bgActive = bgQueueStatus.active;
              const isBg = Boolean(bgQueueStatus.busy);
              const pct = isBg ? (bgActive?.percent ?? 0) : (renderProgress?.percent ?? 0);
              const doneStep = isBg
                ? Math.min(bgQueueStatus.batchTotal || 1, (bgQueueStatus.completedCount || 0) + 1)
                : 0;
              const label = isBg
                ? bgActive
                  ? `Background: ${bgActive.songTitle || "Lagu"} — ${bgActive.movFileBaseName}${bgActive.renderMov ? ".mov" : ""} (${doneStep}/${bgQueueStatus.batchTotal || doneStep}${bgQueueStatus.queuedCount > 0 ? `, +${bgQueueStatus.queuedCount} antre` : ""})`
                  : `Menyiapkan render background (${bgQueueStatus.queuedCount} antre)...`
                : renderProgress.label;
              return (
                <div style={{ width: "100%", maxWidth: 960, marginTop: 10 }}>
                  <div style={{ fontSize: 12, color: "var(--live-blue, #3b82f6)", display: "flex", justifyContent: "space-between", gap: 8 }}>
                    <span>{label}</span>
                    <span>{pct}%</span>
                  </div>
                  <div className="ms-progress-bar">
                    <div className="ms-progress-fill" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Playback Transport Bar */}
          <div
            className={`ms-split-handle ${isResizingBottomDock ? "dragging" : ""}`}
            role="separator"
            aria-orientation="horizontal"
            aria-label="Atur tinggi preview dan timeline"
            title="Geser atas/bawah untuk atur tinggi preview & timeline · Klik ganda untuk reset"
            onPointerDown={handleBottomDockResizeStart}
            onDoubleClick={handleBottomDockResizeReset}
          />

          <div className="ms-bottom-dock" style={{ height: `${bottomDockHeight}px` }}>
          <div className="ms-transport">
            <div className="ms-transport-group">
              <button
                type="button"
                className="ms-transport-icon-btn"
                onClick={() => {
                  const maxDur = Math.max(1.2, activeSlide?.totalDurationSec || 4.5);
                  if (!isPlaying && currentTimeRef.current >= maxDur - 0.05) {
                    seekTo(0);
                  }
                  setIsPlaying((p) => !p);
                }}
                title={isPlaying ? "Pause" : "Play"}
                aria-label={isPlaying ? "Pause" : "Play"}
              >
                {isPlaying ? (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <rect x="6" y="4" width="4" height="16" rx="1" />
                    <rect x="14" y="4" width="4" height="16" rx="1" />
                  </svg>
                ) : (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M6 4.5v15l13-7.5-13-7.5z" />
                  </svg>
                )}
              </button>
              <button
                type="button"
                className="ms-transport-icon-btn"
                onClick={() => {
                  seekTo(0);
                }}
                title="Kembali ke awal (0.00s)"
                aria-label="Kembali ke awal"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <rect x="5" y="5" width="2.5" height="14" rx="1" />
                  <path d="M19 5.5v13L9.5 12 19 5.5z" />
                </svg>
              </button>
              <button
                type="button"
                className={`ms-transport-icon-btn ${isLooping ? "active" : ""}`}
                onClick={() => setIsLooping((l) => !l)}
                title={isLooping ? "Loop Aktif" : "Loop Nonaktif"}
                aria-label="Toggle Loop"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M17 2l4 4-4 4" />
                  <path d="M3 11v-1a4 4 0 0 1 4-4h14" />
                  <path d="M7 22l-4-4 4-4" />
                  <path d="M21 13v1a4 4 0 0 1-4 4H3" />
                </svg>
              </button>
              <span ref={timeLabelRef} className="ms-timecode">
                {currentTimeRef.current.toFixed(2)}s / {(activeSlide?.totalDurationSec || 4.5).toFixed(2)}s
              </span>
            </div>
            <div className="ms-zoom-controls" title="Zoom timeline (atau Ctrl + Scroll di area timeline)">
              <button
                type="button"
                className="ms-btn ms-btn-sm"
                onClick={() =>
                  setPxPerSec((z) => Math.max(minPxPerSec, Number((z * 0.78).toFixed(2))))
                }
                title="Zoom Out (hingga 30 detik penuh)"
                aria-label="Zoom Out Timeline"
              >
                −
              </button>
              <button
                type="button"
                className="ms-btn ms-btn-sm"
                onClick={() =>
                  setPxPerSec((z) => Math.min(360, Number((z * 1.28).toFixed(2))))
                }
                title="Zoom In"
                aria-label="Zoom In Timeline"
              >
                +
              </button>
            </div>
          </div>

          {/* Interactive Zoomable Timeline with Isolated Left BARIS/LAYER Column */}
          <section className="ms-timeline-compact">
            {activeSlide && (() => {
              const totalDur = Math.max(1.2, Math.min(30, activeSlide.totalDurationSec || 4.5));
              const trackDurSpan = 30;
              const effectivePxPerSec = Math.max(minPxPerSec, pxPerSec);
              const contentWidthPx = Math.ceil(trackDurSpan * effectivePxPerSec + 18);
              const trackWidthPx = Math.max(trackViewportW, contentWidthPx);
              const workAreaEndPx = Math.max(12, totalDur * effectivePxPerSec);
              const tickStep =
                effectivePxPerSec >= 220
                  ? 0.5
                  : effectivePxPerSec >= 95
                    ? 1
                    : effectivePxPerSec >= 45
                      ? 2
                      : 5;
              const ticks = [];
              for (let sec = 0; sec <= trackDurSpan; sec = Number((sec + tickStep).toFixed(2))) {
                ticks.push(sec);
              }
              const phrases = activeSlide.phrases || [];

              return (
                <div className="ms-ae-timeline" onWheel={handleTimelineWheel}>
                  <div className="ms-ae-scroll-y">
                    {/* Fixed Left Column: BARIS / LAYER (physically isolated, never overlapped by playhead/bars) */}
                    <div className={`ms-ae-left-col ${activeSlide.phraseMode === "push-up" ? "push-up-mode" : ""}`}>
                      <div className="ms-ae-ruler-spacer">BARIS / LAYER</div>
                      {phrases.map((phrase, pIdx) => {
                        const isSel = selectedPhraseIdx === pIdx;
                        const isIndep = Boolean(phrase.independent);
                        const isPushUp = activeSlide.phraseMode === "push-up";
                        const isJoinedPrev = Boolean(phrase.pushJoinPrev);
                        return (
                          <div
                            key={phrase.id || pIdx}
                            className={`ms-line-head ${isSel ? "selected" : ""}`}
                          >
                            <span
                              className="ms-line-name"
                              onClick={() => setSelectedPhraseIdx(isSel ? null : pIdx)}
                              title={`Klik untuk pilih Baris ${pIdx + 1}: ${phrase.text}`}
                            >
                              #{pIdx + 1} {phrase.text.replace(/\n/g, " / ")}
                            </span>
                            {isPushUp && pIdx > 0 && (
                              <button
                                type="button"
                                className={`ms-line-mode-btn ms-line-push-join-btn ${isJoinedPrev ? "linked" : ""}`}
                                onClick={() => togglePhrasePushJoinPrev(pIdx)}
                                title={
                                  isJoinedPrev
                                    ? `Posisi tergabung dengan Baris #${pIdx} (muncul & naik bareng tanpa garis kuning di antara) — klik untuk pisah`
                                    : `Terpisah dari Baris #${pIdx} — klik untuk gabungkan posisi dengan Baris #${pIdx} (hanya baris berdekatan)`
                                }
                              >
                                {isJoinedPrev ? "↑ Gabung" : "↑ Pisah"}
                              </button>
                            )}
                            <button
                              type="button"
                              className={`ms-line-mode-btn ${isIndep ? "independent" : ""}`}
                              onClick={() => togglePhraseIndependent(pIdx)}
                              title={
                                isIndep
                                  ? "Baris ini diedit sendiri — klik untuk gabung kembali ke global"
                                  : "Baris ini ikut global — klik untuk edit ukuran/warna/font baris ini sendiri"
                              }
                            >
                              {isIndep ? "Sendiri" : "Gabung"}
                            </button>
                          </div>
                        );
                      })}
                    </div>

                    {/* Right Scrollable Tracks Viewport: Ruler + Track Bars + Playhead */}
                    <div ref={timelineScrollRef} className="ms-ae-tracks-viewport">
                      <div className="ms-ae-tracks-inner" style={{ width: `${trackWidthPx}px` }}>
                        {/* Work Area Strip, Dimmed Out-of-Range, Draggable White End Handle & Red Playhead */}
                        <div className="ms-ae-playhead-overlay" style={{ width: `${trackWidthPx}px` }}>
                          <div className="ms-workarea-bar" style={{ width: `${workAreaEndPx}px` }} />
                          <div className="ms-workarea-out" style={{ left: `${workAreaEndPx}px` }} />
                          <div
                            className="ms-workarea-end-handle"
                            style={{ left: `${workAreaEndPx}px` }}
                            onPointerDown={handleWorkAreaEndPointerDown}
                            title={`Geser garis putih untuk mengatur durasi akhir render (${totalDur.toFixed(1)}s)`}
                          />
                          <div
                            ref={playheadRef}
                            className="ms-ae-playhead"
                            style={{
                              left: `${Math.max(0, currentTimeRef.current * effectivePxPerSec)}px`
                            }}
                          />
                        </div>

                        {/* Clickable / Draggable Time Ruler */}
                        <div
                          ref={rulerRef}
                          className="ms-ae-ruler"
                          style={{ width: `${trackWidthPx}px` }}
                          onPointerDown={handleRulerScrubStart}
                          title="Klik atau geser untuk memindahkan garis merah · Ctrl+Scroll untuk zoom · Scroll untuk geser"
                        >
                          {ticks.map((sec) => (
                            <div
                              key={sec}
                              className="ms-ae-tick"
                              style={{ left: `${sec * effectivePxPerSec}px` }}
                            >
                              {sec}s
                            </div>
                          ))}
                        </div>

                        {/* Track Lanes */}
                        {phrases.map((phrase, pIdx) => {
                          const leftPx = Math.max(0, (phrase.startTime ?? 0) * effectivePxPerSec);
                          const widthPx = Math.max(18, (phrase.duration ?? 1.2) * effectivePxPerSec);
                          const isSel = selectedPhraseIdx === pIdx;
                          const isIndep = Boolean(phrase.independent);
                          const showPushMarker =
                            activeSlide.phraseMode === "push-up" &&
                            pIdx < phrases.length - 1 &&
                            !phrases[pIdx + 1]?.pushJoinPrev;
                          const pushUpAtSec = Number.isFinite(Number(phrase.pushUpAtSec))
                            ? Number(phrase.pushUpAtSec)
                            : getDefaultPushUpAtSec(phrase);
                          const pushUpLeftPx = Math.max(0, pushUpAtSec * effectivePxPerSec);

                          return (
                            <div
                              key={phrase.id || pIdx}
                              className={`ms-line-lane ${isSel ? "selected" : ""}`}
                              style={{ width: `${trackWidthPx}px` }}
                              onPointerDown={handleRulerScrubStart}
                            >
                              <div
                                className={`ms-line-bar ${isIndep ? "independent" : ""}`}
                                style={{ left: `${leftPx}px`, width: `${widthPx}px` }}
                                onPointerDown={(e) => handleLineBarPointerDown(e, pIdx, "move")}
                                title="Geser badan bar untuk waktu mulai; tarik ujung kiri/kanan untuk atur durasi 1x animasi"
                              >
                                <div
                                  className="ms-line-resize-left"
                                  onPointerDown={(e) => handleLineBarPointerDown(e, pIdx, "resize-left")}
                                />
                                <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
                                  {phrase.text.replace(/\n/g, " ")}
                                </span>
                                <span className="ms-line-bar-dur">
                                  {(phrase.duration ?? 1.2).toFixed(1)}s
                                </span>
                                <div
                                  className="ms-line-resize"
                                  onPointerDown={(e) => handleLineBarPointerDown(e, pIdx, "resize-right")}
                                />
                              </div>
                              {showPushMarker && (
                                <div
                                  className="ms-line-pushup-marker"
                                  style={{ left: `${pushUpLeftPx}px` }}
                                  onPointerDown={(e) => handleLineBarPointerDown(e, pIdx, "pushup-marker")}
                                  title={`Geser garis kuning untuk atur detik Baris #${pIdx + 1} naik (${pushUpAtSec.toFixed(2)}s)`}
                                />
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}
          </section>

          {/* BOTTOM FULL-HEIGHT ROUNDED BADGE: Full-Song Whisper Audio Slider with Slide Pins */}
          <section className="ms-song-audio-badge">
            <div className="ms-song-audio-badge-top">
              <div className="ms-song-audio-dock-title">
                <span className="ms-song-audio-badge-label">Audio Lagu</span>
                {activeSong?.audioUrl && (
                  <>
                    <span className="ms-song-audio-dock-file" title={activeSong.audioPath || activeSong.audioFileName}>
                      🎵 {activeSong.audioFileName || String(activeSong.audioPath || "").split(/[\\/]/).pop() || "Audio Lagu"}
                    </span>
                    {!audioBusy && (
                      <button
                        type="button"
                        className={`ms-transport-icon-btn ${audioMuted ? "" : "active"}`}
                        onClick={() => setAudioMuted((m) => !m)}
                        title={audioMuted ? "Nyalakan Audio Lagu (M)" : "Bisukan Audio Lagu (M)"}
                        aria-label={audioMuted ? "Unmute Audio" : "Mute Audio"}
                      >
                        {audioMuted ? (
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                            <line x1="23" y1="9" x2="17" y2="15" />
                            <line x1="17" y1="9" x2="23" y2="15" />
                          </svg>
                        ) : (
                          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                            <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                            <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                          </svg>
                        )}
                      </button>
                    )}
                  </>
                )}
              </div>
              <div className="ms-song-audio-dock-actions">
                {activeSong?.audioUrl && activeSlide && (
                  <div className="ms-audio-calib-inline" title="Atur titik awal audio untuk slide aktif">
                    <span className="ms-audio-offset-label">
                      #{activeSlideIdx + 1} · {formatMmSs(Math.max(0, Number(activeSlide.audioStartSec || 0)), true)}
                    </span>
                    <div className="ms-audio-seg">
                      <button
                        type="button"
                        className="ms-audio-seg-btn"
                        onClick={() => handleNudgeSlideAudioStart(-0.5)}
                        title="Geser awal audio slide ini mundur 0.5 detik"
                      >
                        -0.5s
                      </button>
                      <button
                        type="button"
                        className="ms-audio-seg-btn"
                        onClick={() => handleNudgeSlideAudioStart(0.5)}
                        title="Geser awal audio slide ini maju 0.5 detik"
                      >
                        +0.5s
                      </button>
                      <button
                        type="button"
                        className="ms-audio-seg-btn ms-audio-seg-set"
                        onClick={() => handleSetSlideAudioStart(fullAudioTime)}
                        title="Kunci awal audio slide aktif ke posisi detik lagu utuh saat ini"
                      >
                        Set
                      </button>
                    </div>
                  </div>
                )}
                {activeSong && !activeSong.audioUrl && (
                  <button
                    type="button"
                    className="ms-btn ms-btn-sm"
                    onClick={handleAudioWhisperSync}
                    disabled={audioBusy || renderBusy}
                    title="Input file MP3/M4A/WAV untuk sinkronisasi Whisper"
                  >
                    ＋ Audio
                  </button>
                )}
                {activeSong?.audioUrl && (
                  <button
                    type="button"
                    className="ms-transport-icon-btn ms-audio-trash-btn"
                    onClick={handleRemoveSongAudio}
                    disabled={audioBusy || renderBusy}
                    title="Hapus file audio dari lagu ini"
                    aria-label="Hapus audio lagu"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <polyline points="3 6 5 6 21 6" />
                      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                      <path d="M10 11v6" />
                      <path d="M14 11v6" />
                      <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                    </svg>
                  </button>
                )}
              </div>
            </div>

            <div className="ms-song-audio-badge-body">
              {whisperAnalyzeProgress ? (
                <div className="ms-audio-progress-box" role="status" aria-live="polite">
                  <div className="ms-audio-progress-head">
                    <span>🎵 {whisperAnalyzeProgress.label || "Whisper menganalisis lagu..."}</span>
                    <strong>{Math.max(0, Math.min(100, Number(whisperAnalyzeProgress.percent || 0)))}%</strong>
                  </div>
                  <div className="ms-progress-bar">
                    <div
                      className="ms-progress-fill"
                      style={{
                        width: `${Math.max(4, Math.min(100, Number(whisperAnalyzeProgress.percent || 0)))}%`
                      }}
                    />
                  </div>
                </div>
              ) : !activeSong ? (
                <div className="ms-audio-empty">Pilih lagu terlebih dahulu.</div>
              ) : !activeSong.audioUrl ? (
                <div className="ms-audio-empty">
                  Belum ada audio · seret file MP3/M4A ke jendela ini atau klik <b>＋ Audio</b>.
                </div>
              ) : (() => {
                const totalAudioDur = Math.max(
                  1,
                  fullAudioDuration || Number(activeSong.audioDurationSec || 0)
                );
                const playheadPct = Math.max(0, Math.min(100, (fullAudioTime / totalAudioDur) * 100));
                const songSlides = activeSong.slides || [];

                return (
                  <div className="ms-song-track-row">
                    <button
                      type="button"
                      className={`ms-transport-icon-btn ms-audio-play-btn ${fullAudioPlaying ? "active" : ""}`}
                      onClick={handleToggleFullAudio}
                      title={fullAudioPlaying ? "Jeda lagu penuh" : "Putar lagu keseluruhan"}
                      aria-label={fullAudioPlaying ? "Pause lagu penuh" : "Play lagu penuh"}
                    >
                      {fullAudioPlaying ? (
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                          <rect x="6" y="4" width="4" height="16" rx="1" />
                          <rect x="14" y="4" width="4" height="16" rx="1" />
                        </svg>
                      ) : (
                        <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                          <path d="M6 4.5v15l13-7.5-13-7.5z" />
                        </svg>
                      )}
                    </button>

                    <div
                      className="ms-song-slider-wrap"
                      onPointerDown={(e) => handleSongTrackPointerDown(e, totalAudioDur)}
                      title="Klik atau geser slider untuk melompat ke detik mana saja · Klik pin untuk memilih slide"
                    >
                      {/* Pin markers above slider */}
                      <div className="ms-song-pins-layer">
                        {songSlides.map((s, sIdx) => {
                          const startSec = Math.max(0, Number(s?.audioStartSec ?? 0));
                          const durSec = Math.max(1.2, Number(s?.totalDurationSec || 4.0));
                          const endSec = Math.min(totalAudioDur, startSec + durSec);
                          const leftPct = Math.max(0, Math.min(99.5, (startSec / totalAudioDur) * 100));
                          const endPct = Math.max(leftPct, Math.min(100, (endSec / totalAudioDur) * 100));
                          const isActivePin = sIdx === activeSlideIdx;

                          return (
                            <div key={s.slideId || sIdx}>
                              <button
                                type="button"
                                className={`ms-song-pin ${isActivePin ? "active" : ""}`}
                                style={{ left: `${leftPct}%` }}
                                onPointerDown={(ev) => ev.stopPropagation()}
                                onClick={(ev) => {
                                  ev.stopPropagation();
                                  setActiveSlideIdx(sIdx);
                                  setSelectedPhraseIdx(null);
                                  seekTo(0);
                                }}
                                title={`Slide ${sIdx + 1} (${s.groupName || "Slide"}): ${formatMmSs(startSec, true)} – ${formatMmSs(endSec, true)}`}
                              >
                                <span className="ms-song-pin-head">
                                  {isActivePin ? sIdx + 1 : ""}
                                </span>
                                <span className="ms-song-pin-stem" />
                              </button>
                              {isActivePin && endPct > leftPct + 0.4 && (
                                <button
                                  type="button"
                                  className="ms-song-pin active ms-song-pin-end-marker"
                                  style={{ left: `${endPct}%` }}
                                  onPointerDown={(ev) => ev.stopPropagation()}
                                  onClick={(ev) => {
                                    ev.stopPropagation();
                                    handleSeekFullAudio(endSec);
                                  }}
                                  title={`Akhir Slide ${sIdx + 1}: ${formatMmSs(endSec, true)}`}
                                >
                                  <span className="ms-song-pin-head" />
                                  <span className="ms-song-pin-stem" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Classic thin horizontal progress slider rail */}
                      <div className="ms-song-slider-rail">
                        {/* Subtle color tint between each slide's start and end pins */}
                        {songSlides.map((s, sIdx) => {
                          const startSec = Math.max(0, Number(s?.audioStartSec ?? 0));
                          const durSec = Math.max(1.2, Number(s?.totalDurationSec || 4.0));
                          const endSec = Math.min(totalAudioDur, startSec + durSec);
                          const leftPct = Math.max(0, Math.min(99.5, (startSec / totalAudioDur) * 100));
                          const widthPct = Math.max(
                            0.6,
                            Math.min(100 - leftPct, ((endSec - startSec) / totalAudioDur) * 100)
                          );
                          const isActiveBand = sIdx === activeSlideIdx;
                          return (
                            <div
                              key={`band-${s.slideId || sIdx}`}
                              className={`ms-song-pin-band ${isActiveBand ? "active" : ""}`}
                              style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                            />
                          );
                        })}

                        {/* Played progress fill */}
                        <div className="ms-song-slider-fill" style={{ width: `${playheadPct}%` }} />

                        {/* Classic circular slider thumb */}
                        <div className="ms-song-slider-thumb" style={{ left: `${playheadPct}%` }} />
                      </div>
                    </div>

                    <span className="ms-audio-time">
                      {formatMmSs(fullAudioTime)} / {formatMmSs(totalAudioDur)}
                    </span>
                    <button
                      type="button"
                      className="ms-transport-icon-btn"
                      onClick={handleReanalyzeSongAudio}
                      disabled={audioBusy || renderBusy || !activeSong?.audioPath}
                      title="Analisis ulang audio dengan Whisper (deteksi ulang Baris 1 & Baris 2)"
                      aria-label="Analisis ulang Whisper"
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M21 12a9 9 0 1 1-2.64-6.36" />
                        <polyline points="21 3 21 9 15 9" />
                      </svg>
                    </button>
                  </div>
                );
              })()}
            </div>
          </section>
          </div>
        </main>

        {/* RIGHT: Property Inspector */}
        <aside className="ms-panel ms-panel-right">
          <div className="ms-panel-header">
            <span>Inspector</span>
          </div>
          <div className="ms-scroll">
            {!activeSlide ? (
              <div style={{ fontSize: 12, color: "#64748b" }}>Pilih slide untuk mengedit properti animasi.</div>
            ) : (
              <>
                {/* Style Pack & Layout */}
                <div className="ms-prop-section">
                  <div className="ms-prop-title">Style Pack & Layout</div>
                  <div className="ms-field">
                    <label className="ms-label"><span>Style Pack (Slide Ini)</span></label>
                    <FavoriteSelect
                      value={activeSlide.stylePackId || activeSong?.stylePackId || "worship-cinema-glow"}
                      onChange={(val) => handleApplyPackToActiveSlide(val)}
                      categories={stylePackSelectData.categories}
                      itemsById={stylePackSelectData.itemsById}
                      favoriteIds={favorites.stylePack || []}
                      onToggleFavorite={(id) => toggleFavorite("stylePack", id)}
                      ariaLabel="Pilih Style Pack"
                      previewMode="motion"
                      previewOptions={{ field: "stylePack", activeSlide, selectedPhraseIdx, previewBg }}
                    />
                  </div>
                  <div className="ms-field">
                    <label className="ms-label"><span>Layout Slide Ini</span></label>
                    <FavoriteSelect
                      value={activeSlide.layoutMode}
                      onChange={(val) => updateActiveSlide((s) => ({ ...s, layoutMode: val }))}
                      categories={layoutSelectData.categories}
                      itemsById={layoutSelectData.itemsById}
                      favoriteIds={favorites.layout || []}
                      onToggleFavorite={(id) => toggleFavorite("layout", id)}
                      ariaLabel="Pilih Layout Slide"
                      previewMode="motion"
                      previewOptions={{ field: "layout", activeSlide, selectedPhraseIdx, previewBg }}
                    />
                  </div>
                  <div className="ms-field">
                    <label className="ms-label"><span>Klik Kata untuk Hero Word (Aksen)</span></label>
                    <div className="ms-word-pills">
                      {(activeSlide.phrases || []).map((p, pIdx) =>
                        (p.words || []).map((w, wIdx) => (
                          <button
                            key={w.id || `${pIdx}-${wIdx}`}
                            className={`ms-word-pill ${w.isHero ? "hero" : ""}`}
                            onClick={() =>
                              updateActiveSlide((s) => ({
                                ...s,
                                phrases: s.phrases.map((ph, pi) =>
                                  pi !== pIdx
                                    ? ph
                                    : {
                                      ...ph,
                                      words: ph.words.map((wd, wi) =>
                                        wi !== wIdx ? wd : { ...wd, isHero: !wd.isHero }
                                      )
                                    }
                                )
                              }))
                            }
                          >
                            {w.isHero ? "★ " : ""}{w.text}
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                </div>

                {/* Typography (Global or Selected Independent Line) */}
                <div className="ms-prop-section">
                  <div className="ms-prop-title">Tipografi</div>

                  <div className="ms-field">
                    <label className="ms-label"><span>Font Utama</span></label>
                    <FavoriteSelect
                      value={effectiveTypo?.fontFamily || "Montserrat"}
                      onChange={(val) => updateTargetTypography({ fontFamily: val })}
                      categories={fontSelectData.categories}
                      itemsById={fontSelectData.itemsById}
                      favoriteIds={favorites.font || []}
                      onToggleFavorite={(id) => toggleFavorite("font", id)}
                      ariaLabel="Pilih Font Utama"
                      previewMode="motion"
                      previewOptions={{ field: "font", activeSlide, selectedPhraseIdx, previewBg }}
                    />
                  </div>

                  <div className="ms-field-row">
                    <div className="ms-field">
                      <label className="ms-label">
                        <span>Ukuran</span>
                        <EditableNumberValue
                          value={effectiveTypo?.fontSize || 96}
                          min={42}
                          max={220}
                          step={1}
                          unit="px"
                          onChange={(val) => updateTargetTypography({ fontSize: val })}
                        />
                      </label>
                      <input
                        className="ms-range"
                        type="range"
                        min={42}
                        max={220}
                        value={effectiveTypo?.fontSize || 96}
                        onChange={(e) => updateTargetTypography({ fontSize: Number(e.target.value) })}
                      />
                    </div>
                    <div className="ms-field">
                      <label className="ms-label">
                        <span>Hero Scale</span>
                        <EditableNumberValue
                          value={effectiveTypo?.heroScale || 1.4}
                          min={1}
                          max={2.6}
                          step={0.05}
                          decimals={2}
                          unit="x"
                          onChange={(val) => updateTargetTypography({ heroScale: val })}
                        />
                      </label>
                      <input
                        className="ms-range"
                        type="range"
                        min={1}
                        max={2.6}
                        step={0.05}
                        value={effectiveTypo?.heroScale || 1.4}
                        onChange={(e) => updateTargetTypography({ heroScale: Number(e.target.value) })}
                      />
                    </div>
                  </div>

                  <div className="ms-field-row">
                    <div className="ms-field">
                      <label className="ms-label">
                        <span>Lebar (Scale X)</span>
                        <EditableNumberValue
                          value={effectiveTypo?.scaleX || 1}
                          min={0.6}
                          max={1.6}
                          step={0.02}
                          factor={100}
                          unit="%"
                          onChange={(val) => updateTargetTypography({ scaleX: val })}
                        />
                      </label>
                      <input
                        className="ms-range"
                        type="range"
                        min={0.6}
                        max={1.6}
                        step={0.02}
                        value={effectiveTypo?.scaleX || 1}
                        onChange={(e) => updateTargetTypography({ scaleX: Number(e.target.value) })}
                      />
                    </div>
                    <div className="ms-field">
                      <label className="ms-label">
                        <span>Tinggi (Scale Y)</span>
                        <EditableNumberValue
                          value={effectiveTypo?.scaleY || 1}
                          min={0.6}
                          max={1.6}
                          step={0.02}
                          factor={100}
                          unit="%"
                          onChange={(val) => updateTargetTypography({ scaleY: val })}
                        />
                      </label>
                      <input
                        className="ms-range"
                        type="range"
                        min={0.6}
                        max={1.6}
                        step={0.02}
                        value={effectiveTypo?.scaleY || 1}
                        onChange={(e) => updateTargetTypography({ scaleY: Number(e.target.value) })}
                      />
                    </div>
                  </div>

                  <div className="ms-field-row">
                    <div className="ms-field">
                      <label className="ms-label">
                        <span>Tracking</span>
                        <EditableNumberValue
                          value={effectiveTypo?.letterSpacing ?? 2}
                          min={-4}
                          max={30}
                          step={1}
                          unit="px"
                          onChange={(val) => updateTargetTypography({ letterSpacing: val })}
                        />
                      </label>
                      <input
                        className="ms-range"
                        type="range"
                        min={-4}
                        max={30}
                        value={effectiveTypo?.letterSpacing ?? 2}
                        onChange={(e) => updateTargetTypography({ letterSpacing: Number(e.target.value) })}
                      />
                    </div>
                    <div className="ms-field">
                      <label className="ms-label">
                        <span>Line Height</span>
                        <EditableNumberValue
                          value={effectiveTypo?.lineHeight ?? 1.1}
                          min={0.8}
                          max={1.7}
                          step={0.02}
                          decimals={2}
                          onChange={(val) => updateTargetTypography({ lineHeight: val })}
                        />
                      </label>
                      <input
                        className="ms-range"
                        type="range"
                        min={0.8}
                        max={1.7}
                        step={0.02}
                        value={effectiveTypo?.lineHeight ?? 1.1}
                        onChange={(e) => updateTargetTypography({ lineHeight: Number(e.target.value) })}
                      />
                    </div>
                  </div>

                  <div className="ms-field">
                    <label className="ms-label">
                      <span>Warna Teks</span>
                    </label>
                    <div className="ms-color-row">
                      <input
                        className="ms-color-input"
                        type="color"
                        value={effectiveTypo?.color || "#ffffff"}
                        onChange={(e) => updateTargetTypography({ color: e.target.value })}
                      />
                      <div className="ms-swatches">
                        {COLOR_SWATCHES.map((hex) => (
                          <button
                            key={`tc-${hex}`}
                            type="button"
                            className="ms-swatch"
                            style={{ background: hex }}
                            onClick={() => updateTargetTypography({ color: hex })}
                            title={`Warna Teks: ${hex}`}
                          />
                        ))}
                      </div>
                      <span className="ms-color-hex">{effectiveTypo?.color}</span>
                    </div>
                  </div>

                  <div className="ms-field">
                    <label className="ms-label">
                      <span>Warna Hero (Kata ★)</span>
                    </label>
                    <div className="ms-color-row">
                      <input
                        className="ms-color-input"
                        type="color"
                        value={effectiveTypo?.accentColor || "#facc15"}
                        onChange={(e) => updateTargetTypography({ accentColor: e.target.value })}
                      />
                      <div className="ms-swatches">
                        {COLOR_SWATCHES.map((hex) => (
                          <button
                            key={`hc-${hex}`}
                            type="button"
                            className="ms-swatch"
                            style={{ background: hex }}
                            onClick={() => updateTargetTypography({ accentColor: hex })}
                            title={`Warna Hero: ${hex}`}
                          />
                        ))}
                      </div>
                      <span className="ms-color-hex">{effectiveTypo?.accentColor}</span>
                    </div>
                  </div>
                </div>

                {/* Animation & Effects */}
                <div className="ms-prop-section">
                  <div className="ms-prop-title">Animasi & Efek</div>
                  <div className="ms-field">
                    <label className="ms-label"><span>Animasi Masuk</span></label>
                    <FavoriteSelect
                      value={effectiveAnim?.entranceType || "blur-rise"}
                      onChange={(nextEntrance) => {
                        const legacy = getLegacyPresetByEntranceId(nextEntrance);
                        updateTargetAnimation(
                          {
                            entranceType: nextEntrance,
                            ...(legacy ? { unit: mapLegacyTargetToUnit(legacy.target) } : {})
                          },
                          { autoReplay: true }
                        );
                      }}
                      categories={entranceSelectData.categories}
                      itemsById={entranceSelectData.itemsById}
                      favoriteIds={favorites.entrance || []}
                      onToggleFavorite={(id) => toggleFavorite("entrance", id)}
                      ariaLabel="Pilih Animasi Masuk"
                      previewMode="motion"
                      previewOptions={{ field: "entrance", activeSlide, selectedPhraseIdx, previewBg }}
                    />
                  </div>

                  <div className="ms-field">
                    <label className="ms-label"><span>Unit Animasi</span></label>
                    <select
                      className="ms-select"
                      value={effectiveAnim?.unit || "word"}
                      onChange={(e) =>
                        updateTargetAnimation({ unit: e.target.value }, { autoReplay: true })
                      }
                    >
                      <option value="char">Per Karakter (Huruf)</option>
                      <option value="word">Per Kata</option>
                      <option value="line">Per Baris</option>
                    </select>
                  </div>
                  <div className="ms-field-row">
                    <div className="ms-field">
                      <label className="ms-label"><span>Easing Graph</span></label>
                      <FavoriteSelect
                        value={effectiveAnim?.easing || "snappy-pop"}
                        onChange={(val) =>
                          updateTargetAnimation({ easing: val }, { autoReplay: true })
                        }
                        categories={easingSelectData.categories}
                        itemsById={easingSelectData.itemsById}
                        favoriteIds={favorites.easing || []}
                        onToggleFavorite={(id) => toggleFavorite("easing", id)}
                        ariaLabel="Pilih Easing Graph"
                        previewMode="motion"
                        previewOptions={{ field: "easing", activeSlide, selectedPhraseIdx, previewBg }}
                      />
                    </div>
                    <div className="ms-field">
                      <label className="ms-label"><span>Idle Expression</span></label>
                      <FavoriteSelect
                        value={activeSlide.idle?.type || "none"}
                        onChange={(val) =>
                          updateActiveSlide((s) => ({
                            ...s,
                            idle: { ...(s.idle || { intensity: 0.35 }), type: val }
                          }))
                        }
                        categories={idleSelectData.categories}
                        itemsById={idleSelectData.itemsById}
                        favoriteIds={favorites.idle || []}
                        onToggleFavorite={(id) => toggleFavorite("idle", id)}
                        ariaLabel="Pilih Idle Expression"
                        previewMode="motion"
                        previewOptions={{ field: "idle", activeSlide, selectedPhraseIdx, previewBg }}
                      />
                    </div>
                  </div>

                  <div className="ms-field-row">
                    <div className="ms-field">
                      <label className="ms-label">
                        <span>Deep Glow</span>
                        <EditableNumberValue
                          value={effectiveEffects?.glowIntensity ?? 0}
                          min={0}
                          max={70}
                          step={1}
                          onChange={(val) => updateTargetEffects({ glowIntensity: val })}
                        />
                      </label>
                      <input
                        className="ms-range"
                        type="range"
                        min={0}
                        max={70}
                        value={effectiveEffects?.glowIntensity ?? 0}
                        onChange={(e) => updateTargetEffects({ glowIntensity: Number(e.target.value) })}
                      />
                    </div>
                    <div className="ms-field">
                      <label className="ms-label">
                        <span>RGB Split</span>
                        <EditableNumberValue
                          value={effectiveEffects?.rgbSplit ?? 0}
                          min={0}
                          max={24}
                          step={0.5}
                          decimals={1}
                          unit="px"
                          onChange={(val) => updateTargetEffects({ rgbSplit: val })}
                        />
                      </label>
                      <input
                        className="ms-range"
                        type="range"
                        min={0}
                        max={24}
                        step={0.5}
                        value={effectiveEffects?.rgbSplit ?? 0}
                        onChange={(e) => updateTargetEffects({ rgbSplit: Number(e.target.value) })}
                      />
                    </div>
                  </div>

                  <div className="ms-field-row">
                    <div className="ms-field">
                      <label className="ms-label">
                        <span>Turbulent</span>
                        <EditableNumberValue
                          value={effectiveEffects?.turbulenceAmount ?? 0}
                          min={0}
                          max={45}
                          step={1}
                          onChange={(val) => updateTargetEffects({ turbulenceAmount: val })}
                        />
                      </label>
                      <input
                        className="ms-range"
                        type="range"
                        min={0}
                        max={45}
                        value={effectiveEffects?.turbulenceAmount ?? 0}
                        onChange={(e) => updateTargetEffects({ turbulenceAmount: Number(e.target.value) })}
                      />
                    </div>
                    <div className="ms-field">
                      <label className="ms-label">
                        <span>Echo Stack</span>
                        <EditableNumberValue
                          value={effectiveEffects?.echoCount ?? 0}
                          min={0}
                          max={4}
                          step={1}
                          onChange={(val) => updateTargetEffects({ echoCount: val })}
                        />
                      </label>
                      <input
                        className="ms-range"
                        type="range"
                        min={0}
                        max={4}
                        value={effectiveEffects?.echoCount ?? 0}
                        onChange={(e) => updateTargetEffects({ echoCount: Number(e.target.value) })}
                      />
                    </div>
                  </div>

                  <div className="ms-field-row">
                    <div className="ms-field">
                      <label className="ms-label">
                        <span>Metallic Sheen</span>
                        <EditableNumberValue
                          value={effectiveEffects?.sheenIntensity || 0}
                          min={0}
                          max={1}
                          step={0.05}
                          factor={100}
                          unit="%"
                          onChange={(val) => updateTargetEffects({ sheenIntensity: val })}
                        />
                      </label>
                      <input
                        className="ms-range"
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={effectiveEffects?.sheenIntensity || 0}
                        onChange={(e) => updateTargetEffects({ sheenIntensity: Number(e.target.value) })}
                      />
                    </div>
                    <div className="ms-field">
                      <label className="ms-label">
                        <span>Motion Blur</span>
                        <EditableNumberValue
                          value={effectiveEffects?.motionBlur || 0}
                          min={0}
                          max={1}
                          step={0.05}
                          factor={100}
                          unit="%"
                          onChange={(val) => updateTargetEffects({ motionBlur: val })}
                        />
                      </label>
                      <input
                        className="ms-range"
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={effectiveEffects?.motionBlur || 0}
                        onChange={(e) => updateTargetEffects({ motionBlur: Number(e.target.value) })}
                      />
                    </div>
                  </div>
                  <div className="ms-field-row">
                    <div className="ms-field">
                      <label className="ms-label">
                        <span>Light Rays</span>
                        <EditableNumberValue
                          value={effectiveEffects?.lightRays || 0}
                          min={0}
                          max={1}
                          step={0.05}
                          factor={100}
                          unit="%"
                          onChange={(val) => updateTargetEffects({ lightRays: val })}
                        />
                      </label>
                      <input
                        className="ms-range"
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={effectiveEffects?.lightRays || 0}
                        onChange={(e) => updateTargetEffects({ lightRays: Number(e.target.value) })}
                      />
                    </div>
                    <div className="ms-field">
                      <label className="ms-label">
                        <span>Energy Sparks</span>
                        <EditableNumberValue
                          value={effectiveEffects?.accentSparks || 0}
                          min={0}
                          max={1}
                          step={0.05}
                          factor={100}
                          unit="%"
                          onChange={(val) => updateTargetEffects({ accentSparks: val })}
                        />
                      </label>
                      <input
                        className="ms-range"
                        type="range"
                        min={0}
                        max={1}
                        step={0.05}
                        value={effectiveEffects?.accentSparks || 0}
                        onChange={(e) => updateTargetEffects({ accentSparks: Number(e.target.value) })}
                      />
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
          {activeSong && activeSlide && (
            <div className="ms-panel-footer">
              <div className="ms-split-btn" ref={applyMenuRef}>
                <button
                  type="button"
                  className="ms-btn ms-btn-primary ms-split-main"
                  onClick={handleApplyActiveSlideSettingsToAll}
                  disabled={renderBusy || (activeSong.slides?.length || 0) <= 1}
                  title={`Salin pengaturan slide ini${applyIncludeTimeline ? " (+ durasi & timebar)" : ""} ke semua slide lain`}
                >
                  Terapkan ke Semua Slide
                </button>
                <button
                  type="button"
                  className={`ms-btn ms-btn-primary ms-split-toggle ${showApplyMenu ? "active" : ""}`}
                  onClick={() => setShowApplyMenu((v) => !v)}
                  disabled={renderBusy || (activeSong.slides?.length || 0) <= 1}
                  title="Pilih target slide tujuan (misal posisi sama di bait lain)"
                  aria-label="Opsi Terapkan Pengaturan Slide"
                >
                  ▴
                </button>
              </div>
              {showApplyMenu &&
                applyMenuPos &&
                createPortal(
                  <div
                    ref={applyDropdownRef}
                    className="ms-export-dropdown ms-apply-dropdown"
                    role="menu"
                    style={{
                      position: "fixed",
                      bottom: `${applyMenuPos.bottom}px`,
                      right: `${applyMenuPos.right}px`,
                      minWidth: `${applyMenuPos.width}px`
                    }}
                  >
                    <div className="ms-export-section-label">Terapkan Pengaturan Slide #{activeSlideIdx + 1}</div>
                    <button
                      type="button"
                      className="ms-export-item"
                      disabled={versePositionMatch.targetIndices.length === 0}
                      onClick={() => {
                        setShowApplyMenu(false);
                        handleApplyActiveSlideSettings({
                          targetIndices: versePositionMatch.targetIndices,
                          includeTimeline: applyIncludeTimeline,
                          scopeLabel: `Slide #${versePositionMatch.posInGroup} di ${versePositionMatch.targetGroupNames.join(", ")}`
                        });
                      }}
                      title={
                        versePositionMatch.targetIndices.length > 0
                          ? `Terapkan ke Slide #${versePositionMatch.posInGroup} di ${versePositionMatch.targetGroupNames.join(", ")}`
                          : "Tidak ditemukan bait/grup sejenis lain pada posisi slide ini"
                      }
                    >
                      <span>
                        Posisi Sama di Bait Lain
                        {versePositionMatch.targetIndices.length > 0 && (
                          <span className="ms-apply-subhint">
                            Slide #{versePositionMatch.posInGroup} · {versePositionMatch.targetGroupNames.join(", ")}
                          </span>
                        )}
                      </span>
                      <small>
                        {versePositionMatch.targetIndices.length > 0
                          ? `${versePositionMatch.targetIndices.length} slide`
                          : "—"}
                      </small>
                    </button>
                    <button
                      type="button"
                      className="ms-export-item"
                      onClick={() => {
                        setShowApplyMenu(false);
                        handleApplyActiveSlideSettingsToAll();
                      }}
                    >
                      <span>Semua Slide di Lagu Ini</span>
                      <small>{Math.max(0, (activeSong.slides?.length || 1) - 1)} slide</small>
                    </button>
                    <button
                      type="button"
                      className="ms-export-item"
                      onClick={() => {
                        setShowApplyMenu(false);
                        openApplyTargetModal();
                      }}
                    >
                      <span>Pilih Slide Tertentu...</span>
                      <small>Manual</small>
                    </button>
                    <div className="ms-export-divider" />
                    <label className="ms-apply-checkbox-row">
                      <input
                        type="checkbox"
                        checked={applyIncludeTimeline}
                        onChange={(e) => setApplyIncludeTimeline(e.target.checked)}
                      />
                      <span>Sertakan durasi &amp; timebar</span>
                    </label>
                  </div>,
                  document.body
                )}
            </div>
          )}
        </aside>
      </div>

      {isDraggingAudio && (
        <div className="ms-audio-dropzone">
          <div className="ms-audio-dropzone-box">
            Lepaskan file .lyricpack atau audio di sini
            <small>Mendukung Paket Lagu (.lyricpack) atau Audio/Video (MP3, M4A, WAV, FLAC, OGG, MP4, MOV, WebM)</small>
          </div>
        </div>
      )}

      {/* Hidden synced HTML5 audio player for per-slide editing & full-song preview */}
      <audio
        ref={audioRef}
        src={activeSong?.audioUrl || undefined}
        preload="auto"
        onLoadedMetadata={(e) => {
          const d = e.currentTarget.duration;
          if (Number.isFinite(d) && d > 0) setFullAudioDuration(d);
        }}
        onTimeUpdate={(e) => {
          const el = e.currentTarget;
          const cur = el.currentTime || 0;

          // Strictly clamp audio to the active slide's [start .. end] whenever NOT in full-song playback mode
          if (!fullAudioPlayingRef.current) {
            const curSong = songsRef.current.find((s) => s.songId === activeSongIdRef.current);
            const curSlide = curSong?.slides?.[activeSlideIdxRef.current] || null;
            if (curSlide) {
              const slideStart = Math.max(0, Number(curSlide.audioStartSec || 0));
              const slideDur = Math.max(1.2, Number(curSlide.totalDurationSec || 4.5));
              const slideEnd = slideStart + slideDur;
              if (cur >= slideEnd - 0.04) {
                if (isLoopingRef.current) {
                  try {
                    el.currentTime = slideStart;
                  } catch (_) { }
                  currentTimeRef.current = 0;
                  setFullAudioTime(slideStart);
                  return;
                }
                try {
                  el.pause();
                  el.currentTime = slideEnd;
                } catch (_) { }
                currentTimeRef.current = slideDur;
                setFullAudioTime(slideEnd);
                if (isPlayingRef.current) setIsPlaying(false);
                return;
              }
            }
          }

          if (fullAudioPlayingRef.current || isPlayingRef.current) {
            setFullAudioTime(cur);
          }
        }}
        onEnded={() => {
          if (fullAudioPlaying) setFullAudioPlaying(false);
        }}
        style={{ display: "none" }}
      />

      {exportModalOpen &&
        createPortal(
          <div
            className="ms-modal-backdrop"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setExportModalOpen(false);
            }}
          >
            <div className="ms-modal-card" role="dialog" aria-modal="true" aria-label="Export Paket Lagu">
              <div className="ms-modal-header">
                <h3>Export Paket Lagu (.lyricpack)</h3>
                <button
                  type="button"
                  className="ms-modal-close"
                  onClick={() => setExportModalOpen(false)}
                  aria-label="Tutup"
                >
                  ✕
                </button>
              </div>

              <div className="ms-modal-body">
                <div className="ms-field" style={{ marginBottom: 10 }}>
                  <label className="ms-label">
                    <span>Nama File Paket</span>
                  </label>
                  <input
                    type="text"
                    className="ms-modal-input"
                    value={exportPackName}
                    onChange={(e) => setExportPackName(e.target.value)}
                    placeholder="Contoh: Paket_Ibadah_Minggu"
                  />
                </div>

                <div className="ms-modal-select-bar">
                  <span>
                    Terpilih: <b>{exportSelectedIds.length}</b> dari {songs.length} lagu
                  </span>
                  <div className="ms-modal-select-actions">
                    <button
                      type="button"
                      className="ms-btn ms-btn-sm"
                      onClick={() => setExportSelectedIds(songs.map((s) => s.songId))}
                    >
                      Pilih Semua
                    </button>
                    <button
                      type="button"
                      className="ms-btn ms-btn-sm"
                      onClick={() => setExportSelectedIds([])}
                    >
                      Bersihkan
                    </button>
                  </div>
                </div>

                <div className="ms-modal-song-list">
                  {songs.map((song) => {
                    const checked = exportSelectedIds.includes(song.songId);
                    return (
                      <label
                        key={song.songId}
                        className={`ms-modal-song-row ${checked ? "checked" : ""}`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            setExportSelectedIds((prev) =>
                              prev.includes(song.songId)
                                ? prev.filter((id) => id !== song.songId)
                                : [...prev, song.songId]
                            );
                          }}
                        />
                        <span className="ms-modal-song-title">{song.title}</span>
                        <span className="ms-modal-song-meta">
                          {song.slides?.length || 0} slide
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="ms-modal-footer">
                <button
                  type="button"
                  className="ms-btn ms-btn-sm"
                  onClick={() => setExportModalOpen(false)}
                >
                  Batal
                </button>
                <button
                  type="button"
                  className="ms-btn ms-btn-sm ms-btn-primary"
                  disabled={exportSelectedIds.length === 0}
                  onClick={() =>
                    handleExportPack({
                      customSongIds: exportSelectedIds,
                      customPackName: exportPackName
                    })
                  }
                >
                  Export {exportSelectedIds.length} Lagu (.lyricpack)
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {applyModalOpen &&
        activeSong &&
        createPortal(
          <div
            className="ms-modal-backdrop"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setApplyModalOpen(false);
            }}
          >
            <div className="ms-modal-card" role="dialog" aria-modal="true" aria-label="Pilih Slide Tujuan">
              <div className="ms-modal-header">
                <h3>Terapkan Slide #{activeSlideIdx + 1} ke Slide Pilihan</h3>
                <button
                  type="button"
                  className="ms-modal-close"
                  onClick={() => setApplyModalOpen(false)}
                  aria-label="Tutup"
                >
                  ✕
                </button>
              </div>

              <div className="ms-modal-body">
                <div className="ms-modal-select-bar">
                  <span>
                    Terpilih: <b>{applySelectedIndices.length}</b> slide
                  </span>
                  <div className="ms-modal-select-actions">
                    {versePositionMatch.targetIndices.length > 0 && (
                      <button
                        type="button"
                        className="ms-btn ms-btn-sm"
                        onClick={() => setApplySelectedIndices(versePositionMatch.targetIndices)}
                      >
                        Posisi Bait Sama
                      </button>
                    )}
                    <button
                      type="button"
                      className="ms-btn ms-btn-sm"
                      onClick={() =>
                        setApplySelectedIndices(
                          (activeSong.slides || [])
                            .map((_, idx) => idx)
                            .filter((idx) => idx !== activeSlideIdx)
                        )
                      }
                    >
                      Pilih Semua
                    </button>
                    <button
                      type="button"
                      className="ms-btn ms-btn-sm"
                      onClick={() => setApplySelectedIndices([])}
                    >
                      Bersihkan
                    </button>
                  </div>
                </div>

                <div className="ms-modal-song-list">
                  {(activeSong.slides || []).map((slide, idx) => {
                    if (idx === activeSlideIdx) return null;
                    const checked = applySelectedIndices.includes(idx);
                    const firstLine = String(slide.text || "").split("\n")[0] || "(Kosong)";
                    return (
                      <label
                        key={slide.slideId || idx}
                        className={`ms-modal-song-row ${checked ? "checked" : ""}`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => {
                            setApplySelectedIndices((prev) =>
                              prev.includes(idx)
                                ? prev.filter((i) => i !== idx)
                                : [...prev, idx]
                            );
                          }}
                        />
                        <span className="ms-modal-song-title">
                          #{idx + 1} · {firstLine}
                        </span>
                        <span className="ms-modal-song-meta">
                          {slide.groupName || "Slide"}
                        </span>
                      </label>
                    );
                  })}
                </div>

                <label className="ms-apply-checkbox-row" style={{ padding: "4px 2px 0" }}>
                  <input
                    type="checkbox"
                    checked={applyIncludeTimeline}
                    onChange={(e) => setApplyIncludeTimeline(e.target.checked)}
                  />
                  <span>Sertakan durasi &amp; timebar (sama persis, hanya beda kata)</span>
                </label>
              </div>

              <div className="ms-modal-footer">
                <button
                  type="button"
                  className="ms-btn ms-btn-sm"
                  onClick={() => setApplyModalOpen(false)}
                >
                  Batal
                </button>
                <button
                  type="button"
                  className="ms-btn ms-btn-sm ms-btn-primary"
                  disabled={applySelectedIndices.length === 0}
                  onClick={() =>
                    handleApplyActiveSlideSettings({
                      targetIndices: applySelectedIndices,
                      includeTimeline: applyIncludeTimeline
                    })
                  }
                >
                  Terapkan ke {applySelectedIndices.length} Slide
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}

      {/* Preview-top floating toast is rendered inside .ms-canvas-frame */}
    </div>
  );
}
