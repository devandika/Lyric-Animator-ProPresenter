const { contextBridge, ipcRenderer, webUtils } = require("electron");

contextBridge.exposeInMainWorld("electronAPI", {
  getScreens: () => ipcRenderer.invoke("get-screens"),
  launchProjector: (displayIndex) => ipcRenderer.send("launch-projector", displayIndex),
  closeProjector: () => ipcRenderer.send("close-projector"),
  getProjectorStatus: () => ipcRenderer.invoke("get-projector-status"),
  onProjectorStatusChange: (callback) => {
    const handler = (_event, isLive) => callback(Boolean(isLive));
    ipcRenderer.on("projector-status", handler);
    return () => ipcRenderer.removeListener("projector-status", handler);
  },

  launchOutputs: (outputsList) => ipcRenderer.send("launch-outputs", outputsList),
  closeAllOutputs: () => ipcRenderer.send("close-all-outputs"),
  getOutputsStatus: () => ipcRenderer.invoke("get-outputs-status"),
  onOutputsStatusChange: (callback) => {
    const handler = (_event, status) => callback(status);
    ipcRenderer.on("outputs-status", handler);
    return () => ipcRenderer.removeListener("outputs-status", handler);
  },

  identifyDisplays: (descriptors) => ipcRenderer.invoke("identify-displays", descriptors),
  closeIdentify: () => ipcRenderer.send("close-identify"),
  onIdentifyStatusChange: (callback) => {
    const handler = (_event, status) => callback(status);
    ipcRenderer.on("identify-status", handler);
    return () => ipcRenderer.removeListener("identify-status", handler);
  },

  launchLivePopout: (bounds) => ipcRenderer.send("launch-live-popout", bounds),
  closeLivePopout: () => ipcRenderer.send("close-live-popout"),
  getLivePopoutStatus: () => ipcRenderer.invoke("get-live-popout-status"),
  onLivePopoutStatusChange: (callback) => {
    const handler = (_event, isOpen) => callback(Boolean(isOpen));
    ipcRenderer.on("live-popout-status", handler);
    return () => ipcRenderer.removeListener("live-popout-status", handler);
  },

  // ProPresenter .pro, Theme & Media Bin parser
  resolveSlideTheme: (payload) => ipcRenderer.invoke("resolve-slide-theme", payload),
  resolveActiveProps: (payload) => ipcRenderer.invoke("resolve-active-props", payload),
  resolveMediaItem: (payload) => ipcRenderer.invoke("resolve-media-item", payload),
  getDefaultProScreen: (payload) => ipcRenderer.invoke("get-default-pro-screen", payload),
  getMediaTransition: (payload) => ipcRenderer.invoke("get-media-transition", payload),
  getLayerTransitions: (payload) => ipcRenderer.invoke("get-layer-transitions", payload),
  getMediaCatalog: (payload) => ipcRenderer.invoke("get-media-catalog", payload),
  selectProPresenterFolder: () => ipcRenderer.invoke("select-propresenter-folder"),

  // Smartphone Web Remote Control
  getRemoteInfo: () => ipcRenderer.invoke("get-remote-info"),
  getQrForUrl: (url) => ipcRenderer.invoke("get-qr-for-url", url),
  syncRemoteState: (state) => ipcRenderer.send("sync-remote-state", state),
  onRemoteConfigUpdate: (callback) => {
    const handler = (_event, configDelta) => callback(configDelta);
    ipcRenderer.on("remote-config-update", handler);
    return () => ipcRenderer.removeListener("remote-config-update", handler);
  },
  onRemoteActionTrigger: (callback) => {
    const handler = (_event, action) => callback(action);
    ipcRenderer.on("remote-action-trigger", handler);
    return () => ipcRenderer.removeListener("remote-action-trigger", handler);
  },
  onRemoteClientCountChange: (callback) => {
    const handler = (_event, count) => callback(Number(count || 0));
    ipcRenderer.on("remote-client-count", handler);
    return () => ipcRenderer.removeListener("remote-client-count", handler);
  },

  // ProPresenter Auto-Discovery & Connection Testing
  startDiscovery: () => ipcRenderer.send("start-propresenter-discovery"),
  stopDiscovery: () => ipcRenderer.send("stop-propresenter-discovery"),
  getDiscoveredDevices: () => ipcRenderer.invoke("get-discovered-propresenter-devices"),
  testProPresenterConnection: (payload) => ipcRenderer.invoke("test-propresenter-connection", payload),
  onDiscoveredDevicesChange: (callback) => {
    const handler = (_event, devices) => callback(devices);
    ipcRenderer.on("discovered-propresenter-devices", handler);
    return () => ipcRenderer.removeListener("discovered-propresenter-devices", handler);
  },

  // OBS-style Profil Acara Menu
  syncProfileMenu: (payload) => ipcRenderer.send("sync-profile-menu", payload),
  onProfileMenuAction: (callback) => {
    const handler = (_event, action) => callback(action);
    ipcRenderer.on("profile-menu-action", handler);
    return () => ipcRenderer.removeListener("profile-menu-action", handler);
  },
  exportProfileFile: (payload) => ipcRenderer.invoke("export-profile-file", payload),
  importProfileFile: () => ipcRenderer.invoke("import-profile-file"),

  // Auto-Update (electron-updater via GitHub Releases)
  getAppVersion: () => ipcRenderer.invoke("get-app-version"),
  getUpdateState: () => ipcRenderer.invoke("get-update-state"),
  checkForUpdates: () => ipcRenderer.invoke("check-for-updates"),
  downloadUpdate: () => ipcRenderer.invoke("download-update"),
  quitAndInstall: () => ipcRenderer.send("quit-and-install"),
  onUpdateStatus: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on("update-status", handler);
    return () => ipcRenderer.removeListener("update-status", handler);
  },

  // Isolated Motion Lyric Studio Sub-App API
  motionStudio: {
    openWindow: () => ipcRenderer.invoke("motion-open-studio"),
    setStudioMode: (active) => ipcRenderer.send("motion-set-studio-mode", Boolean(active)),
    getPathForFile: (file) => {
      try {
        return webUtils?.getPathForFile ? webUtils.getPathForFile(file) : file?.path || "";
      } catch (_) {
        return file?.path || "";
      }
    },
    listSongs: () => ipcRenderer.invoke("motion-list-songs"),
    getSong: (songId) => ipcRenderer.invoke("motion-get-song", songId),
    saveSong: (songData) => ipcRenderer.invoke("motion-save-song", songData),
    deleteSong: (songId) => ipcRenderer.invoke("motion-delete-song", songId),
    getLiveIndex: () => ipcRenderer.invoke("motion-get-live-index"),
    exportPack: (payload) => ipcRenderer.invoke("motion-export-pack", payload),
    importPackJson: (jsonText) => ipcRenderer.invoke("motion-import-pack-json", { jsonText }),
    importPackDialog: () => ipcRenderer.invoke("motion-import-pack-dialog"),
    openRendersFolder: (songId) => ipcRenderer.invoke("motion-open-renders-folder", songId),
    onLiveIndexUpdated: (callback) => {
      const handler = (_event, index) => callback(index);
      ipcRenderer.on("motion-live-index-updated", handler);
      return () => ipcRenderer.removeListener("motion-live-index-updated", handler);
    },
    getFonts: () => ipcRenderer.invoke("motion-get-fonts"),
    installBundledFonts: () => ipcRenderer.invoke("motion-install-bundled-fonts"),
    selectExportFolder: () => ipcRenderer.invoke("motion-select-export-folder"),
    renderStart: (payload) => ipcRenderer.invoke("motion-render-start", payload),
    renderFrame: (sessionId, buffer) =>
      ipcRenderer.invoke("motion-render-frame", { sessionId, buffer }),
    renderFinish: (sessionId) => ipcRenderer.invoke("motion-render-finish", { sessionId }),
    renderCancel: (sessionId) => ipcRenderer.invoke("motion-render-cancel", { sessionId }),
    enqueueRenderJobs: (jobs) => ipcRenderer.invoke("motion-enqueue-render-jobs", { jobs }),
    getRenderQueueStatus: () => ipcRenderer.invoke("motion-get-render-queue-status"),
    cancelRenderQueue: (songId = "") => ipcRenderer.invoke("motion-cancel-render-queue", { songId }),
    onRenderQueueUpdated: (callback) => {
      const handler = (_event, status) => callback(status);
      ipcRenderer.on("motion-render-queue-updated", handler);
      return () => ipcRenderer.removeListener("motion-render-queue-updated", handler);
    },
    workerReady: () => ipcRenderer.send("motion-worker-ready"),
    workerProgress: (payload) => ipcRenderer.send("motion-worker-progress", payload),
    workerComplete: (payload) => ipcRenderer.send("motion-worker-complete", payload),
    onWorkerJob: (callback) => {
      const handler = (_event, job) => callback(job);
      ipcRenderer.on("motion-worker-job", handler);
      return () => ipcRenderer.removeListener("motion-worker-job", handler);
    },
    onWorkerCancelJob: (callback) => {
      const handler = (_event, jobId) => callback(jobId);
      ipcRenderer.on("motion-worker-cancel-job", handler);
      return () => ipcRenderer.removeListener("motion-worker-cancel-job", handler);
    },
    selectAudioFile: () => ipcRenderer.invoke("motion-select-audio-file"),
    getWhisperStatus: () => ipcRenderer.invoke("motion-whisper-status"),
    openWhisperDir: () => ipcRenderer.invoke("motion-whisper-open-dir"),
    downloadWhisperModel: () => ipcRenderer.invoke("motion-whisper-download-model"),
    onWhisperDownloadProgress: (callback) => {
      const handler = (_event, progress) => callback(progress);
      ipcRenderer.on("motion-whisper-download-progress", handler);
      return () => ipcRenderer.removeListener("motion-whisper-download-progress", handler);
    },
    onWhisperAnalyzeProgress: (callback) => {
      const handler = (_event, progress) => callback(progress);
      ipcRenderer.on("motion-whisper-analyze-progress", handler);
      return () => ipcRenderer.removeListener("motion-whisper-analyze-progress", handler);
    },
    analyzeAudio: (audioPath, options = {}) =>
      ipcRenderer.invoke("motion-analyze-audio", {
        audioPath,
        prompt: options?.prompt || "",
        language: options?.language || "id"
      })
  },

  isElectron: true
});
