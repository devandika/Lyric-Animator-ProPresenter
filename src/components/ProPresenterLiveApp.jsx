import { useState, useEffect, useRef, useCallback, lazy, Suspense } from "react";
import { createPortal } from "react-dom";
import { ErrorBoundary } from "./ErrorBoundary";
import { ProPresenterConnector } from "../lib/propresenterConnector";
import { VALID_TEXT_EFFECT_IDS } from "../lib/textEffectEngine";
import { resolveShortcutAction } from "../lib/shortcutConfig";
import { VALID_PRESET_IDS } from "../lib/appConfig";
import {
  loadProfilesState,
  getActiveProfile,
  updateActiveProfileConfig,
  switchProfile,
  createProfile,
  renameProfile,
  deleteProfile,
  serializeProfileForExport,
  importProfileFromJson,
  getSongKeyFromMeta,
  findSongPresetInProfile,
  resolveConfigForProfileAndSong,
  removeSongPresetFromActiveProfile,
  clearAllSongPresetsInActiveProfile
} from "../lib/profileManager";
import { useCountdownControl } from "../hooks/useCountdownControl";
import { useMultiOutputs } from "../hooks/useMultiOutputs";
import {
  DEFAULT_OUTPUT_ID,
  buildSingleOutputIdentifyPayload,
  findDuplicateDisplayConflicts,
  getOutputConnectionConfig,
  resolveOutputDisplay,
  resolveOutputLookScreen
} from "../lib/outputRouter";
export { ProjectorOutputView } from "./ProjectorOutputView";
import { SettingsView } from "./SettingsView";
import {
  ThemedLyricStage,
  doesThemeHaveSlideMedia,
  doesThemeHaveSlideVideo
} from "./ThemedLyricStage";
import { MediaLayer } from "./MediaLayer";
import { PropsLayer } from "./PropsLayer";
import { VideoInputLayer } from "./VideoInputLayer";
import {
  loadVideoInputConfig,
  saveVideoInputConfig
} from "../lib/videoInputConfig";
import { VideoDurationBar } from "./VideoDurationBar";
import {
  extractVideoDisplayName,
  isVideoPathOrUrl,
  resolveEffectiveVideoPlayback
} from "../lib/videoPlaybackState";
import {
  MotionLyricOverlay,
  resolveMotionClipFromIndex
} from "./motion/MotionLyricOverlay";

const LazyMotionStudioView = lazy(() =>
  import("./motion/MotionStudioView").then((m) => ({
    default: m.MotionStudioView
  }))
);
import {
  createMediaLatchState,
  reconcileActiveBackgroundMedia,
  resetMediaLatchState
} from "../lib/mediaLayerLatch";
import { FavoriteSelect } from "./FavoriteSelect";
import { RemoteQrModal } from "./RemoteQrModal";
import { UserGuideModal } from "./UserGuideModal";
import { ProfileActionModal } from "./ProfileActionModal";
import { UpdateModal } from "./UpdateModal";
import { PresetDropzoneOverlay } from "./PresetDropzoneOverlay";
import { formatCountdownTime } from "./CountdownOverlay";
import { Slider } from "./ui/Slider";
import { isScriptureSlide, resolveEffectiveSlideConfig } from "../lib/smartScriptureDetector";
import {
  clearSkippedUpdateVersion,
  normalizeVersion,
  shouldShowStartupUpdateModal,
  skipUpdateVersion
} from "../lib/updateManager";
import {
  getAllAnimationPresets,
  getAllAnimationCategories,
  getAllTextEffectPresets,
  getAllTextEffectCategories
} from "../lib/customPresetManager";
import appIconUrl from "../assets/app-icon.svg";

const PROPRESENTER_HOST = "127.0.0.1";
const PROPRESENTER_PORT = 50001;

function normalizeProUuid(val) {
  return String(val || "").trim().toLowerCase();
}

function findMatchingLookScreen(lookScreens, audienceScreens, targetIdx) {
  if (!Array.isArray(lookScreens) || lookScreens.length === 0) return null;
  const selectedScreen = Array.isArray(audienceScreens) ? audienceScreens[targetIdx] : null;
  if (selectedScreen) {
    const targetUuid = normalizeProUuid(selectedScreen.uuid);
    if (targetUuid) {
      const byUuid = lookScreens.find(
        (ls) => normalizeProUuid(ls?.id?.uuid || ls?.uuid || ls?.screen_uuid) === targetUuid
      );
      if (byUuid) return byUuid;
    }
    const targetName = String(selectedScreen.name || "").trim().toLowerCase();
    if (targetName) {
      const byName = lookScreens.find(
        (ls) => String(ls?.id?.name || ls?.name || "").trim().toLowerCase() === targetName
      );
      if (byName) return byName;
    }
  }
  return lookScreens[targetIdx] || lookScreens[0] || null;
}

function extractLookThemeSlideUuid(lookScr) {
  if (!lookScr) return "";
  const raw = lookScr.presentation;
  if (!raw) return "";
  if (typeof raw === "string") {
    const clean = raw.trim();
    if (clean.includes(":")) {
      const parts = clean.split(":").map((s) => s.trim()).filter(Boolean);
      return parts[parts.length - 1] || "";
    }
    return clean;
  }
  if (typeof raw === "object") {
    return String(raw.slide?.uuid || raw.id?.uuid || raw.uuid || "").trim();
  }
  return "";
}

function findFirstSlideVideoName(info) {
  if (!info) return "";
  const lists = [info.cueMediaElements || [], info.layout?.elements || []];
  for (const list of lists) {
    for (const el of list) {
      const fill = el?.fill;
      if (!fill || fill.type !== "media" || fill.enabled === false) continue;
      if (fill.mediaType === "video" || isVideoPathOrUrl(fill.fileUrl || fill.sourceFilePath)) {
        const name = extractVideoDisplayName(fill);
        if (name) return name;
      }
    }
  }
  return "";
}

function isSameTelemetrySample(prev, next) {
  if (!prev && !next) return true;
  if (!prev || !next) return false;
  if (
    prev.name !== next.name ||
    prev.isPlaying !== next.isPlaying ||
    Math.floor(prev.duration || 0) !== Math.floor(next.duration || 0) ||
    Math.floor((prev.currentTime || 0) * 4) !== Math.floor((next.currentTime || 0) * 4)
  ) {
    return false;
  }
  // Allow periodic heartbeat (~1s) so a paused active video never expires as stale.
  return typeof prev.updatedAt === "number" && typeof next.updatedAt === "number"
    ? next.updatedAt - prev.updatedAt < 1000
    : true;
}

function OffTransitionSegment({ value, disabled, toolbar = false, onChange }) {
  const mode = value === "cut" ? "cut" : "fade";
  return (
    <div
      className={`off-mode-segment ${toolbar ? "toolbar" : ""} ${disabled ? "disabled" : ""}`}
      role="group"
      aria-label="Mode transisi saat Animasi Off"
    >
      <button
        type="button"
        disabled={disabled}
        className={`btn-off-mode ${mode === "fade" ? "active" : ""}`}
        onClick={() => onChange("fade")}
        title={
          disabled
            ? "Matikan tombol Animasi untuk memilih Fade / Cut"
            : "Crossfade halus antar slide tanpa jeda kosong"
        }
        aria-pressed={mode === "fade"}
      >
        Fade
      </button>
      <button
        type="button"
        disabled={disabled}
        className={`btn-off-mode ${mode === "cut" ? "active" : ""}`}
        onClick={() => onChange("cut")}
        title={
          disabled
            ? "Matikan tombol Animasi untuk memilih Fade / Cut"
            : "Pindah langsung tanpa transisi (Cut)"
        }
        aria-pressed={mode === "cut"}
      >
        Cut
      </button>
    </div>
  );
}

export function ProPresenterLiveApp() {
  const [profilesState, setProfilesState] = useState(loadProfilesState);
  const [config, setConfig] = useState(() => getActiveProfile(loadProfilesState()).config);
  const [profileModalState, setProfileModalState] = useState({
    isOpen: false,
    mode: "new",
    initialValue: ""
  });
  const [connStatus, setConnStatus] = useState({
    connected: false,
    message: "Siap menghubungkan"
  });
  const [currentSlideText, setCurrentSlideText] = useState("");
  const [nextSlideText, setNextSlideText] = useState("");
  const [defaultScreenUuid, setDefaultScreenUuid] = useState("");
  const [proMeta, setProMeta] = useState({
    audienceScreens: [],
    lookName: "",
    lookScreens: [],
    layers: {
      video_input: false,
      media: false,
      slide: true,
      announcements: false,
      props: false,
      messages: false,
      audio: false
    },
    activeMediaItem: null,
    activeProps: [],
    stageMessage: "",
    announcementActive: null,
    presentationPath: "",
    presentationName: "",
    presentationId: "",
    cueUuid: "",
    slideLayerActive: true,
    currSlideGroup: "",
    slidePosition: null,
    prevSlide: null,
    afterSlide: null
  });
  const [themeInfo, setThemeInfo] = useState(null);
  const [activeMedia, setActiveMedia] = useState(null);
  const [propRenderState, setPropRenderState] = useState({
    layouts: [],
    liveText: "",
    cueTextBoxes: []
  });
  const activePropLayouts = propRenderState.layouts;
  const [layerTransitions, setLayerTransitions] = useState({ media: null, slide: null });
  const [proVideoTransport, setProVideoTransport] = useState(null);
  const [localVideoTelemetry, setLocalVideoTelemetry] = useState({ media: null, slide: null });
  const [remoteVideoTelemetry, setRemoteVideoTelemetry] = useState({ media: null, slide: null });
  const [videoInputConfig, setVideoInputConfig] = useState(() => loadVideoInputConfig());
  const videoInputConfigRef = useRef(videoInputConfig);
  videoInputConfigRef.current = videoInputConfig;
  const [videoInputStatusByWindow, setVideoInputStatusByWindow] = useState({});

  // Windows Physical Displays & Output Live State
  const [screensList, setScreensList] = useState([]);
  const [selectedScreenIndex, setSelectedScreenIndex] = useState(1);
  const [isProjectorLive, setIsProjectorLive] = useState(false);
  const [outputMenuOpen, setOutputMenuOpen] = useState(false);
  const [identifyingOutputId, setIdentifyingOutputId] = useState("");
  const [settingsInitialTab, setSettingsInitialTab] = useState("connection");
  const [isLivePopoutOpen, setIsLivePopoutOpen] = useState(false);
  const [showLocalPreviewWhileLive, setShowLocalPreviewWhileLive] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showRemoteModal, setShowRemoteModal] = useState(false);
  const [remoteClientCount, setRemoteClientCount] = useState(0);
  const [showGuideModal, setShowGuideModal] = useState(false);
  const [showCountdownModal, setShowCountdownModal] = useState(false);

  // Auto-Update State (electron-updater via GitHub Releases)
  const [updateState, setUpdateState] = useState({
    status: "idle",
    currentVersion: "2.2.0",
    isPackaged: false,
    version: "",
    releaseNotes: "",
    releaseDate: "",
    progress: null,
    error: "",
    source: "startup"
  });
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const dismissedUpdateVersionRef = useRef("");

  useEffect(() => {
    if (!isProjectorLive && !isLivePopoutOpen) {
      setShowLocalPreviewWhileLive(false);
    }
  }, [isProjectorLive, isLivePopoutOpen]);

  const isExternalStageActive = isProjectorLive || isLivePopoutOpen;
  const basePauseLocalStageForGpu = isExternalStageActive && !showLocalPreviewWhileLive;
  const pauseLocalStageForGpuRef = useRef(basePauseLocalStageForGpu);

  useEffect(() => {
    if (!isExternalStageActive) {
      setRemoteVideoTelemetry({ media: null, slide: null });
      setVideoInputStatusByWindow((prev) =>
        "main" in prev ? { main: prev.main } : {}
      );
    }
  }, [isExternalStageActive]);

  const handleLocalMediaTelemetry = useCallback((telemetry) => {
    if (pauseLocalStageForGpuRef.current) return;
    setLocalVideoTelemetry((prev) =>
      isSameTelemetrySample(prev.media, telemetry) ? prev : { ...prev, media: telemetry }
    );
  }, []);

  const handleLocalSlideTelemetry = useCallback((telemetry) => {
    if (pauseLocalStageForGpuRef.current) return;
    setLocalVideoTelemetry((prev) =>
      isSameTelemetrySample(prev.slide, telemetry) ? prev : { ...prev, slide: telemetry }
    );
  }, []);

  useEffect(() => {
    const api = window.electronAPI;
    if (!api) return undefined;

    const applyNextUpdateState = (next) => {
      if (!next || typeof next !== "object") return;
      setUpdateState((prev) => ({ ...prev, ...next }));
      const nextVer = normalizeVersion(next.version);
      if (
        shouldShowStartupUpdateModal(next) &&
        nextVer &&
        dismissedUpdateVersionRef.current !== nextVer
      ) {
        setShowUpdateModal(true);
      }
    };

    if (api.getUpdateState) {
      api
        .getUpdateState()
        .then((st) => applyNextUpdateState(st))
        .catch(() => {});
    } else if (api.getAppVersion) {
      api
        .getAppVersion()
        .then((ver) => {
          if (ver) setUpdateState((prev) => ({ ...prev, currentVersion: ver }));
        })
        .catch(() => {});
    }

    if (api.onUpdateStatus) {
      return api.onUpdateStatus(applyNextUpdateState);
    }
    return undefined;
  }, []);

  const handleCheckForUpdates = useCallback(async () => {
    if (!window.electronAPI?.checkForUpdates) {
      setUpdateState((prev) => ({
        ...prev,
        status: "error",
        source: "manual",
        error: "Auto-update hanya tersedia di aplikasi desktop Electron."
      }));
      return;
    }
    await window.electronAPI.checkForUpdates();
  }, []);

  const handleDownloadUpdate = useCallback(async () => {
    if (!window.electronAPI?.downloadUpdate) return;
    if (updateState?.version) {
      clearSkippedUpdateVersion(updateState.version);
    }
    await window.electronAPI.downloadUpdate();
  }, [updateState?.version]);

  const handleQuitAndInstall = useCallback(() => {
    window.electronAPI?.quitAndInstall?.();
  }, []);

  const handleSkipUpdateVersion = useCallback((version) => {
    const norm = normalizeVersion(version);
    if (norm) {
      skipUpdateVersion(norm);
      dismissedUpdateVersionRef.current = norm;
    }
    setShowUpdateModal(false);
  }, []);

  const handleCloseUpdateModal = useCallback(() => {
    if (updateState?.version) {
      dismissedUpdateVersionRef.current = normalizeVersion(updateState.version);
    }
    setShowUpdateModal(false);
  }, [updateState?.version]);

  // Dynamic Custom Presets & Categories
  const [allAnimPresets, setAllAnimPresets] = useState(() => getAllAnimationPresets());
  const [allAnimCategories, setAllAnimCategories] = useState(() => getAllAnimationCategories());
  const [allTextEffects, setAllTextEffects] = useState(() => getAllTextEffectPresets());
  const [allTextEffectCategories, setAllTextEffectCategories] = useState(() => getAllTextEffectCategories());

  useEffect(() => {
    const handlePresetsUpdated = () => {
      setAllAnimPresets(getAllAnimationPresets());
      setAllAnimCategories(getAllAnimationCategories());
      setAllTextEffects(getAllTextEffectPresets());
      setAllTextEffectCategories(getAllTextEffectCategories());
    };
    window.addEventListener("propresenter_presets_updated", handlePresetsUpdated);
    return () => window.removeEventListener("propresenter_presets_updated", handlePresetsUpdated);
  }, []);

  const screenDetailsRef = useRef(null);
  const popupWindowRef = useRef(null);
  const popupWindowsMapRef = useRef(new Map());
  const livePopoutRef = useRef(null);
  const stageViewportRef = useRef(null);
  const outputDropdownRef = useRef(null);
  const outputMenuRef = useRef(null);
  const [outputMenuPos, setOutputMenuPos] = useState({ top: 52, right: 16 });
  const perOutputStateRef = useRef(new Map());

  const configuredOutputs = Array.isArray(config.outputs) && config.outputs.length > 0
    ? config.outputs
    : [{ id: DEFAULT_OUTPUT_ID, name: "Output Utama", enabled: true, displayId: "", displayIndex: selectedScreenIndex, connectionMode: "primary", proHost: "", proPort: 50001, customWorkspaceDir: "", proScreenUuid: "", proScreenIndex: config.propresenterScreenIndex ?? -1 }];
  const primaryOutput =
    configuredOutputs.find((o) => o.id === config.primaryPreviewOutputId) ||
    configuredOutputs[0];
  const primaryConnCfg = getOutputConnectionConfig(primaryOutput, config);
  const primaryOutputIdRef = useRef(primaryOutput.id);
  primaryOutputIdRef.current = primaryOutput.id;
  const primaryOutputRef = useRef(primaryOutput);
  primaryOutputRef.current = primaryOutput;
  const enabledOutputs = configuredOutputs.filter((o) => o.enabled !== false);
  const displayConflicts = findDuplicateDisplayConflicts(configuredOutputs, screensList);

  // Persistent BroadcastChannel & sync refs
  const broadcastChannelRef = useRef(null);
  const connectorRef = useRef(null);
  const currentSlideTextRef = useRef(currentSlideText);
  const configRef = useRef(config);
  const themeInfoRef = useRef(themeInfo);
  const wasScriptureSlideRef = useRef(false);
  const defaultScreenUuidRef = useRef(defaultScreenUuid);
  const layerStateRef = useRef({
    activeMedia: null,
    mediaTransition: null,
    slideTransition: null,
    stageMessage: "",
    showVideoInput: false,
    activePropLayouts: [],
    propLiveText: "",
    propCueTextBoxes: [],
    preloadMedia: []
  });
  const suppressedSlideKeyRef = useRef("");
  const lastThemeVersionRef = useRef("");
  const lastMediaKeyRef = useRef("");
  const lastLayerTransitionsKeyRef = useRef("");
  const resolvedMediaCacheRef = useRef(new Map());
  const resolvedPropsCacheRef = useRef(new Map());
  const mediaLatchRef = useRef(createMediaLatchState());
  const dispatchShortcutActionRef = useRef(null);
  const slideSyncSeqRef = useRef(0);
  const slideSyncInFlightRef = useRef(false);
  const latestLiveTextRef = useRef("");
  const themeDepsRef = useRef({
    presentationPath: "",
    themeSlideUuid: "",
    slideAllowed: true
  });

  currentSlideTextRef.current = currentSlideText;
  configRef.current = config;
  themeInfoRef.current = themeInfo;
  defaultScreenUuidRef.current = defaultScreenUuid;

  const safeBroadcast = useCallback((msg) => {
    try {
      if (!broadcastChannelRef.current) {
        broadcastChannelRef.current = new BroadcastChannel("propresenter_animator_channel");
      }
      broadcastChannelRef.current.postMessage(msg);
    } catch (e) {
      console.warn("BroadcastChannel error:", e);
    }
  }, []);

  const emitPrimaryBroadcast = useCallback(
    (msg) => {
      const targetId = primaryOutputIdRef.current || DEFAULT_OUTPUT_ID;
      const tagged =
        msg && (msg.type === "SLIDE_UPDATE" || msg.type === "THEME_UPDATE" || msg.type === "LAYER_STATE_UPDATE" || msg.type === "MOTION_CLIP_UPDATE")
          ? { ...msg, outputId: targetId, isPrimaryPreview: true }
          : msg;
      safeBroadcast(tagged);
    },
    [safeBroadcast]
  );

  const handleUpdateVideoInputConfig = useCallback(
    (nextCfg) => {
      const saved = saveVideoInputConfig(nextCfg);
      videoInputConfigRef.current = saved;
      setVideoInputConfig(saved);
      setVideoInputStatusByWindow({});
      safeBroadcast({
        type: "VIDEO_INPUT_CONFIG_UPDATE",
        videoInputConfig: saved
      });
    },
    [safeBroadcast]
  );

  const handleMainVideoInputStatus = useCallback((status) => {
    setVideoInputStatusByWindow((prev) => ({
      ...prev,
      main: status
    }));
  }, []);

  const {
    countdownRuntime,
    countdownRuntimeRef,
    handleStartCountdown,
    handlePauseCountdown,
    handleResetCountdown,
    handleCountdownPositionChange,
    handleCountdownFontSizeChange,
    handleToggleCountdownOverlay,
    handleToggleTickerOverlay
  } = useCountdownControl({ config, setConfig, safeBroadcast });

  // BroadcastChannel setup (persistent for app lifetime)
  useEffect(() => {
    const bc = new BroadcastChannel("propresenter_animator_channel");
    broadcastChannelRef.current = bc;

    bc.onmessage = (event) => {
      const data = event.data;
      if (data?.type === "REQUEST_STATE") {
        try {
          const primaryId = primaryOutputIdRef.current || DEFAULT_OUTPUT_ID;
          const outputsById = {};
          for (const [oid, snap] of perOutputStateRef.current.entries()) {
            outputsById[oid] = snap;
          }
          const primaryDisplayText = themeDepsRef.current.slideAllowed
            ? currentSlideTextRef.current
            : "";
          outputsById[primaryId] = {
            text: primaryDisplayText,
            themeInfo: themeDepsRef.current.slideAllowed ? themeInfoRef.current : null,
            layerState: layerStateRef.current,
            motionClipState: themeDepsRef.current.slideAllowed
              ? motionClipStateRef.current
              : { activeClip: null, nextClip: null }
          };
          bc.postMessage({
            type: "SYNC_STATE",
            primaryOutputId: primaryId,
            text: primaryDisplayText,
            config: configRef.current,
            videoInputConfig: videoInputConfigRef.current,
            themeInfo: themeDepsRef.current.slideAllowed ? themeInfoRef.current : null,
            layerState: layerStateRef.current,
            countdownRuntime: countdownRuntimeRef.current,
            motionClipState: themeDepsRef.current.slideAllowed
              ? motionClipStateRef.current
              : { activeClip: null, nextClip: null },
            outputsById
          });
        } catch (_) {}
      } else if (data?.type === "SHORTCUT_ACTION" && data.action) {
        dispatchShortcutActionRef.current?.(data.action);
      } else if (data?.type === "VIDEO_INPUT_STATUS" && data.status) {
        const winKey = String(data.outputId || "projector");
        setVideoInputStatusByWindow((prev) => ({
          ...prev,
          [winKey]: data.status
        }));
      } else if (data?.type === "VIDEO_TELEMETRY") {
        const primaryId = primaryOutputIdRef.current || DEFAULT_OUTPUT_ID;
        if (data.outputId && data.outputId !== primaryId) return;
        const slot = data.source === "slide" ? "slide" : "media";
        const sample = data.telemetry || null;
        setRemoteVideoTelemetry((prev) =>
          isSameTelemetrySample(prev[slot], sample) ? prev : { ...prev, [slot]: sample }
        );
      }
    };

    return () => {
      try {
        bc.close();
      } catch (_) {}
      broadcastChannelRef.current = null;
    };
  }, []);

  const currentSongKey = getSongKeyFromMeta(proMeta);
  const currentSongName = proMeta.presentationName || "";
  const profilesStateRef = useRef(profilesState);
  profilesStateRef.current = profilesState;
  const appliedSongContextRef = useRef({
    profileId: profilesState.activeProfileId,
    songKey: ""
  });

  // Synchronously resolve per-song preset as soon as presentation metadata arrives (before slide update broadcasts)
  const syncSongPresetForMetaImmediate = useCallback((meta) => {
    const nextSongKey = getSongKeyFromMeta(meta);
    const nextSongName = meta?.presentationName || "";
    const curProfilesState = profilesStateRef.current;

    if (!nextSongKey) {
      appliedSongContextRef.current = {
        profileId: curProfilesState.activeProfileId,
        songKey: ""
      };
      return configRef.current;
    }

    const prevCtx = appliedSongContextRef.current;
    if (
      prevCtx.profileId === curProfilesState.activeProfileId &&
      prevCtx.songKey === nextSongKey
    ) {
      return configRef.current;
    }

    appliedSongContextRef.current = {
      profileId: curProfilesState.activeProfileId,
      songKey: nextSongKey
    };

    const activeProfile = getActiveProfile(curProfilesState);
    const savedSongPreset = findSongPresetInProfile(
      activeProfile,
      nextSongKey,
      nextSongName
    );

    if (savedSongPreset) {
      const nextCfg = {
        ...configRef.current,
        presetId: savedSongPreset.presetId,
        durationSeconds: savedSongPreset.durationSeconds,
        animationEnabled: savedSongPreset.animationEnabled,
        offTransitionMode: savedSongPreset.offTransitionMode,
        textEffectEnabled: savedSongPreset.textEffectEnabled,
        textEffectId: savedSongPreset.textEffectId,
        textEffectIntensity: savedSongPreset.textEffectIntensity,
        textEffectSpeed: savedSongPreset.textEffectSpeed
      };
      configRef.current = nextCfg;
      setConfig(nextCfg);
      return nextCfg;
    }

    // First time seeing this song in the active profile: remember current animation settings for it
    setProfilesState((prev) =>
      updateActiveProfileConfig(prev, configRef.current, {
        key: nextSongKey,
        name: nextSongName
      })
    );
    return configRef.current;
  }, []);

  // Fallback sync if profilesState changes externally while a song is active
  useEffect(() => {
    syncSongPresetForMetaImmediate({
      presentationId: proMeta.presentationId,
      presentationName: proMeta.presentationName,
      presentationPath: proMeta.presentationPath
    });
  }, [
    proMeta.presentationId,
    proMeta.presentationName,
    proMeta.presentationPath,
    profilesState.activeProfileId,
    syncSongPresetForMetaImmediate
  ]);

  // Broadcast config immediately for 0ms responsiveness; debounce localStorage & profile disk/menu writes to prevent slider/transition jank
  useEffect(() => {
    safeBroadcast({
      type: "CONFIG_UPDATE",
      config
    });

    const persistTimer = setTimeout(() => {
      try {
        localStorage.setItem("pro_lyric_config", JSON.stringify(config));
      } catch (_) {}
      const activeSong =
        currentSongKey &&
        appliedSongContextRef.current.songKey === currentSongKey &&
        appliedSongContextRef.current.profileId === profilesState.activeProfileId
          ? { key: currentSongKey, name: currentSongName }
          : null;
      setProfilesState((prev) => updateActiveProfileConfig(prev, config, activeSong));
    }, 220);

    return () => clearTimeout(persistTimer);
  }, [config, currentSongKey, currentSongName, profilesState.activeProfileId, safeBroadcast]);

  // Sync OBS-style Profil menu (with per-profile saved songs flyout submenu) in Electron application menu bar
  useEffect(() => {
    const profilesWithSongs = profilesState.profiles.map((p) => {
      const songEntries = Object.entries(p.songPresets || {});
      const savedSongs = songEntries.map(([key, item]) => {
        const songTitle = item.name || key.replace(/^(id|name|path):/, "");
        const presetLabel = allAnimPresets[item.presetId]?.name || item.presetId;
        const durLabel = `${Number(item.durationSeconds || 1).toFixed(1)}s`;
        const statusLabel =
          item.animationEnabled === false ? "Animasi Off" : `${presetLabel} (${durLabel})`;
        return {
          key,
          label: `${songTitle} — ${statusLabel}`
        };
      });
      return {
        id: p.id,
        name: p.name,
        savedSongs
      };
    });

    window.electronAPI?.syncProfileMenu?.({
      activeProfileId: profilesState.activeProfileId,
      profiles: profilesWithSongs
    });
  }, [profilesState, allAnimPresets]);

  // Handle OBS-style Profil menu actions triggered from top menu bar
  useEffect(() => {
    if (!window.electronAPI?.onProfileMenuAction) return undefined;

    return window.electronAPI.onProfileMenuAction(async (action) => {
      if (!action || typeof action !== "object") return;
      const currentActive = getActiveProfile(profilesState);

      if (action.type === "switch" && action.profileId) {
        const res = switchProfile(profilesState, action.profileId);
        if (res.changed) {
          appliedSongContextRef.current = {
            profileId: res.activeProfile.id,
            songKey: currentSongKey
          };
          setProfilesState(res.state);
          setConfig(
            resolveConfigForProfileAndSong(
              res.activeProfile,
              currentSongKey,
              currentSongName
            )
          );
        }
      } else if (action.type === "remove-song" && action.songKey) {
        const res = removeSongPresetFromActiveProfile(
          profilesState,
          action.songKey,
          action.profileId
        );
        if (res.removed) {
          setProfilesState(res.state);
        }
      } else if (action.type === "clear-songs") {
        const res = clearAllSongPresetsInActiveProfile(
          profilesState,
          action.profileId
        );
        if (res.cleared) {
          setProfilesState(res.state);
        }
      } else if (action.type === "save" || action.type === "new") {
        setProfileModalState({
          isOpen: true,
          mode: "save",
          initialValue: `Profil ${profilesState.profiles.length + 1}`
        });
      } else if (action.type === "rename") {
        setProfileModalState({
          isOpen: true,
          mode: "rename",
          initialValue: currentActive.name
        });
      } else if (action.type === "delete") {
        if (profilesState.profiles.length <= 1) return;
        setProfileModalState({
          isOpen: true,
          mode: "delete",
          initialValue: currentActive.name
        });
      } else if (action.type === "export") {
        const content = serializeProfileForExport(currentActive);
        await window.electronAPI.exportProfileFile?.({
          defaultName: currentActive.name,
          content
        });
      } else if (action.type === "import") {
        const res = await window.electronAPI.importProfileFile?.();
        if (res?.ok && res.content) {
          try {
            const imported = importProfileFromJson(
              profilesState,
              res.content,
              res.fileName || "Profil Impor"
            );
            appliedSongContextRef.current = {
              profileId: imported.profile.id,
              songKey: currentSongKey
            };
            setProfilesState(imported.state);
            setConfig(
              resolveConfigForProfileAndSong(
                imported.profile,
                currentSongKey,
                currentSongName
              )
            );
          } catch (err) {
            console.warn("Gagal mengimpor profil:", err);
          }
        }
      }
    });
  }, [profilesState, currentSongKey, currentSongName]);

  const handleConfirmProfileModal = useCallback(
    (inputValue) => {
      const mode = profileModalState.mode;
      const currentActive = getActiveProfile(profilesState);

      if (mode === "save" || mode === "new") {
        const res = createProfile(
          profilesState,
          inputValue,
          configRef.current,
          currentActive.songPresets
        );
        appliedSongContextRef.current = {
          profileId: res.profile.id,
          songKey: currentSongKey
        };
        setProfilesState(res.state);
        setConfig(res.profile.config);
      } else if (mode === "rename") {
        const res = renameProfile(profilesState, currentActive.id, inputValue);
        if (res.changed) {
          setProfilesState(res.state);
        }
      } else if (mode === "delete") {
        const res = deleteProfile(profilesState, currentActive.id);
        if (res.deleted) {
          appliedSongContextRef.current = {
            profileId: res.activeProfile.id,
            songKey: currentSongKey
          };
          setProfilesState(res.state);
          setConfig(
            resolveConfigForProfileAndSong(
              res.activeProfile,
              currentSongKey,
              currentSongName
            )
          );
        }
      }

      setProfileModalState((prev) => ({ ...prev, isOpen: false }));
    },
    [profileModalState.mode, profilesState, currentSongKey, currentSongName]
  );

  // Read ProPresenter's default preview/output screen UUID when connected to local ProPresenter
  useEffect(() => {
    const effectiveHost = primaryConnCfg.host || PROPRESENTER_HOST;
    resolvedMediaCacheRef.current.clear();
    lastThemeVersionRef.current = "";
    window.electronAPI
      ?.getDefaultProScreen?.({ proHost: effectiveHost })
      ?.then((uuid) => {
        setDefaultScreenUuid(uuid || "");
      })
      .catch(() => {});
  }, [primaryConnCfg.host, primaryConnCfg.customWorkspaceDir]);

  // Track projector window, identify overlay & live pop-out window state from Electron
  useEffect(() => {
    if (!window.electronAPI?.onProjectorStatusChange) return;
    window.electronAPI.getProjectorStatus?.().then((live) => {
      setIsProjectorLive(Boolean(live));
    });
    return window.electronAPI.onProjectorStatusChange((live) => {
      setIsProjectorLive(Boolean(live));
    });
  }, []);

  useEffect(() => {
    if (!window.electronAPI?.onIdentifyStatusChange) return undefined;
    return window.electronAPI.onIdentifyStatusChange((status) => {
      if (status && typeof status === "object") {
        setIdentifyingOutputId(status.active ? String(status.key || "") : "");
      } else {
        setIdentifyingOutputId(status ? "all" : "");
      }
    });
  }, []);

  // Position & close portaled header output dropdown cleanly above preview (immune to header overflow-x: auto)
  useEffect(() => {
    if (!outputMenuOpen) return undefined;
    const updateMenuPos = () => {
      const triggerEl = outputDropdownRef.current;
      if (!triggerEl) return;
      const rect = triggerEl.getBoundingClientRect();
      const maxRight = Math.max(8, window.innerWidth - rect.right);
      const clampedRight = Math.min(maxRight, Math.max(8, window.innerWidth - 310));
      setOutputMenuPos({
        top: Math.max(8, Math.round(rect.bottom + 6)),
        right: Math.round(clampedRight)
      });
    };
    updateMenuPos();

    const onDown = (e) => {
      const inTrigger = outputDropdownRef.current && outputDropdownRef.current.contains(e.target);
      const inMenu = outputMenuRef.current && outputMenuRef.current.contains(e.target);
      if (!inTrigger && !inMenu) {
        setOutputMenuOpen(false);
      }
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOutputMenuOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", updateMenuPos);
    window.addEventListener("scroll", updateMenuPos, true);
    return () => {
      window.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", updateMenuPos);
      window.removeEventListener("scroll", updateMenuPos, true);
    };
  }, [outputMenuOpen]);

  useEffect(() => {
    if (!window.electronAPI?.onLivePopoutStatusChange) return;
    window.electronAPI.getLivePopoutStatus?.().then((open) => {
      setIsLivePopoutOpen(Boolean(open));
    });
    return window.electronAPI.onLivePopoutStatusChange((open) => {
      setIsLivePopoutOpen(Boolean(open));
    });
  }, []);

  // Isolated Motion Lyric Studio live state (strictly opt-in, zero impact on default flow)
  const [showMotionStudio, setShowMotionStudio] = useState(false);
  const [motionLiveIndex, setMotionLiveIndex] = useState(null);
  const [failedMotionUrl, setFailedMotionUrl] = useState("");
  const handleMotionPlaybackError = useCallback((url) => {
    if (url) setFailedMotionUrl(url);
  }, []);

  useEffect(() => {
    window.electronAPI?.motionStudio?.setStudioMode?.(showMotionStudio);
    if (!showMotionStudio) {
      setFailedMotionUrl("");
      window.electronAPI?.motionStudio?.getLiveIndex?.().then((idx) => {
        if (idx) setMotionLiveIndex(idx);
      });
    }
    return () => {
      if (showMotionStudio) {
        window.electronAPI?.motionStudio?.setStudioMode?.(false);
      }
    };
  }, [showMotionStudio]);
  const [motionLyricEnabled, setMotionLyricEnabled] = useState(() => {
    try {
      return localStorage.getItem("motion_studio_live_enabled") === "true";
    } catch (_) {
      return false;
    }
  });
  const motionLyricEnabledRef = useRef(motionLyricEnabled);
  motionLyricEnabledRef.current = motionLyricEnabled;
  const motionLiveIndexRef = useRef(motionLiveIndex);
  motionLiveIndexRef.current = motionLiveIndex;
  const failedMotionUrlRef = useRef(failedMotionUrl);
  failedMotionUrlRef.current = failedMotionUrl;
  const proMetaRef = useRef(proMeta);
  proMetaRef.current = proMeta;

  const buildMotionClipStateForSlide = useCallback((textVal, nextTextVal = "", slideUuidVal = "", slideIndexVal = -1) => {
    const enabled = motionLyricEnabledRef.current;
    const liveIdx = motionLiveIndexRef.current;
    const failedUrl = failedMotionUrlRef.current;
    const meta = proMetaRef.current || {};
    const effectiveSlideIndex =
      Number.isInteger(slideIndexVal) && slideIndexVal >= 0
        ? slideIndexVal
        : Number.isInteger(meta.slidePosition?.index) && meta.slidePosition.index > 0
          ? meta.slidePosition.index - 1
          : -1;
    const resolvedActive =
      enabled && textVal && !isScriptureSlide(textVal)
        ? resolveMotionClipFromIndex(liveIdx, {
            slideUuid: slideUuidVal || meta.cueUuid || meta.currSlideUuid || "",
            presentationUuid: meta.presentationUuid || meta.presentationId || "",
            presentationName: meta.presentationName || "",
            slideIndex: effectiveSlideIndex,
            text: textVal
          })
        : null;
    const activeClip = resolvedActive
      ? resolvedActive.webmUrl && resolvedActive.webmUrl === failedUrl
        ? resolvedActive.slideSpec
          ? { ...resolvedActive, webmUrl: "" }
          : null
        : resolvedActive
      : null;
    const nextCand = nextTextVal || meta.afterSlide?.text || "";
    const nextClip =
      enabled && nextCand
        ? resolveMotionClipFromIndex(liveIdx, {
            slideUuid: meta.afterSlide?.uuid || "",
            presentationUuid: meta.presentationUuid || meta.presentationId || "",
            presentationName: meta.presentationName || "",
            slideIndex: effectiveSlideIndex >= 0 ? effectiveSlideIndex + 1 : -1,
            text: nextCand
          })
        : null;
    return { activeClip, nextClip };
  }, []);
  const toggleMotionLyricEnabled = useCallback(() => {
    setMotionLyricEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem("motion_studio_live_enabled", String(next));
      } catch (_) {}
      return next;
    });
  }, []);

  useEffect(() => {
    const msApi = window.electronAPI?.motionStudio;
    if (!msApi) return undefined;
    msApi.getLiveIndex?.().then((idx) => {
      if (idx) setMotionLiveIndex(idx);
    });
    if (msApi.onLiveIndexUpdated) {
      return msApi.onLiveIndexUpdated((idx) => setMotionLiveIndex(idx || null));
    }
    return undefined;
  }, []);

  // Connect to primary ProPresenter endpoint (reused by all outputs sharing this host:port)
  useEffect(() => {
    const effectiveHost = primaryConnCfg.host || PROPRESENTER_HOST;
    const effectivePort = Number(primaryConnCfg.port) || PROPRESENTER_PORT;
    const conn = new ProPresenterConnector({
      host: effectiveHost,
      port: effectivePort,
      onStatusChange: (status) => {
        setConnStatus(status);
      },
      onVideoTransportChange: (transport) => {
        setProVideoTransport(transport);
      },
      onSlideChange: ({ text, uuid, slideIndex = -1, nextText }) => {
        const slideKey = `${uuid}::${text}`;
        if (suppressedSlideKeyRef.current && suppressedSlideKeyRef.current === slideKey) {
          return;
        }
        suppressedSlideKeyRef.current = "";

        const seq = ++slideSyncSeqRef.current;
        latestLiveTextRef.current = text || "";
        const canResolveSync =
          (Boolean(uuid) || (Boolean(text) && isScriptureSlide(text))) &&
          Boolean(window.electronAPI?.resolveSlideTheme) &&
          themeDepsRef.current.slideAllowed;

        if (!canResolveSync) {
          slideSyncInFlightRef.current = false;
          const allowOnPrimary = Boolean(themeDepsRef.current.slideAllowed);
          if ((!uuid && !text) || !allowOnPrimary) {
            if (lastThemeVersionRef.current !== (allowOnPrimary ? "none" : "disabled")) {
              lastThemeVersionRef.current = allowOnPrimary ? "none" : "disabled";
              setThemeInfo(null);
            }
          }
          setCurrentSlideText(text);
          setNextSlideText(nextText || "");
          emitPrimaryBroadcast({
            type: "SLIDE_UPDATE",
            text: allowOnPrimary ? text : "",
            nextText: nextText || "",
            config: configRef.current,
            motionClipState: allowOnPrimary
              ? buildMotionClipStateForSlide(text, nextText || "", uuid || "", slideIndex)
              : { activeClip: null, nextClip: null },
            ...(!allowOnPrimary || (!uuid && !text)
              ? { hasThemeInfo: true, themeInfo: null }
              : {})
          });
          return;
        }

        const presPath =
          connectorRef.current?.presentationPath || themeDepsRef.current.presentationPath || "";
        const themeUuid = themeDepsRef.current.themeSlideUuid || "";

        // Only allow early text dispatch when staying inside the SAME already-indexed presentation
        // with an active theme, so cross-playlist unthemed -> themed transitions always arrive atomically.
        let dispatchedEarlyText = false;
        const isCueInCurrentPres = Boolean(
          uuid &&
            connectorRef.current?.presentationSlides?.some((s) => s.uuid === uuid)
        );
        const canStartExitEarly =
          Boolean(currentSlideTextRef.current) &&
          Boolean(themeInfoRef.current) &&
          isCueInCurrentPres &&
          Boolean(text) &&
          !isScriptureSlide(text) &&
          configRef.current?.animationEnabled !== false;

        const earlyTimer = canStartExitEarly
          ? setTimeout(() => {
              if (seq !== slideSyncSeqRef.current || dispatchedEarlyText) return;
              dispatchedEarlyText = true;
              setCurrentSlideText(text);
              setNextSlideText(nextText || "");
              emitPrimaryBroadcast({
                type: "SLIDE_UPDATE",
                text,
                nextText: nextText || "",
                config: configRef.current,
                motionClipState: buildMotionClipStateForSlide(text, nextText || "", uuid || "", slideIndex)
              });
            }, 14)
          : null;

        slideSyncInFlightRef.current = true;
        window.electronAPI
          .resolveSlideTheme({
            presentationPath: presPath,
            cueUuid: uuid,
            themeSlideUuid: themeUuid,
            customWorkspaceDir: primaryConnCfg.customWorkspaceDir || "",
            proHost: effectiveHost,
            liveText: text
          })
          .then((resolved) => {
            if (earlyTimer) clearTimeout(earlyTimer);
            if (seq !== slideSyncSeqRef.current) return;
            slideSyncInFlightRef.current = false;
            const nextTheme = resolved || null;
            const vKey = nextTheme?.versionKey || "none";
            if (vKey !== lastThemeVersionRef.current) {
              lastThemeVersionRef.current = vKey;
              setThemeInfo(nextTheme);
            }
            if (dispatchedEarlyText) {
              if (vKey !== "none") {
                emitPrimaryBroadcast({
                  type: "THEME_UPDATE",
                  themeInfo: nextTheme
                });
              }
              return;
            }
            setCurrentSlideText(text);
            setNextSlideText(nextText || "");
            emitPrimaryBroadcast({
              type: "SLIDE_UPDATE",
              text,
              nextText: nextText || "",
              config: configRef.current,
              hasThemeInfo: true,
              themeInfo: nextTheme,
              motionClipState: buildMotionClipStateForSlide(text, nextText || "", uuid || "", slideIndex)
            });
          })
          .catch(() => {
            if (earlyTimer) clearTimeout(earlyTimer);
            if (seq !== slideSyncSeqRef.current) return;
            slideSyncInFlightRef.current = false;
            if (dispatchedEarlyText) return;
            setCurrentSlideText(text);
            setNextSlideText(nextText || "");
            emitPrimaryBroadcast({
              type: "SLIDE_UPDATE",
              text,
              nextText: nextText || "",
              config: configRef.current,
              motionClipState: buildMotionClipStateForSlide(text, nextText || "", uuid || "", slideIndex)
            });
          });
      },
      onMetaChange: (meta) => {
        themeDepsRef.current.presentationPath = meta?.presentationPath || "";
        if (typeof meta?.liveText === "string") {
          latestLiveTextRef.current = meta.liveText;
        }
        syncSongPresetForMetaImmediate(meta);
        const lookInfo = resolveOutputLookScreen(
          meta,
          primaryOutputRef.current,
          defaultScreenUuidRef.current
        );
        themeDepsRef.current.themeSlideUuid = lookInfo.themeSlideUuid;
        themeDepsRef.current.slideAllowed = lookInfo.slideAllowed;
        proMetaRef.current = meta;
        setProMeta(meta);
      },
      onError: (err) => {
        console.warn("ProPresenter error:", err);
      }
    });

    connectorRef.current = conn;
    conn.setSlideVideoActive?.(hasSlideVideoRef.current);
    conn.connect();

    return () => {
      conn.disconnect();
    };
  }, [primaryConnCfg.host, primaryConnCfg.port, primaryConnCfg.customWorkspaceDir, emitPrimaryBroadcast, syncSongPresetForMetaImmediate]);

  // Pick active ProPresenter Audience Screen & Look for the primary preview output
  const primaryLookInfo = resolveOutputLookScreen(
    proMeta,
    primaryOutput,
    defaultScreenUuid
  );
  const effectiveProScreenIndex = primaryLookInfo.screenIndex;
  const activeLookScreen = primaryLookInfo.lookScreen;
  const lookPresentationUuid = primaryLookInfo.themeSlideUuid;
  const lookSlideAllowed = primaryLookInfo.slideAllowed;
  themeDepsRef.current = {
    presentationPath: proMeta.presentationPath || "",
    themeSlideUuid: lookPresentationUuid,
    slideAllowed: lookSlideAllowed
  };

  // Live resolve ProPresenter Theme, Layer Transitions & Slide Layout (checks mtimeMs every 450ms)
  useEffect(() => {
    let cancelled = false;
    const effectiveHost = primaryConnCfg.host || PROPRESENTER_HOST;
    const customWorkspaceDir = primaryConnCfg.customWorkspaceDir || "";

    const resolveTheme = async () => {
      if (window.electronAPI?.getLayerTransitions) {
        try {
          const lt = await window.electronAPI.getLayerTransitions({ proHost: effectiveHost });
          const ltKey = JSON.stringify(lt || null);
          if (!cancelled && ltKey !== lastLayerTransitionsKeyRef.current) {
            lastLayerTransitionsKeyRef.current = ltKey;
            setLayerTransitions(lt || { media: null, slide: null });
          }
        } catch (_) {}
      } else if (window.electronAPI?.getMediaTransition) {
        try {
          const tr = await window.electronAPI.getMediaTransition({ proHost: effectiveHost });
          const trKey = JSON.stringify(tr || null);
          if (!cancelled && trKey !== lastLayerTransitionsKeyRef.current) {
            lastLayerTransitionsKeyRef.current = trKey;
            setLayerTransitions({ media: tr || null, slide: null });
          }
        } catch (_) {}
      }

      if (!window.electronAPI?.resolveSlideTheme) return;

      if (!lookSlideAllowed) {
        if (!cancelled && lastThemeVersionRef.current !== "disabled") {
          lastThemeVersionRef.current = "disabled";
          setThemeInfo(null);
          emitPrimaryBroadcast({
            type: "SLIDE_UPDATE",
            text: "",
            nextText: proMetaRef.current?.afterSlide?.text || "",
            hasThemeInfo: true,
            themeInfo: null,
            motionClipState: { activeClip: null, nextClip: null }
          });
        }
        return;
      }

      if (slideSyncInFlightRef.current) return;
      const liveTxt = latestLiveTextRef.current || currentSlideTextRef.current;
      if (!proMeta.cueUuid && !liveTxt && proMeta.slideLayerActive === false) {
        if (!cancelled && lastThemeVersionRef.current !== "none") {
          lastThemeVersionRef.current = "none";
          setThemeInfo(null);
          emitPrimaryBroadcast({ type: "THEME_UPDATE", themeInfo: null });
        }
        return;
      }

      const startSeq = slideSyncSeqRef.current;
      const resolved = await window.electronAPI.resolveSlideTheme({
        presentationPath: proMeta.presentationPath,
        cueUuid: proMeta.cueUuid,
        themeSlideUuid: lookPresentationUuid,
        customWorkspaceDir,
        proHost: effectiveHost,
        liveText: liveTxt
      });

      if (cancelled || slideSyncInFlightRef.current || startSeq !== slideSyncSeqRef.current) {
        return;
      }

      const vKey = resolved?.versionKey || "none";
      const wasDisabled = lastThemeVersionRef.current === "disabled";
      if (vKey !== lastThemeVersionRef.current) {
        lastThemeVersionRef.current = vKey;
        setThemeInfo(resolved || null);
        if (wasDisabled) {
          const freshNext = proMetaRef.current?.afterSlide?.text || "";
          emitPrimaryBroadcast({
            type: "SLIDE_UPDATE",
            text: liveTxt,
            nextText: freshNext,
            config: configRef.current,
            hasThemeInfo: true,
            themeInfo: resolved || null,
            motionClipState: buildMotionClipStateForSlide(liveTxt, freshNext, proMeta.cueUuid || "", -1)
          });
        } else {
          emitPrimaryBroadcast({ type: "THEME_UPDATE", themeInfo: resolved || null });
        }
      }
    };

    resolveTheme();
    const timer = setInterval(resolveTheme, 1600);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [
    proMeta.presentationPath,
    proMeta.cueUuid,
    lookPresentationUuid,
    lookSlideAllowed,
    primaryConnCfg.host,
    primaryConnCfg.customWorkspaceDir,
    emitPrimaryBroadcast
  ]);

  // Resolve ProPresenter Media, Video Input, Props & Message Layers directly
  const showVideoInputLayer = Boolean(
    proMeta.layers?.video_input && primaryLookInfo.videoInputAllowed !== false
  );
  const showMediaLayer = Boolean(
    proMeta.layers?.media && primaryLookInfo.mediaAllowed !== false
  );
  const showPropsLayer = Boolean(
    proMeta.layers?.props && primaryLookInfo.propsAllowed !== false
  );
  const showMessageOverlay = Boolean(
    proMeta.layers?.messages &&
      primaryLookInfo.messagesAllowed !== false &&
      proMeta.stageMessage
  );
  // Keep full local preview identical to active output whenever Live Input camera or Props are live
  const pauseLocalStageForGpu =
    basePauseLocalStageForGpu &&
    !(videoInputConfig.deviceId && showVideoInputLayer) &&
    !(activePropLayouts.length > 0 && showPropsLayer);
  pauseLocalStageForGpuRef.current = pauseLocalStageForGpu;
  const activePropsList = showPropsLayer ? proMeta.activeProps || [] : [];
  const lookSlideDisabled = !lookSlideAllowed;
  const isSlideLayerLive = proMeta.slideLayerActive !== false && !lookSlideDisabled;
  const displaySlideText = isSlideLayerLive ? currentSlideText : "";
  const hasSlideMedia = isSlideLayerLive && doesThemeHaveSlideMedia(themeInfo);
  const hasSlideVideo = isSlideLayerLive && doesThemeHaveSlideVideo(themeInfo);
  const hasSlideVideoRef = useRef(hasSlideVideo);
  hasSlideVideoRef.current = hasSlideVideo;
  const isSlideActive = Boolean(displaySlideText) || hasSlideMedia;

  useEffect(() => {
    connectorRef.current?.setSlideVideoActive?.(hasSlideVideo);
  }, [hasSlideVideo]);

  const hasActiveBgVideo = Boolean(
    showMediaLayer &&
      activeMedia &&
      (activeMedia.mediaType === "video" ||
        isVideoPathOrUrl(activeMedia.sourceFilePath || activeMedia.url))
  );
  const fallbackSlideVideoName = hasSlideVideo ? findFirstSlideVideoName(themeInfo) : "";
  const activeVideoTelemetry = pauseLocalStageForGpu
    ? remoteVideoTelemetry
    : localVideoTelemetry;
  const effectiveVideoPlayback = resolveEffectiveVideoPlayback({
    proTransport: proVideoTransport,
    localMediaTelemetry: activeVideoTelemetry.media,
    localSlideTelemetry: activeVideoTelemetry.slide,
    activeMedia: showMediaLayer ? activeMedia : null,
    hasActiveBgVideo,
    hasSlideVideo,
    layersMediaActive: showMediaLayer,
    fallbackSlideVideoName
  });

  // Resolve Motion Lyric clip (pre-rendered WebM or real-time Live Canvas spec) when toggle is ON
  const activeSlideIndexZeroBased =
    Number.isInteger(proMeta.slidePosition?.index) && proMeta.slidePosition.index > 0
      ? proMeta.slidePosition.index - 1
      : -1;
  const resolvedMotionClip =
    motionLyricEnabled && displaySlideText && !isScriptureSlide(displaySlideText)
      ? resolveMotionClipFromIndex(motionLiveIndex, {
          slideUuid: proMeta.cueUuid || proMeta.currSlideUuid || "",
          presentationUuid: proMeta.presentationUuid || proMeta.presentationId || "",
          presentationName: proMeta.presentationName || "",
          slideIndex: activeSlideIndexZeroBased,
          text: displaySlideText
        })
      : null;
  const activeMotionClip = resolvedMotionClip
    ? resolvedMotionClip.webmUrl && resolvedMotionClip.webmUrl === failedMotionUrl
      ? resolvedMotionClip.slideSpec
        ? { ...resolvedMotionClip, webmUrl: "" }
        : null
      : resolvedMotionClip
    : null;

  const nextCandidateText = proMeta.afterSlide?.text || nextSlideText || "";
  const nextMotionClip =
    motionLyricEnabled && nextCandidateText
      ? resolveMotionClipFromIndex(motionLiveIndex, {
          slideUuid: proMeta.afterSlide?.uuid || "",
          presentationUuid: proMeta.presentationUuid || proMeta.presentationId || "",
          presentationName: proMeta.presentationName || "",
          slideIndex: activeSlideIndexZeroBased >= 0 ? activeSlideIndexZeroBased + 1 : -1,
          text: nextCandidateText
        })
      : null;

  const motionClipStateRef = useRef({ activeClip: null, nextClip: null });
  motionClipStateRef.current = {
    activeClip: activeMotionClip,
    nextClip: nextMotionClip
  };

  useEffect(() => {
    emitPrimaryBroadcast({
      type: "MOTION_CLIP_UPDATE",
      activeClip: activeMotionClip,
      nextClip: nextMotionClip
    });
  }, [
    activeMotionClip?.webmUrl,
    activeMotionClip?.slideId,
    activeMotionClip?.songId,
    activeMotionClip?.slideSpec?.textHash,
    nextMotionClip?.webmUrl,
    emitPrimaryBroadcast
  ]);

  // Multi-output secondary engine (0 overhead when single output is configured)
  const {
    secondaryConnStatusByKey,
    secondaryScreensByKey,
    reconnectAllSecondary,
    clearAllSecondary,
    resetSuppressedKeys,
    getSecondaryConnectors,
    refreshSecondaryAudienceScreens,
    fetchScreensForEndpoint
  } = useMultiOutputs({
    config,
    primaryOutput,
    primaryConnKey: primaryConnCfg.connKey,
    primaryMeta: proMeta,
    // Pass raw global slide text (not masked by primaryOutput's Look) so secondary outputs keep their own Look!
    primarySlideText: proMeta.slideLayerActive !== false ? currentSlideText : "",
    primaryNextText: nextSlideText,
    primaryDefaultScreenUuid: defaultScreenUuid,
    primaryLayerTransitions: layerTransitions,
    buildMotionClipStateForSlide,
    perOutputStateRef,
    safeBroadcast
  });

  const audienceScreensByConnKey = {
    ...secondaryScreensByKey,
    [primaryConnCfg.connKey]: proMeta.audienceScreens || []
  };

  // Pre-warm media catalog lookup map (metadata only — no GPU video decoders created until playback)
  useEffect(() => {
    let cancelled = false;
    window.electronAPI
      ?.getMediaCatalog?.({
        presentationPath: proMeta.presentationPath,
        customWorkspaceDir: primaryConnCfg.customWorkspaceDir || "",
        proHost: primaryConnCfg.host || PROPRESENTER_HOST
      })
      ?.then((items) => {
        if (cancelled || !Array.isArray(items)) return;
        for (const item of items) {
          if (item.uuid) {
            resolvedMediaCacheRef.current.set(`uuid:${String(item.uuid).toLowerCase()}`, item);
          }
          if (item.name) {
            const base = item.name.replace(/\.[^.]+$/, "").toLowerCase();
            resolvedMediaCacheRef.current.set(`name:${item.name.toLowerCase()}`, item);
            resolvedMediaCacheRef.current.set(`name:${base}`, item);
          }
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [proMeta.presentationPath, primaryConnCfg.host, primaryConnCfg.customWorkspaceDir]);

  useEffect(() => {
    let cancelled = false;

    const syncLayers = async () => {
      let resolvedPlaylistMedia = null;
      let thumbUrl = "";

      if (showMediaLayer && (proMeta.activeMediaItem?.uuid || proMeta.activeMediaItem?.name)) {
        const normUuid = String(proMeta.activeMediaItem.uuid || "").toLowerCase();
        const normName = String(proMeta.activeMediaItem.name || "").trim().toLowerCase();
        const normNameNoExt = normName.replace(/\.[^.]+$/, "");
        const cacheKey = `${normUuid}::${normName}::${proMeta.presentationPath || ""}`;
        let resolved =
          resolvedMediaCacheRef.current.get(cacheKey) ||
          (normUuid && resolvedMediaCacheRef.current.get(`uuid:${normUuid}`)) ||
          (normName && resolvedMediaCacheRef.current.get(`name:${normName}`)) ||
          (normNameNoExt && resolvedMediaCacheRef.current.get(`name:${normNameNoExt}`));
        if (resolved === undefined) {
          resolved = await window.electronAPI?.resolveMediaItem?.({
            mediaUuid: proMeta.activeMediaItem.uuid,
            mediaName: proMeta.activeMediaItem.name,
            presentationPath: proMeta.presentationPath,
            customWorkspaceDir: primaryConnCfg.customWorkspaceDir || "",
            proHost: primaryConnCfg.host || PROPRESENTER_HOST
          });
          if (resolved?.fileUrl) {
            resolvedMediaCacheRef.current.set(cacheKey, resolved);
          }
        }
        resolvedPlaylistMedia = resolved || null;
        thumbUrl = proMeta.activeMediaItem.uuid
          ? `http://${primaryConnCfg.host || PROPRESENTER_HOST}:${primaryConnCfg.port || PROPRESENTER_PORT}/v1/media/${proMeta.activeMediaItem.uuid}/thumbnail?quality=1920`
          : "";
      }

      if (cancelled) return;

      const cueIdentity = `${themeInfo?.resolvedPresentationPath || proMeta.presentationPath || ""}::${proMeta.cueUuid || themeInfo?.cueUuid || themeInfo?.versionKey || ""}`;
      const nextMedia = reconcileActiveBackgroundMedia(mediaLatchRef.current, {
        showMediaLayer,
        activeMediaItem: proMeta.activeMediaItem,
        resolvedPlaylistMedia,
        thumbUrl,
        cueMedia: themeInfo?.cueMedia || null,
        cueIdentity
      });

      let effectiveActiveProps = Array.isArray(proMeta.activeProps) ? proMeta.activeProps : [];
      let effectivePropSlideText = proMeta.slideLayerActive !== false ? currentSlideText : "";
      let nextPropLayouts = [];
      let nextPropCueTextBoxes = [];
      const currentCueUuid = String(proMeta.cueUuid || "").toLowerCase();
      const cachedThemeCueUuid = String(themeInfo?.cueUuid || "").toLowerCase();

      if (showPropsLayer) {
        const effHost = primaryConnCfg.host || PROPRESENTER_HOST;
        const effPort = primaryConnCfg.port || PROPRESENTER_PORT;
        const effWs = primaryConnCfg.customWorkspaceDir || "";

        // Atomic mutual check: fetch live /v1/props AND live /v1/status/slide together
        // so neither Prop switch nor Slide text can ever paint ahead of the other.
        const [freshProps, freshSlide] = await Promise.all([
          connectorRef.current?.fetchPropsSnapshot?.(150) ?? Promise.resolve(null),
          connectorRef.current?.fetchSlideSnapshot?.(150) ?? Promise.resolve(null)
        ]);

        if (cancelled) return;
        if (Array.isArray(freshProps)) {
          effectiveActiveProps = freshProps;
        }
        const effectiveCueUuid = String(freshSlide?.uuid || currentCueUuid || "").toLowerCase();
        if (freshSlide && proMeta.slideLayerActive !== false) {
          effectivePropSlideText = freshSlide.text;
        }

        const hasMatchingThemeCueBoxes =
          Boolean(effectiveCueUuid && cachedThemeCueUuid && effectiveCueUuid === cachedThemeCueUuid) &&
          Array.isArray(themeInfo?.cueTextBoxes) &&
          themeInfo.cueTextBoxes.length > 0;

        nextPropCueTextBoxes = hasMatchingThemeCueBoxes
          ? themeInfo.cueTextBoxes
          : effectiveCueUuid && window.electronAPI?.resolveSlideTheme
          ? await window.electronAPI
              .resolveSlideTheme({
                presentationPath: proMeta.presentationPath || "",
                cueUuid: effectiveCueUuid,
                themeSlideUuid: "",
                customWorkspaceDir: effWs,
                proHost: effHost,
                liveText: effectivePropSlideText || ""
              })
              .then((res) => (Array.isArray(res?.cueTextBoxes) ? res.cueTextBoxes : []))
              .catch(() => [])
          : [];

        if (cancelled) return;

        if (effectiveActiveProps.length > 0) {
          const uncached = [];
          for (const ap of effectiveActiveProps) {
            const u = String(ap?.uuid || "").toLowerCase();
            const n = String(ap?.name || "").trim();
            const cacheKey = `${effHost}:${effWs}:${u || n.toLowerCase()}`;
            if (!resolvedPropsCacheRef.current.has(cacheKey)) {
              uncached.push(ap);
            }
          }
          if (uncached.length > 0 && window.electronAPI?.resolveActiveProps) {
            try {
              const resolvedLocal =
                (await window.electronAPI.resolveActiveProps({
                  activeProps: uncached,
                  customWorkspaceDir: effWs,
                  proHost: effHost
                })) || [];
              const byUuid = new Map();
              const byName = new Map();
              for (const lp of resolvedLocal) {
                if (lp?.uuid) byUuid.set(String(lp.uuid).toLowerCase(), lp);
                if (lp?.name) byName.set(String(lp.name).toLowerCase(), lp);
              }
              for (const ap of uncached) {
                const u = String(ap?.uuid || "").toLowerCase();
                const n = String(ap?.name || "").trim();
                const match = (u && byUuid.get(u)) || (n && byName.get(n.toLowerCase())) || null;
                const cacheKey = `${effHost}:${effWs}:${u || n.toLowerCase()}`;
                if (match) {
                  resolvedPropsCacheRef.current.set(cacheKey, match);
                }
              }
            } catch (_) {}
          }
          if (cancelled) return;
          nextPropLayouts = effectiveActiveProps.map((ap) => {
            const u = String(ap?.uuid || "").toLowerCase();
            const n = String(ap?.name || "").trim();
            const cacheKey = `${effHost}:${effWs}:${u || n.toLowerCase()}`;
            const match = resolvedPropsCacheRef.current.get(cacheKey) || null;
            const thumbnailUrl = u
              ? `http://${effHost}:${effPort}/v1/prop/${u}/thumbnail?quality=1920`
              : "";
            return match
              ? { ...match, thumbnailUrl }
              : { uuid: u, name: n, layout: null, transition: null, thumbnailUrl };
          });
        }
      }

      if (cancelled) return;

      const propLiveText = effectivePropSlideText;
      const propsKey = nextPropLayouts
        .map((p) => `${p.uuid || p.name}:${p.layout?.elements?.length || 0}:${p.thumbnailUrl ? 1 : 0}`)
        .join(",");
      const propCueKey = nextPropCueTextBoxes
        .map((b) => `${b.name || ""}:${b.text?.plainText || ""}`)
        .join("|");
      const mediaKey = JSON.stringify({
        nextMedia,
        layerTransitions,
        stageMessage: showMessageOverlay ? proMeta.stageMessage : "",
        showVideoInput: showVideoInputLayer,
        propsKey,
        propLiveText: showPropsLayer ? propLiveText : "",
        propCueKey
      });

      if (mediaKey !== lastMediaKeyRef.current) {
        lastMediaKeyRef.current = mediaKey;
        setActiveMedia(nextMedia);
        setPropRenderState({
          layouts: nextPropLayouts,
          liveText: showPropsLayer ? propLiveText : "",
          cueTextBoxes: nextPropCueTextBoxes
        });
        const payload = {
          activeMedia: nextMedia,
          mediaTransition: layerTransitions.media || null,
          slideTransition: layerTransitions.slide || null,
          stageMessage: showMessageOverlay ? proMeta.stageMessage : "",
          showVideoInput: showVideoInputLayer,
          activePropLayouts: nextPropLayouts,
          propLiveText: showPropsLayer ? propLiveText : "",
          propCueTextBoxes: nextPropCueTextBoxes
        };
        layerStateRef.current = payload;
        emitPrimaryBroadcast({
          type: "LAYER_STATE_UPDATE",
          layerState: payload
        });
      }
    };

    syncLayers();
    return () => {
      cancelled = true;
    };
  }, [
    showVideoInputLayer,
    showPropsLayer,
    proMeta.activeProps,
    proMeta.slideLayerActive,
    currentSlideText,
    showMediaLayer,
    showMessageOverlay,
    proMeta.activeMediaItem,
    proMeta.presentationPath,
    proMeta.cueUuid,
    proMeta.stageMessage,
    primaryConnCfg.host,
    primaryConnCfg.port,
    primaryConnCfg.customWorkspaceDir,
    themeInfo,
    layerTransitions,
    emitPrimaryBroadcast
  ]);

  const handleReconnect = () => {
    suppressedSlideKeyRef.current = "";
    lastThemeVersionRef.current = "";
    resolvedPropsCacheRef.current.clear();
    resetMediaLatchState(mediaLatchRef.current);
    connectorRef.current?.connect();
    reconnectAllSecondary();
  };

  const handleRefreshAllAudienceScreens = useCallback(() => {
    connectorRef.current?.refreshAudienceScreens?.();
    refreshSecondaryAudienceScreens();
  }, [refreshSecondaryAudienceScreens]);

  const handleClearSlide = useCallback(() => {
    slideSyncSeqRef.current++;
    slideSyncInFlightRef.current = false;
    latestLiveTextRef.current = "";
    lastThemeVersionRef.current = "none";
    const conn = connectorRef.current;
    const prevKey = conn ? `${conn.currentUuid || ""}::${conn.currentText || ""}` : "";
    if (prevKey && prevKey !== "::") {
      suppressedSlideKeyRef.current = prevKey;
    }
    setThemeInfo(null);
    setCurrentSlideText("");
    emitPrimaryBroadcast({
      type: "SLIDE_UPDATE",
      text: "",
      nextText: "",
      hasThemeInfo: true,
      themeInfo: null,
      motionClipState: { activeClip: null, nextClip: null }
    });
    clearAllSecondary();

    const allConnectors = [conn, ...getSecondaryConnectors()].filter(Boolean);
    if (allConnectors.length > 0) {
      Promise.allSettled(allConnectors.map((c) => c.clearSlideLayer?.())).then((results) => {
        if (results[0]?.status === "fulfilled" && results[0].value && suppressedSlideKeyRef.current === prevKey) {
          suppressedSlideKeyRef.current = "";
        }
      });
    }
  }, [clearAllSecondary, emitPrimaryBroadcast, getSecondaryConnectors]);

  const handleToggleAnimation = useCallback(() => {
    setConfig((prev) => ({
      ...prev,
      animationEnabled: prev.animationEnabled === false
    }));
  }, []);

  const handleToggleTextEffect = useCallback(() => {
    setConfig((prev) => ({
      ...prev,
      textEffectEnabled: !prev.textEffectEnabled
    }));
  }, []);

  const handleToggleFavoritePreset = useCallback((id) => {
    if (!VALID_PRESET_IDS.has(id)) return;
    setConfig((prev) => {
      const list = Array.isArray(prev.favoritePresets) ? prev.favoritePresets : [];
      const exists = list.includes(id);
      return {
        ...prev,
        favoritePresets: exists ? list.filter((item) => item !== id) : [...list, id]
      };
    });
  }, []);

  const handleToggleFavoriteEffect = useCallback((id) => {
    if (!VALID_TEXT_EFFECT_IDS.has(id)) return;
    setConfig((prev) => {
      const list = Array.isArray(prev.favoriteEffects) ? prev.favoriteEffects : [];
      const exists = list.includes(id);
      return {
        ...prev,
        favoriteEffects: exists ? list.filter((item) => item !== id) : [...list, id]
      };
    });
  }, []);

  const handleApplyQuickPreset = useCallback((qp) => {
    if (!qp) return;
    setConfig((prev) => {
      if (qp.animationEnabled === false) {
        return { ...prev, animationEnabled: false };
      }
      return {
        ...prev,
        animationEnabled: true,
        presetId: qp.presetId || prev.presetId,
        durationSeconds: qp.durationSeconds || prev.durationSeconds
      };
    });
  }, []);

  const handlePreviousSlide = useCallback(() => {
    suppressedSlideKeyRef.current = "";
    resetSuppressedKeys();
    const allConnectors = [connectorRef.current, ...getSecondaryConnectors()].filter(Boolean);
    Promise.allSettled(allConnectors.map((c) => c.triggerPreviousSlide?.()));
  }, [getSecondaryConnectors, resetSuppressedKeys]);

  const handleNextSlide = useCallback(() => {
    suppressedSlideKeyRef.current = "";
    resetSuppressedKeys();
    const allConnectors = [connectorRef.current, ...getSecondaryConnectors()].filter(Boolean);
    Promise.allSettled(allConnectors.map((c) => c.triggerNextSlide?.()));
  }, [getSecondaryConnectors, resetSuppressedKeys]);

  const dispatchShortcutAction = useCallback(
    (action) => {
      if (!action?.type) return;
      switch (action.type) {
        case "clear":
          handleClearSlide();
          break;
        case "toggleAnimation":
          handleToggleAnimation();
          break;
        case "slideBefore":
          handlePreviousSlide();
          break;
        case "slideAfter":
          handleNextSlide();
          break;
        case "quickPreset": {
          const qp = (configRef.current?.quickPresets || []).find(
            (item) => item.id === action.presetId
          );
          if (qp) handleApplyQuickPreset(qp);
          break;
        }
        default:
          break;
      }
    },
    [
      handleClearSlide,
      handleToggleAnimation,
      handlePreviousSlide,
      handleNextSlide,
      handleApplyQuickPreset
    ]
  );
  dispatchShortcutActionRef.current = dispatchShortcutAction;

  // Configurable global keyboard shortcuts (disabled while configuring on Settings page)
  useEffect(() => {
    const onKeyDown = (e) => {
      if (showSettings) return;
      const action = resolveShortcutAction(e, configRef.current);
      if (!action) return;
      e.preventDefault();
      dispatchShortcutAction(action);
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showSettings, dispatchShortcutAction]);

  // Auto detect Windows displays on mount
  const handleScanScreens = useCallback(async () => {
    if (window.electronAPI?.getScreens) {
      try {
        const screens = await window.electronAPI.getScreens();
        setScreensList(screens);
        setSelectedScreenIndex((prev) => {
          if (screens.length > 1 && (prev >= screens.length || prev === 0)) return 1;
          if (screens.length === 1) return 0;
          return prev;
        });
        return;
      } catch (_) {}
    }

    if ("getScreenDetails" in window) {
      try {
        const details = await window.getScreenDetails();
        screenDetailsRef.current = details;
        setScreensList([...details.screens]);
        if (details.screens.length > 1) setSelectedScreenIndex(1);
      } catch (_) {}
    }
  }, []);

  useEffect(() => {
    handleScanScreens();
  }, [handleScanScreens]);

  // Track remote smartphone clients and receive remote commands
  useEffect(() => {
    if (!window.electronAPI) return;

    const unsubs = [];

    if (window.electronAPI.onRemoteClientCountChange) {
      unsubs.push(
        window.electronAPI.onRemoteClientCountChange((count) => {
          setRemoteClientCount(count);
        })
      );
    }

    if (window.electronAPI.onRemoteConfigUpdate) {
      unsubs.push(
        window.electronAPI.onRemoteConfigUpdate((configDelta) => {
          setConfig((prev) => {
            if (configDelta.countdownOverlay) {
              return {
                ...prev,
                ...configDelta,
                countdownOverlay: {
                  ...(prev.countdownOverlay || {}),
                  ...configDelta.countdownOverlay
                }
              };
            }
            return { ...prev, ...configDelta };
          });
        })
      );
    }

    if (window.electronAPI.onRemoteActionTrigger) {
      unsubs.push(
        window.electronAPI.onRemoteActionTrigger((action) => {
          if (action === "clear-slide") {
            handleClearSlide();
          } else if (action === "start-countdown") {
            handleStartCountdown();
          } else if (action === "pause-countdown") {
            handlePauseCountdown();
          } else if (action === "reset-countdown") {
            handleResetCountdown();
          } else if (action === "toggle-countdown") {
            handleToggleCountdownOverlay();
          } else if (action === "toggle-ticker") {
            handleToggleTickerOverlay();
          } else if (action === "toggle-motion") {
            toggleMotionLyricEnabled();
          }
        })
      );
    }

    return () => {
      unsubs.forEach((unsub) => {
        try {
          unsub();
        } catch (_) {}
      });
    };
  }, [
    handleClearSlide,
    handleStartCountdown,
    handlePauseCountdown,
    handleResetCountdown,
    handleToggleCountdownOverlay,
    handleToggleTickerOverlay,
    toggleMotionLyricEnabled
  ]);

  // Sync state to remote smartphone clients
  useEffect(() => {
    if (!window.electronAPI?.syncRemoteState) return;

    window.electronAPI.syncRemoteState({
      config,
      countdownRuntime,
      motionLyricEnabled: Boolean(motionLyricEnabled),
      slideSummary: {
        text: currentSlideText,
        hasMedia: hasSlideMedia,
        group: proMeta.currSlideGroup || "",
        position: proMeta.slidePosition || null,
        themeName: themeInfo?.themeName || ""
      }
    });
  }, [
    config,
    countdownRuntime,
    motionLyricEnabled,
    currentSlideText,
    hasSlideMedia,
    proMeta.currSlideGroup,
    proMeta.slidePosition,
    themeInfo?.themeName
  ]);

  const handleIdentifyOutput = useCallback(
    async (output) => {
      if (!window.electronAPI?.identifyDisplays || !output) return;
      try {
        const payload = buildSingleOutputIdentifyPayload(output, screensList);
        const res = await window.electronAPI.identifyDisplays(payload);
        if (res && typeof res === "object") {
          setIdentifyingOutputId(res.active ? String(res.key || "") : "");
        } else {
          setIdentifyingOutputId(res ? String(output.id || "") : "");
        }
      } catch (_) {}
    },
    [screensList]
  );

  const handleUpdateOutputsConfig = useCallback(
    (nextOutputs, nextPrimaryPreviewId) => {
      const safeList = Array.isArray(nextOutputs) && nextOutputs.length > 0 ? nextOutputs : configuredOutputs;
      const safePrimaryId = safeList.some((o) => o.id === nextPrimaryPreviewId)
        ? nextPrimaryPreviewId
        : safeList.some((o) => o.id === configRef.current?.primaryPreviewOutputId)
        ? configRef.current.primaryPreviewOutputId
        : safeList[0].id;
      const legacyIdx = safeList[0]?.proScreenIndex ?? -1;

      setConfig((prev) => ({
        ...prev,
        outputs: safeList,
        primaryPreviewOutputId: safePrimaryId,
        propresenterScreenIndex: legacyIdx
      }));

      if (isProjectorLive && window.electronAPI?.launchOutputs) {
        const activeList = safeList.filter((o) => o.enabled !== false);
        if (activeList.length > 0) {
          window.electronAPI.launchOutputs(activeList);
        } else {
          window.electronAPI.closeAllOutputs?.();
        }
      }
    },
    [configuredOutputs, isProjectorLive]
  );

  const handleToggleProjector = async () => {
    if (window.electronAPI?.launchOutputs) {
      if (isProjectorLive) {
        window.electronAPI.closeAllOutputs?.();
      } else {
        const targets = enabledOutputs.length > 0 ? enabledOutputs : [];
        if (targets.length === 0) {
          setOutputMenuOpen(true);
          return;
        }
        window.electronAPI.launchOutputs(targets);
      }
      return;
    }

    if (window.electronAPI?.launchProjector) {
      if (isProjectorLive) {
        window.electronAPI.closeProjector();
      } else {
        window.electronAPI.launchProjector(selectedScreenIndex);
      }
      return;
    }

    // Web browser fallback: support multiple popup windows per enabled output
    if (popupWindowsMapRef.current.size > 0 || (popupWindowRef.current && !popupWindowRef.current.closed)) {
      for (const [, win] of popupWindowsMapRef.current.entries()) {
        try {
          if (win && !win.closed) win.close();
        } catch (_) {}
      }
      popupWindowsMapRef.current.clear();
      if (popupWindowRef.current && !popupWindowRef.current.closed) {
        popupWindowRef.current.close();
      }
      popupWindowRef.current = null;
      setIsProjectorLive(false);
      return;
    }

    const targets = enabledOutputs.length > 0 ? enabledOutputs : [primaryOutput];
    const screens = screenDetailsRef.current?.screens || screensList;
    let openedAny = false;
    for (const out of targets) {
      const url = `${window.location.origin}${window.location.pathname}?mode=projector&outputId=${encodeURIComponent(out.id)}`;
      const { index } = resolveOutputDisplay(out, screens);
      const targetScreen = screens?.[index];
      const windowFeatures = targetScreen
        ? `left=${targetScreen.availLeft ?? targetScreen.left ?? 0},top=${targetScreen.availTop ?? targetScreen.top ?? 0},width=${targetScreen.availWidth ?? targetScreen.width ?? 1920},height=${targetScreen.availHeight ?? targetScreen.height ?? 1080},menubar=no,toolbar=no,location=no,status=no,resizable=yes`
        : "width=1920,height=1080,menubar=no,toolbar=no,location=no,status=no";
      const win = window.open(url, `LyricProjectorWindow_${out.id}`, windowFeatures);
      if (win) {
        openedAny = true;
        popupWindowsMapRef.current.set(out.id, win);
        popupWindowRef.current = win;
        win.focus();
        win.addEventListener("beforeunload", () => {
          popupWindowsMapRef.current.delete(out.id);
          if (popupWindowsMapRef.current.size === 0) {
            popupWindowRef.current = null;
            setIsProjectorLive(false);
          }
        });
      }
    }
    if (openedAny) setIsProjectorLive(true);
  };

  const handleToggleLivePopout = () => {
    const rect = stageViewportRef.current?.getBoundingClientRect();
    const bounds = rect
      ? {
          width: Math.round(rect.width),
          height: Math.round(rect.height),
          left: Math.round(rect.left),
          top: Math.round(rect.top)
        }
      : { width: 720, height: 405, left: 0, top: 0 };

    if (window.electronAPI?.launchLivePopout) {
      if (isLivePopoutOpen) {
        window.electronAPI.closeLivePopout();
      } else {
        window.electronAPI.launchLivePopout(bounds);
      }
      return;
    }

    if (livePopoutRef.current && !livePopoutRef.current.closed) {
      livePopoutRef.current.close();
      livePopoutRef.current = null;
      setIsLivePopoutOpen(false);
      return;
    }

    const url = `${window.location.origin}${window.location.pathname}?mode=live-popout`;
    const win = window.open(
      url,
      "LiveProgramPopout",
      `width=${bounds.width},height=${bounds.height},menubar=no,toolbar=no,location=no,status=no,resizable=yes`
    );
    if (win) {
      livePopoutRef.current = win;
      setIsLivePopoutOpen(true);
      win.focus();
      win.addEventListener("beforeunload", () => {
        livePopoutRef.current = null;
        setIsLivePopoutOpen(false);
      });
    }
  };

  const primaryOutputDisplay = resolveOutputDisplay(primaryOutput, screensList);
  const activeScreenLabel =
    enabledOutputs.length > 1
      ? `${enabledOutputs.length} Output`
      : enabledOutputs.length === 1
      ? (() => {
          const d = resolveOutputDisplay(enabledOutputs[0], screensList);
          return d.screen?.label || `Layar ${d.index + 1}`;
        })()
      : screensList[primaryOutputDisplay.index]?.label || `Belum ada output aktif`;

  return (
    <div className={`pro-app-container ${showSettings ? "settings-view" : "live-view"}`}>
      {/* Top Header */}
      <header
        className="pro-header"
        style={showMotionStudio ? { display: "none" } : undefined}
      >
        <div className="pro-header-left">
          <div className="pro-header-brand">
            <img
              src={appIconUrl}
              alt="ProPresenter Lyric Animator"
              className="pro-logo-icon"
            />
          </div>

          <div
            className={`pro-status-indicator ${connStatus.connected ? "connected" : "disconnected"}`}
            title={connStatus.message || (connStatus.connected ? "Terhubung" : "Terputus")}
          >
            <span className="status-dot" />
            <span className="status-text">
              {connStatus.message || (connStatus.connected ? "Terhubung" : "Terputus")}
            </span>
          </div>

          <button
            className="btn-secondary"
            onClick={handleReconnect}
            title="Hubungkan Ulang ke ProPresenter"
          >
            <span>↻</span>
            <span className="btn-reconnect-text"> Reconnect</span>
          </button>
        </div>

        <div className="pro-header-spacer" aria-hidden="true" />

        <div className="pro-header-actions">
          {/* Isolated Motion Lyric Studio Mode Toggle */}
          <button
            type="button"
            className={`btn-guide-nav ${showMotionStudio ? "active" : ""}`}
            onClick={() => {
              setShowSettings(false);
              setShowMotionStudio((prev) => !prev);
            }}
            title="Masuk ke Motion Lyric Studio (Editor Mini-AE, Auto-Generate, Render WebM/MOV Alpha)"
          >
            <span className="guide-btn-text">
              {showMotionStudio ? "Kembali Live" : "Motion Studio"}
            </span>
          </button>

          <span className="pro-header-divider" aria-hidden="true" />

          {/* Direct Windows Display & Multi-Output Dropdown + Round Live Toggle */}
          <div className="screen-select-wrap" ref={outputDropdownRef}>
            <button
              type="button"
              className={`screen-select output-dropdown-trigger ${displayConflicts.hasConflicts ? "has-warning" : ""}`}
              onClick={() => setOutputMenuOpen((prev) => !prev)}
              aria-haspopup="menu"
              aria-expanded={outputMenuOpen}
              title={
                displayConflicts.hasConflicts
                  ? "Ada output aktif memakai layar fisik yang sama — klik untuk cek"
                  : `Output aktif: ${activeScreenLabel}`
              }
            >
              <span className="output-trigger-label">
                🖥️ {activeScreenLabel}
                {displayConflicts.hasConflicts ? " ⚠" : ""}
              </span>
              <span className="output-trigger-caret" aria-hidden="true">▾</span>
            </button>

            {outputMenuOpen &&
              createPortal(
                <div
                  ref={outputMenuRef}
                  className="output-dropdown-menu"
                  role="menu"
                  style={{
                    position: "fixed",
                    top: `${outputMenuPos.top}px`,
                    right: `${outputMenuPos.right}px`,
                    zIndex: 9999
                  }}
                >
                  <div className="output-dropdown-header">
                    <span>Daftar Output ({enabledOutputs.length} aktif)</span>
                  </div>

                  {displayConflicts.hasConflicts && (
                    <div className="output-dropdown-warning">
                      ⚠ Lebih dari 1 output aktif memakai layar fisik yang sama.
                    </div>
                  )}

                  <div className="output-dropdown-list">
                    {configuredOutputs.map((out) => {
                      const disp = resolveOutputDisplay(out, screensList);
                      const connInfo = getOutputConnectionConfig(out, config);
                      const connScreens = audienceScreensByConnKey[connInfo.connKey] || [];
                      const scrObj =
                        (out.proScreenUuid && connScreens.find((s) => s.uuid === out.proScreenUuid)) ||
                        (out.proScreenIndex >= 0 && connScreens[out.proScreenIndex]) ||
                        null;
                      const conflictWith = displayConflicts.duplicatesByOutputId[out.id] || [];

                      return (
                        <div
                          key={out.id}
                          className={`output-dropdown-item ${out.enabled ? "enabled" : "disabled"} ${conflictWith.length > 0 ? "conflict" : ""}`}
                        >
                          <label className="output-dropdown-item-main">
                            <input
                              type="checkbox"
                              checked={out.enabled !== false}
                              onChange={(e) => {
                                const nextOutputs = configuredOutputs.map((item) =>
                                  item.id === out.id ? { ...item, enabled: e.target.checked } : item
                                );
                                handleUpdateOutputsConfig(nextOutputs, config.primaryPreviewOutputId);
                              }}
                            />
                            <div className="output-dropdown-item-info">
                              <div className="output-dropdown-item-title">
                                <span>{out.name}</span>
                                {out.id === primaryOutput.id && (
                                  <span className="output-preview-pill">Preview</span>
                                )}
                              </div>
                              <div className="output-dropdown-item-sub">
                                {disp.screen?.label || `Layar ${disp.index + 1}`}
                                {scrObj ? ` • ${scrObj.name}` : ""}
                                {connInfo.isCustom ? ` • ${connInfo.host}:${connInfo.port}` : ""}
                              </div>
                              {conflictWith.length > 0 && (
                                <div className="output-dropdown-item-warn">
                                  ⚠ Layar sama dengan: {conflictWith.join(", ")}
                                </div>
                              )}
                            </div>
                          </label>
                          <button
                            type="button"
                            className={`btn-output-identify ${identifyingOutputId === out.id ? "active" : ""}`}
                            onClick={() => handleIdentifyOutput(out)}
                            title={`Tampilkan tanda IDENTIFY di layar ${out.name}`}
                          >
                            {identifyingOutputId === out.id ? "Tutup" : "Identify"}
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {screensList.length > 0 && configuredOutputs.length === 1 && (
                    <div className="output-dropdown-quick-screens">
                      <div className="output-dropdown-subhead">Pilih Layar Fisik</div>
                      {screensList.map((scr, idx) => {
                        const active =
                          (configuredOutputs[0].displayId &&
                            String(configuredOutputs[0].displayId) === String(scr.id)) ||
                          (!configuredOutputs[0].displayId &&
                            configuredOutputs[0].displayIndex === idx);
                        return (
                          <button
                            key={scr.id || idx}
                            type="button"
                            className={`output-dropdown-action ${active ? "active" : ""}`}
                            onClick={() => {
                              setSelectedScreenIndex(idx);
                              const nextOutputs = configuredOutputs.map((item, i) =>
                                i === 0
                                  ? { ...item, displayId: String(scr.id || ""), displayIndex: idx }
                                  : item
                              );
                              handleUpdateOutputsConfig(nextOutputs, config.primaryPreviewOutputId);
                              setOutputMenuOpen(false);
                            }}
                          >
                            <span>
                              {active ? "✓ " : ""}
                              {scr.label || `Layar ${idx + 1}`}
                              {scr.isPrimary ? " [Utama]" : " [Eksternal]"}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="output-dropdown-divider" />

                  <button
                    type="button"
                    className="output-dropdown-action"
                    onClick={() => {
                      setOutputMenuOpen(false);
                      setSettingsInitialTab("connection");
                      setShowSettings(true);
                    }}
                  >
                    <span>⚙ Atur Multi Output &amp; Koneksi...</span>
                  </button>
                </div>,
                document.body
              )}

            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                handleScanScreens();
                handleRefreshAllAudienceScreens();
              }}
              title="Muat ulang daftar layar Windows & Screen ProPresenter"
            >
              ↻
            </button>

            <button
              type="button"
              className={`btn-output-toggle ${isProjectorLive ? "live" : "offline"}`}
              onClick={handleToggleProjector}
              title={
                isProjectorLive
                  ? `Output Aktif (Live) di ${activeScreenLabel} — Klik untuk matikan semua output`
                  : `Output Non-Aktif — Klik untuk buka Live (${activeScreenLabel})`
              }
              aria-label={
                isProjectorLive ? "Matikan semua layar output live" : `Buka layar output di ${activeScreenLabel}`
              }
            >
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.3"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="2" y="4" width="20" height="13" rx="2" />
                <path d="M8 21h8" />
                <path d="M12 17v4" />
              </svg>
            </button>
          </div>

          <span className="pro-header-divider" aria-hidden="true" />

          {/* Smartphone Web Remote Control Button */}
          <button
            type="button"
            className={`btn-remote-status ${remoteClientCount > 0 ? "connected" : ""}`}
            onClick={() => setShowRemoteModal(true)}
            title={
              remoteClientCount > 0
                ? `${remoteClientCount} HP terhubung — Klik untuk lihat QR / URL`
                : "Kontrol lewat HP — Klik untuk scan QR Code"
            }
          >
            <span className="remote-btn-text">
              {remoteClientCount > 0 ? "Terhubung HP" : "Kontrol HP"}
            </span>
            {remoteClientCount > 0 && (
              <span className="remote-count-num">({remoteClientCount})</span>
            )}
          </button>

          <button
            type="button"
            className={`btn-secondary btn-settings-nav ${showSettings ? "active" : ""}`}
            onClick={() => setShowSettings(true)}
            disabled={showSettings}
            title={
              showSettings
                ? "Sedang berada di halaman Pengaturan"
                : "Buka Pengaturan Shortcut & Tombol Cepat"
            }
          >
            <span className="btn-settings-nav-text">Pengaturan</span>
          </button>

          {/* User Guide Modal Button */}
          <button
            type="button"
            className="btn-guide-nav"
            onClick={() => setShowGuideModal(true)}
            title="Buka Buku Panduan Pengguna Lengkap & Referensi Shortcut"
          >
            <span className="guide-btn-text">Panduan</span>
          </button>
        </div>
      </header>

      {showSettings && (
        <SettingsView
          config={config}
          onUpdateConfig={setConfig}
          onBack={() => setShowSettings(false)}
          countdownRuntime={countdownRuntime}
          onStartTimer={handleStartCountdown}
          onPauseTimer={handlePauseCountdown}
          onResetTimer={handleResetCountdown}
          updateState={updateState}
          onCheckForUpdates={handleCheckForUpdates}
          onDownloadUpdate={handleDownloadUpdate}
          onQuitAndInstall={handleQuitAndInstall}
          initialTab={settingsInitialTab}
          screensList={screensList}
          audienceScreensByConnKey={audienceScreensByConnKey}
          primaryConnStatus={connStatus}
          secondaryConnStatusByKey={secondaryConnStatusByKey}
          identifyingOutputId={identifyingOutputId}
          onScanScreens={handleScanScreens}
          onIdentifyOutput={handleIdentifyOutput}
          onRefreshAudienceScreens={handleRefreshAllAudienceScreens}
          onFetchScreensForEndpoint={fetchScreensForEndpoint}
          onUpdateOutputs={handleUpdateOutputsConfig}
          videoInputConfig={videoInputConfig}
          videoInputStatusByWindow={videoInputStatusByWindow}
          onUpdateVideoInputConfig={handleUpdateVideoInputConfig}
        />
      )}

      {showMotionStudio && !showSettings && (
        <ErrorBoundary>
          <Suspense
            fallback={
              <div
                style={{
                  display: "grid",
                  placeItems: "center",
                  height: "calc(100vh - 52px)",
                  background: "var(--background, #09090b)",
                  color: "var(--muted-foreground, #8e919e)",
                  fontSize: "0.85rem"
                }}
              >
                Memuat Motion Lyric Studio...
              </div>
            }
          >
            <LazyMotionStudioView onBack={() => setShowMotionStudio(false)} />
          </Suspense>
        </ErrorBoundary>
      )}

      {/* Main Grid: Control & Live Stage */}
      <div
        className="pro-grid"
        style={{ display: showSettings || showMotionStudio ? "none" : undefined }}
      >
        {/* Left Column: ProPresenter Sync & Animation */}
        <aside className="pro-sidebar">
          {/* ProPresenter Connection & Theme Sync */}
          <div className="card card-connection">
            <h2 className="card-title">📡 Koneksi &amp; Theme ProPresenter</h2>

            {proMeta.audienceScreens.length > 0 && (
              <div className="form-group">
                <label>
                  Ikuti Screen / Look ProPresenter
                  {configuredOutputs.length > 1 ? ` (${primaryOutput.name})` : ""}
                </label>
                <select
                  value={effectiveProScreenIndex}
                  onChange={(e) => {
                    const nextIdx = Number(e.target.value);
                    const picked = proMeta.audienceScreens[nextIdx] || null;
                    const nextOutputs = configuredOutputs.map((out) =>
                      out.id === primaryOutput.id
                        ? {
                            ...out,
                            proScreenUuid: picked?.uuid || "",
                            proScreenIndex: nextIdx
                          }
                        : out
                    );
                    handleUpdateOutputsConfig(nextOutputs, primaryOutput.id);
                  }}
                >
                  {proMeta.audienceScreens.map((scr) => (
                    <option key={scr.uuid || scr.index} value={scr.index}>
                      {scr.name} ({scr.width}x{scr.height})
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="theme-status-box">
              <div className="theme-status-meta">
                <div>
                  <strong>Look Aktif:</strong> {proMeta.lookName || "-"}
                </div>
                <div>
                  <strong>Presentasi:</strong> {proMeta.presentationName || "-"}
                </div>
                <div>
                  <strong>Theme Terbaca:</strong>{" "}
                  {themeInfo
                    ? themeInfo.source === "bible-theme"
                      ? `${themeInfo.themeName}${themeInfo.slideName ? ` • ${themeInfo.slideName}` : ""} (Bible Theme)`
                      : themeInfo.source === "look-theme"
                      ? `${themeInfo.themeName}${themeInfo.slideName ? ` • ${themeInfo.slideName}` : ""} (Look Override)`
                      : themeInfo.matchedByLayout
                      ? `${themeInfo.themeName}${themeInfo.slideName ? ` • ${themeInfo.slideName}` : ""} (Slide Theme)`
                      : "Layout Bawaan Slide (Tanpa Look Override)"
                    : "Menunggu slide / file .pro"}
                </div>
                {lookSlideDisabled && (
                  <div style={{ color: "#fbbf24", fontSize: "0.72rem" }}>
                    ⚠ Slide disembunyikan oleh Look pada screen ini.
                  </div>
                )}
                {lookPresentationUuid &&
                  lookSlideAllowed &&
                  themeInfo?.source !== "look-theme" &&
                  themeInfo?.source !== "bible-theme" && (
                    <div style={{ color: "#fbbf24", fontSize: "0.72rem" }}>
                      ⚠ Theme Look ({lookPresentationUuid.slice(0, 8)}…) tidak ditemukan di folder Themes PC ini.
                    </div>
                  )}
                {activePropLayouts.some((p) => !p?.layout?.elements?.length && p?.thumbnailUrl) && (
                  <div style={{ color: "#fbbf24", fontSize: "0.72rem" }}>
                    ⚠ Prop memakai thumbnail statis (layout lokal tidak terbaca).
                  </div>
                )}
                {showPropsLayer && (
                  <div>
                    <strong>Prop Aktif:</strong>{" "}
                    {activePropsList.length > 0
                      ? activePropsList.map((p) => p.name).join(", ")
                      : "Aktif"}
                  </div>
                )}
                {activeMedia && (
                  <div>
                    <strong>Media Aktif:</strong> {activeMedia.name} ({activeMedia.mediaType})
                  </div>
                )}
              </div>

              <div className="layers-channel-strip">
                <span className={`layer-strip-item ${showVideoInputLayer ? "active" : ""}`}>
                  Live Input
                </span>
                <span className={`layer-strip-item ${showMediaLayer ? "active" : ""}`}>
                  Media
                </span>
                <span className={`layer-strip-item ${!lookSlideDisabled && proMeta.layers?.slide ? "active" : ""}`}>
                  Slide
                </span>
                <span className={`layer-strip-item ${showPropsLayer ? "active" : ""}`}>
                  Props
                </span>
                <span className={`layer-strip-item ${proMeta.layers?.announcements ? "active" : ""}`}>
                  Announcements
                </span>
                <span className={`layer-strip-item ${showMessageOverlay ? "active" : ""}`}>
                  Messages
                </span>
              </div>
            </div>
          </div>

          {/* Animation Settings */}
          <div className="card card-animation">
            <h2 className="card-title">🎨 Animasi Teks (After Effects)</h2>

            {config.quickPresets?.length > 0 && (
              <div className="quick-preset-row">
                {config.quickPresets.map((qp) => {
                  const isMatch =
                    qp.animationEnabled === false
                      ? config.animationEnabled === false
                      : config.animationEnabled !== false &&
                        config.presetId === qp.presetId &&
                        Math.abs((config.durationSeconds || 1.0) - qp.durationSeconds) < 0.05;
                  return (
                    <button
                      key={qp.id}
                      type="button"
                      className={`btn-quick-preset ${isMatch ? "active" : ""} ${
                        qp.animationEnabled === false ? "liturgy" : ""
                      }`}
                      onClick={() => handleApplyQuickPreset(qp)}
                      title={`${qp.label}: ${
                        qp.animationEnabled === false
                          ? "Ikut Animasi / Transisi ProPresenter"
                          : `${allAnimPresets[qp.presetId]?.name || qp.presetId} (${qp.durationSeconds.toFixed(1)}s)`
                      }${qp.shortcut ? ` — Shortcut: ${qp.shortcut}` : ""}`}
                    >
                      <span>{qp.label}</span>
                      {qp.shortcut && <kbd className="shortcut-kbd">{qp.shortcut}</kbd>}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="form-group">
              <label>Preset Animasi In &amp; Out</label>
              {(() => {
                const favPresetIds = Array.isArray(config.favoritePresets)
                  ? config.favoritePresets
                  : [];
                const isPresetFav = favPresetIds.includes(config.presetId);
                return (
                  <div className="select-with-fav">
                    <FavoriteSelect
                      value={config.presetId}
                      onChange={(nextId) => setConfig({ ...config, presetId: nextId })}
                      categories={allAnimCategories}
                      itemsById={allAnimPresets}
                      favoriteIds={favPresetIds}
                      onToggleFavorite={handleToggleFavoritePreset}
                      ariaLabel="Preset Animasi In & Out"
                      previewMode="animation"
                      previewOptions={{
                        durationSeconds: config.durationSeconds,
                        sampleText: displaySlideText,
                        themeInfo,
                        activeMedia
                      }}
                    />
                    <button
                      type="button"
                      className={`btn-fav-star ${isPresetFav ? "active" : ""}`}
                      onClick={() => handleToggleFavoritePreset(config.presetId)}
                      title={
                        isPresetFav
                          ? "Hapus animasi ini dari Favorit"
                          : "Tambah animasi ini ke Favorit"
                      }
                      aria-label={
                        isPresetFav
                          ? "Hapus animasi ini dari Favorit"
                          : "Tambah animasi ini ke Favorit"
                      }
                      aria-pressed={isPresetFav}
                    >
                      {isPresetFav ? "★" : "☆"}
                    </button>
                  </div>
                );
              })()}
            </div>

            <div className="form-group">
              <div className="flex-between">
                <label>Durasi Animasi</label>
                <span className="value-tag">{Number(config.durationSeconds || 1.0).toFixed(1)}s</span>
              </div>
              <Slider
                min={0.5}
                max={5.0}
                step={0.1}
                value={config.durationSeconds}
                onChange={(val) => setConfig({ ...config, durationSeconds: val })}
                aria-label="Durasi Animasi"
              />
            </div>

            <div className="fx-section-box">
              <div className="fx-section-header">
                <span className="fx-section-title">⚡ Transisi Saat Animasi Off</span>
                <OffTransitionSegment
                  value={config.offTransitionMode}
                  disabled={config.animationEnabled !== false}
                  onChange={(mode) => setConfig({ ...config, offTransitionMode: mode })}
                />
              </div>
            </div>

            <div className="fx-section-box">
              <div className="fx-section-header">
                <span className="fx-section-title">〰️ Efek Teks (Wiggle &amp; Distorsi)</span>
              </div>

              <div className="fx-controls-body">
                <div className="form-group">
                  {(() => {
                    const currentFxId = config.textEffectId || "ae-wiggle-pos";
                    const favEffectIds = Array.isArray(config.favoriteEffects)
                      ? config.favoriteEffects
                      : [];
                    const isEffectFav = favEffectIds.includes(currentFxId);
                    return (
                      <div className="select-with-fav">
                        <FavoriteSelect
                          value={currentFxId}
                          onChange={(nextId) => setConfig({ ...config, textEffectId: nextId })}
                          categories={allTextEffectCategories}
                          itemsById={allTextEffects}
                          favoriteIds={favEffectIds}
                          onToggleFavorite={handleToggleFavoriteEffect}
                          ariaLabel="Pilih Efek Teks Bergoyang"
                          previewMode="effect"
                          previewOptions={{
                            intensity: config.textEffectIntensity,
                            speed: config.textEffectSpeed,
                            sampleText: displaySlideText,
                            themeInfo,
                            activeMedia
                          }}
                        />
                        <button
                          type="button"
                          className={`btn-fav-star ${isEffectFav ? "active" : ""}`}
                          onClick={() => handleToggleFavoriteEffect(currentFxId)}
                          title={
                            isEffectFav
                              ? "Hapus efek teks ini dari Favorit"
                              : "Tambah efek teks ini ke Favorit"
                          }
                          aria-label={
                            isEffectFav
                              ? "Hapus efek teks ini dari Favorit"
                              : "Tambah efek teks ini ke Favorit"
                          }
                          aria-pressed={isEffectFav}
                        >
                          {isEffectFav ? "★" : "☆"}
                        </button>
                      </div>
                    );
                  })()}
                </div>

                <div className="fx-sliders-grid">
                  <div className="form-group">
                    <div className="flex-between">
                      <label>Intensitas</label>
                      <span className="value-tag">
                        {Number(config.textEffectIntensity || 1.0).toFixed(1)}x
                      </span>
                    </div>
                    <Slider
                      min={0.2}
                      max={2.5}
                      step={0.1}
                      value={config.textEffectIntensity ?? 1.0}
                      onChange={(val) =>
                        setConfig({
                          ...config,
                          textEffectIntensity: val
                        })
                      }
                      aria-label="Intensitas Efek Teks"
                    />
                  </div>

                  <div className="form-group">
                    <div className="flex-between">
                      <label>Kecepatan</label>
                      <span className="value-tag">
                        {Number(config.textEffectSpeed || 1.0).toFixed(1)}x
                      </span>
                    </div>
                    <Slider
                      min={0.2}
                      max={3.0}
                      step={0.1}
                      value={config.textEffectSpeed ?? 1.0}
                      onChange={(val) =>
                        setConfig({
                          ...config,
                          textEffectSpeed: val
                        })
                      }
                      aria-label="Kecepatan Efek Teks"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </aside>

        {/* Right Column: Live Monitor & Output Preview */}
        {(() => {
          const baseEffectiveSlide = resolveEffectiveSlideConfig(
            config,
            displaySlideText,
            proMeta.presentationName,
            proMeta.currSlideGroup
          );
          const isCurrentScripture =
            Boolean(isSlideActive && displaySlideText) &&
            (baseEffectiveSlide.isScriptureModeActive || themeInfo?.source === "bible-theme");
          const isCurrentVideoLyric = Boolean(isSlideActive && hasSlideVideo);
          const isAutoCalmMode = isCurrentScripture || isCurrentVideoLyric;
          if (isSlideActive) {
            wasScriptureSlideRef.current = isAutoCalmMode;
          }
          const keepCalmFadeOnClear = !isSlideActive && wasScriptureSlideRef.current;
          const effectiveSlide = isAutoCalmMode
            ? {
                ...baseEffectiveSlide,
                animationEnabled: false,
                offTransitionMode: "fade",
                textEffectEnabled: false,
                isScriptureModeActive: isCurrentScripture
              }
            : baseEffectiveSlide;
          const stageEffectiveSlide = keepCalmFadeOnClear
            ? {
                ...baseEffectiveSlide,
                animationEnabled: false,
                offTransitionMode: "fade",
                textEffectEnabled: false,
                isScriptureModeActive: false
              }
            : effectiveSlide;
          const showAutoModeBadge = isAutoCalmMode;
          const autoModeBadgeLabel = isCurrentVideoLyric
            ? "Video Lirik Slide terdeteksi"
            : "Ayat Alkitab terdeteksi";

          return (
            <main className="pro-main-preview">
              <div className="preview-toolbar">
                <span className="preview-title live-program-tally">Live Program</span>
                <span className="preview-hint">
                  {isSlideActive
                    ? proMeta.slidePosition
                      ? `${proMeta.currSlideGroup ? `${proMeta.currSlideGroup} • ` : ""}Slide ${proMeta.slidePosition.index}/${proMeta.slidePosition.total}${hasSlideMedia && !displaySlideText ? " (Video)" : ""}`
                      : hasSlideMedia
                      ? "Slide Aktif Menampilkan Video"
                      : "Slide Aktif Menampilkan Lirik"
                    : activeMedia
                    ? "Background Media Aktif"
                    : "Slide Kosong (Clear)"}
                </span>
                <div className="preview-tools">
                  <button
                    type="button"
                    className={`btn-anim-toggle ${motionLyricEnabled ? "on" : "off"}`}
                    onClick={toggleMotionLyricEnabled}
                    title="Aktifkan/Matikan pemutaran otomatis Motion Lyric terdaftar saat klik slide ProPresenter"
                    aria-pressed={Boolean(motionLyricEnabled)}
                  >
                    Motion
                  </button>

                  <button
                    type="button"
                    className={`btn-anim-toggle ${config.countdownOverlay?.countdownEnabled ? "on" : "off"}`}
                    onClick={handleToggleCountdownOverlay}
                    title={
                      config.countdownOverlay?.countdownEnabled
                        ? `Hitung Mundur Aktif (${countdownRuntime?.isRunning ? formatCountdownTime(countdownRuntime.remainingSeconds) : "Siap"}) — Klik untuk nonaktifkan`
                        : "Hitung Mundur Nonaktif — Klik untuk aktifkan di layar"
                    }
                    aria-pressed={Boolean(config.countdownOverlay?.countdownEnabled)}
                  >
                    {config.countdownOverlay?.countdownEnabled && countdownRuntime?.isRunning
                      ? formatCountdownTime(countdownRuntime.remainingSeconds)
                      : "Countdown"}
                  </button>

                  <button
                    type="button"
                    className={`btn-anim-toggle ${config.countdownOverlay?.tickerEnabled ? "on" : "off"}`}
                    onClick={handleToggleTickerOverlay}
                    title={
                      config.countdownOverlay?.tickerEnabled
                        ? "Running Text Aktif — Klik untuk nonaktifkan"
                        : "Running Text Nonaktif — Klik untuk aktifkan di layar"
                    }
                    aria-pressed={Boolean(config.countdownOverlay?.tickerEnabled)}
                  >
                    Ticker
                  </button>

                  <button
                    type="button"
                    className={`btn-anim-toggle ${effectiveSlide.textEffectEnabled ? "on" : "off"}`}
                    onClick={handleToggleTextEffect}
                    title={
                      isCurrentVideoLyric
                        ? "Efek Teks otomatis dimatikan saat Slide Video Lirik aktif"
                        : isCurrentScripture
                        ? "Efek Teks otomatis dimatikan saat Ayat Alkitab"
                        : config.textEffectEnabled
                        ? "Efek Teks Aktif — Klik untuk nonaktifkan"
                        : "Efek Teks Nonaktif — Klik untuk aktifkan"
                    }
                    aria-pressed={Boolean(effectiveSlide.textEffectEnabled)}
                  >
                    Efek
                  </button>

                  <button
                    type="button"
                    className={`btn-anim-toggle ${effectiveSlide.animationEnabled ? "on" : "off"}`}
                    onClick={handleToggleAnimation}
                    title={
                      isCurrentVideoLyric
                        ? "Animasi otomatis dimatikan (Mode Fade) saat Slide Video Lirik aktif"
                        : isCurrentScripture
                        ? "Animasi otomatis dimatikan (Mode Fade) saat Ayat Alkitab"
                        : config.animationEnabled !== false
                        ? "Animasi Teks Aktif — Klik untuk nonaktifkan"
                        : "Animasi Teks Nonaktif — Klik untuk aktifkan"
                    }
                    aria-pressed={Boolean(effectiveSlide.animationEnabled)}
                  >
                    Animasi
                  </button>

                  <OffTransitionSegment
                    value={effectiveSlide.offTransitionMode}
                    disabled={effectiveSlide.animationEnabled}
                    toolbar
                    onChange={(mode) => setConfig({ ...config, offTransitionMode: mode })}
                  />
                  {isExternalStageActive && showLocalPreviewWhileLive && (
                    <button
                      type="button"
                      className="btn-gpu-saver-toggle"
                      onClick={() => setShowLocalPreviewWhileLive(false)}
                      title="Istirahatkan render animasi & video duplikat di jendela kontrol agar FPS Output Proyektor maksimal"
                    >
                      Hemat GPU
                    </button>
                  )}
                  <button
                    type="button"
                    className={`btn-popout-sm ${isLivePopoutOpen ? "active" : ""}`}
                    onClick={handleToggleLivePopout}
                    title={
                      isLivePopoutOpen
                        ? "Tutup window Live Program Preview"
                        : "Buka Live Program sebagai window baru seukuran kotak saat ini"
                    }
                    aria-label={
                      isLivePopoutOpen
                        ? "Tutup window Live Program Preview"
                        : "Buka Live Program sebagai window baru"
                    }
                  >
                    <svg
                      width="15"
                      height="15"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.1"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M15 3h6v6" />
                      <path d="M10 14L21 3" />
                      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                    </svg>
                  </button>
                </div>
              </div>

              {/* The Viewport Stage (16:9 ProPresenter Compositor) */}
              <div className="stage-bay">
                <div
                  className={`scripture-detected-badge ${
                    showAutoModeBadge ? "visible" : ""
                  }`}
                  aria-hidden={!showAutoModeBadge}
                >
                  <span className="scripture-badge-dot" />
                  <span>{autoModeBadgeLabel}</span>
                </div>

                <div ref={stageViewportRef} className="stage-viewport">
                  {/* Layer 0: Global Instant-Standby Live Input (Capture Card from Switcher) */}
                  <VideoInputLayer
                    deviceId={videoInputConfig.deviceId}
                    label={videoInputConfig.label}
                    visible={showVideoInputLayer}
                    transition={layerTransitions.media}
                    onStatusChange={handleMainVideoInputStatus}
                  />

                  {pauseLocalStageForGpu ? (
                    <div className="stage-gpu-saver">
                      <div className="stage-gpu-saver-pill">
                        <span className="stage-gpu-saver-dot" />
                        <span>
                          {isProjectorLive
                            ? "OUTPUT LIVE AKTIF — FOKUS FPS PROYEKTOR"
                            : "POP-OUT PREVIEW AKTIF — HEMAT GPU"}
                        </span>
                      </div>

                      <div className="stage-gpu-saver-body">
                        {displaySlideText ? (
                          <p className="stage-gpu-saver-lyric">{displaySlideText}</p>
                        ) : (
                          <p className="stage-gpu-saver-empty">
                            {activeMedia
                              ? "Media latar sedang tampil tanpa teks lirik"
                              : "Menunggu slide atau media dari ProPresenter..."}
                          </p>
                        )}
                        {activeMedia?.name && (
                          <span className="stage-gpu-saver-media">
                            Media: {activeMedia.name}
                          </span>
                        )}
                      </div>

                      <div className="stage-gpu-saver-footer">
                        <small>
                          Preview animasi lokal diistirahatkan otomatis agar kelancaran Output maksimal
                        </small>
                        <button
                          type="button"
                          className="btn-gpu-saver-resume"
                          onClick={() => setShowLocalPreviewWhileLive(true)}
                        >
                          Tampilkan Preview Lokal
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      {/* Layer 1: Direct ProPresenter Media Video/Image */}
                      <MediaLayer
                        media={activeMedia}
                        transition={layerTransitions.media}
                        onVideoTelemetry={handleLocalMediaTelemetry}
                      />

                      {/* Layer 1.5: Isolated Motion Lyric Studio WebM Alpha Overlay (strictly opt-in) */}
                      <MotionLyricOverlay
                        activeClip={activeMotionClip}
                        nextClip={nextMotionClip}
                        onPlaybackError={handleMotionPlaybackError}
                      />

                      {/* Layer 2: ProPresenter Theme 1:1 + After Effects Text Animation (or ProPresenter Slide transition when OFF) */}
                      <ThemedLyricStage
                        text={activeMotionClip ? "" : displaySlideText}
                        themeInfo={themeInfo}
                        presetId={stageEffectiveSlide.presetId}
                        durationSeconds={stageEffectiveSlide.durationSeconds}
                        animationEnabled={stageEffectiveSlide.animationEnabled}
                        offTransitionMode={stageEffectiveSlide.offTransitionMode}
                        userOffTransitionMode={config.offTransitionMode || "fade"}
                        textEffectEnabled={stageEffectiveSlide.textEffectEnabled}
                        textEffectId={config.textEffectId || "ae-wiggle-pos"}
                        textEffectIntensity={config.textEffectIntensity ?? 1.0}
                        textEffectSpeed={config.textEffectSpeed ?? 1.0}
                        slideTransition={layerTransitions.slide}
                        countdownConfig={config.countdownOverlay}
                        countdownRuntime={countdownRuntime}
                        isInteractiveCountdown={true}
                        onCountdownPositionChange={handleCountdownPositionChange}
                        onCountdownFontSizeChange={handleCountdownFontSizeChange}
                        onSlideVideoTelemetry={handleLocalSlideTelemetry}
                      />

                      {/* Layer 2.5: ProPresenter Props Layer (atomic layout + text updates, zero theme flash) */}
                      <PropsLayer
                        props={propRenderState.layouts}
                        liveText={propRenderState.liveText}
                        cueTextBoxes={propRenderState.cueTextBoxes}
                      />

                      {/* Layer 3: Messages Layer */}
                      {showMessageOverlay && (
                        <div className="pro-message-overlay">{proMeta.stageMessage}</div>
                      )}

                      {!isSlideActive && !activeMedia && activePropLayouts.length === 0 && !(showVideoInputLayer && videoInputConfig.deviceId) && (
                        <div className="stage-placeholder">
                          <p>Menunggu slide atau media dari ProPresenter...</p>
                          <small>Tampilan mengikuti Theme &amp; Layer aktif di ProPresenter secara otomatis</small>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>

              <VideoDurationBar playback={effectiveVideoPlayback} />

          {/* Slide Before & After Monitor (Clickable Slide Navigation) */}
          <div className="slide-neighbors-grid">
            <button
              type="button"
              className="slide-neighbor-card before clickable"
              onClick={handlePreviousSlide}
              title={`Klik untuk pindah ke Slide Before${
                config.shortcuts?.slideBefore
                  ? ` (Shortcut: ${config.shortcuts.slideBefore})`
                  : ""
              }`}
            >
              <div className="slide-neighbor-header">
                <span className="slide-neighbor-title">
                  Slide Before
                  {config.shortcuts?.slideBefore && (
                    <kbd className="shortcut-kbd">{config.shortcuts.slideBefore}</kbd>
                  )}
                </span>
                {proMeta.prevSlide?.groupName && (
                  <span className="slide-neighbor-group">{proMeta.prevSlide.groupName}</span>
                )}
              </div>
              <div className="slide-neighbor-body">
                {proMeta.prevSlide?.text ? (
                  <p className="slide-neighbor-text">{proMeta.prevSlide.text}</p>
                ) : (
                  <p className="slide-neighbor-empty">Belum ada slide sebelumnya</p>
                )}
              </div>
            </button>

            <button
              type="button"
              className="slide-neighbor-card after clickable"
              onClick={handleNextSlide}
              title={`Klik untuk pindah ke Slide After${
                config.shortcuts?.slideAfter
                  ? ` (Shortcut: ${config.shortcuts.slideAfter})`
                  : ""
              }`}
            >
              <div className="slide-neighbor-header">
                <span className="slide-neighbor-title">
                  Slide After
                  {config.shortcuts?.slideAfter && (
                    <kbd className="shortcut-kbd">{config.shortcuts.slideAfter}</kbd>
                  )}
                </span>
                {proMeta.afterSlide?.groupName && (
                  <span className="slide-neighbor-group">{proMeta.afterSlide.groupName}</span>
                )}
              </div>
              <div className="slide-neighbor-body">
                {proMeta.afterSlide?.text || nextSlideText ? (
                  <p className="slide-neighbor-text">{proMeta.afterSlide?.text || nextSlideText}</p>
                ) : (
                  <p className="slide-neighbor-empty">Tidak ada slide berikutnya</p>
                )}
              </div>
            </button>
          </div>
            </main>
          );
        })()}
      </div>

      {/* Smartphone Web Remote Control QR Modal */}
      <RemoteQrModal
        isOpen={showRemoteModal}
        onClose={() => setShowRemoteModal(false)}
        connectedClients={remoteClientCount}
      />

      {/* User Guide Modal */}
      <UserGuideModal
        isOpen={showGuideModal}
        onClose={() => setShowGuideModal(false)}
      />

      {/* OBS-style Profil Acara Action Modal */}
      <ProfileActionModal
        modalState={profileModalState}
        activeProfileName={getActiveProfile(profilesState).name}
        onClose={() => setProfileModalState((prev) => ({ ...prev, isOpen: false }))}
        onConfirm={handleConfirmProfileModal}
      />

      {/* Startup Auto-Update Modal (GitHub Releases via electron-updater) */}
      <UpdateModal
        isOpen={showUpdateModal}
        updateState={updateState}
        onUpdate={handleDownloadUpdate}
        onQuitAndInstall={handleQuitAndInstall}
        onSkipVersion={handleSkipUpdateVersion}
        onClose={handleCloseUpdateModal}
      />

      {/* Preset Dropzone Global Overlay (disabled while Motion Studio is open so audio drops are not intercepted) */}
      <PresetDropzoneOverlay
        disabled={showMotionStudio}
        onPresetImported={({ id, type }) => {
          if (type === "animation") {
            setConfig((prev) => ({
              ...prev,
              presetId: id,
              animationEnabled: true
            }));
          } else {
            setConfig((prev) => ({
              ...prev,
              textEffectId: id,
              textEffectEnabled: true
            }));
          }
        }}
      />
    </div>
  );
}
