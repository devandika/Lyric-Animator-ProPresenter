/**
 * Self-contained IPC module for Motion Lyric Studio sub-app.
 * Registered with a single call in electron/main.cjs to guarantee zero interference
 * with existing ProPresenterLiveApp / Projector / Remote logic.
 */

const fs = require("fs");
const path = require("path");
const { BrowserWindow } = require("electron");
const { createMotionProjectStore, sanitizeWindowsName } = require("./motionProjectStore.cjs");
const { createMotionRenderSessionManager } = require("./motionRenderer.cjs");
const {
  createRenderQueueState,
  enqueueRenderJobs,
  takeNextRenderJob,
  completeActiveRenderJob,
  cancelRenderJobs,
  getQueueSnapshot,
  applyRenderResultToSong
} = require("./motionRenderQueue.cjs");
const { getFontCatalog, installMissingBundledFontsToWindows } = require("./fontManager.cjs");
const { createWhisperService } = require("./whisperService.cjs");

function resolveWritableLaguRoot(app) {
  const preferred = app.isPackaged
    ? path.join(app.getPath("documents"), "ProPresenter Lyric Animator", "Lagu")
    : path.join(process.cwd(), "Lagu");
  const fallback = path.join(app.getPath("userData"), "Lagu");
  for (const dir of [preferred, fallback]) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      const probe = path.join(dir, `.write_probe_${Date.now()}`);
      fs.writeFileSync(probe, "ok", "utf8");
      fs.unlinkSync(probe);
      return dir;
    } catch (_) {}
  }
  return fallback;
}

function registerMotionStudioIpc({ ipcMain, app, dialog, shell, getMainWindow, getProjectorWindow, getProjectorWindows, loadAppUrl, iconPath }) {
  const motionRootDir = path.join(app.getPath("userData"), "motion-studio");
  const laguRootDir = resolveWritableLaguRoot(app);
  const store = createMotionProjectStore(motionRootDir, laguRootDir);
  const renderer = createMotionRenderSessionManager(store);
  const whisper = createWhisperService(motionRootDir);

  let studioWindow = null;
  let renderWorkerWindow = null;
  let workerReady = false;
  let workerIdleTimer = null;
  const renderQueueState = createRenderQueueState();
  const WORKER_IDLE_CLOSE_MS = 20000;

  function broadcastRenderQueueUpdate(extra = {}) {
    const payload = {
      ...getQueueSnapshot(renderQueueState),
      ...extra
    };
    const targets = [studioWindow, getMainWindow?.()].filter((w) => w && !w.isDestroyed());
    for (const win of targets) {
      try {
        win.webContents.send("motion-render-queue-updated", payload);
      } catch (_) {}
    }
    return payload;
  }

  function clearWorkerIdleTimer() {
    if (workerIdleTimer) {
      clearTimeout(workerIdleTimer);
      workerIdleTimer = null;
    }
  }

  function scheduleWorkerIdleClose() {
    clearWorkerIdleTimer();
    workerIdleTimer = setTimeout(() => {
      if (!renderQueueState.activeJob && renderQueueState.queue.length === 0) {
        if (renderWorkerWindow && !renderWorkerWindow.isDestroyed()) {
          try {
            renderWorkerWindow.destroy();
          } catch (_) {}
        }
        renderWorkerWindow = null;
        workerReady = false;
      }
    }, WORKER_IDLE_CLOSE_MS);
  }

  function ensureRenderWorkerWindow() {
    if (renderWorkerWindow && !renderWorkerWindow.isDestroyed()) {
      return renderWorkerWindow;
    }
    workerReady = false;
    renderWorkerWindow = new BrowserWindow({
      width: 640,
      height: 360,
      show: false,
      skipTaskbar: true,
      focusable: false,
      backgroundColor: "#000000",
      webPreferences: {
        preload: path.join(__dirname, "../preload.cjs"),
        contextIsolation: true,
        nodeIntegration: false,
        webSecurity: false,
        backgroundThrottling: false
      }
    });
    loadAppUrl(renderWorkerWindow, "mode=motion-render-worker");
    renderWorkerWindow.on("closed", () => {
      renderWorkerWindow = null;
      workerReady = false;
      if (renderQueueState.activeJob) {
        renderQueueState.activeJob = null;
        pumpRenderQueue();
      }
    });
    return renderWorkerWindow;
  }

  function pumpRenderQueue() {
    if (renderQueueState.activeJob) return;
    if (renderQueueState.queue.length === 0) {
      scheduleWorkerIdleClose();
      return;
    }
    clearWorkerIdleTimer();
    const win = ensureRenderWorkerWindow();
    if (!workerReady || !win || win.isDestroyed()) return;

    const job = takeNextRenderJob(renderQueueState);
    if (!job) return;
    broadcastRenderQueueUpdate({ type: "job-started" });
    try {
      win.webContents.send("motion-worker-job", job);
    } catch (_) {
      completeActiveRenderJob(renderQueueState, job.jobId);
      broadcastRenderQueueUpdate({ type: "job-error", songId: job.songId, slideId: job.slideId });
      pumpRenderQueue();
    }
  }

  // Purge legacy render folders & orphan cache on startup (no silent registry edits)
  setTimeout(() => {
    try {
      store.runGlobalOrphanGc();
    } catch (_) {}
  }, 2000);

  function broadcastLiveIndexUpdated() {
    const index = store.buildLiveMotionIndex();
    const projectorTargets =
      typeof getProjectorWindows === "function"
        ? getProjectorWindows() || []
        : getProjectorWindow?.()
        ? [getProjectorWindow()]
        : [];
    const targets = [getMainWindow?.(), ...projectorTargets, studioWindow].filter(
      (win) => win && !win.isDestroyed()
    );
    for (const win of targets) {
      try {
        win.webContents.send("motion-live-index-updated", index);
      } catch (_) {}
    }
    return index;
  }

  function openMotionStudioWindow() {
    if (studioWindow && !studioWindow.isDestroyed()) {
      if (studioWindow.isMinimized()) studioWindow.restore();
      studioWindow.focus();
      return { ok: true, reused: true };
    }

    studioWindow = new BrowserWindow({
      width: 1440,
      height: 880,
      minWidth: 1100,
      minHeight: 700,
      title: "Motion Lyric Studio — ProPresenter Lyric Animator",
      icon: iconPath,
      backgroundColor: "#0b0e14",
      autoHideMenuBar: true,
      webPreferences: {
        preload: path.join(__dirname, "../preload.cjs"),
        contextIsolation: true,
        nodeIntegration: false,
        webSecurity: false
      }
    });

    loadAppUrl(studioWindow, "mode=motion-studio");

    // Prevent arbitrary external navigation inside Studio window
    studioWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    studioWindow.webContents.on("will-navigate", (event, targetUrl) => {
      const urlStr = String(targetUrl || "");
      const devUrl = String(process.env.VITE_DEV_SERVER_URL || "").trim();
      const isAllowedDev = devUrl && urlStr.startsWith(devUrl);
      if (!urlStr.startsWith("file://") && !isAllowedDev) {
        event.preventDefault();
      }
    });

    studioWindow.on("closed", () => {
      studioWindow = null;
    });

    return { ok: true, reused: false };
  }

  // Window management
  ipcMain.handle("motion-open-studio", () => openMotionStudioWindow());

  // Song Project Store
  ipcMain.handle("motion-list-songs", () => store.listSongs());
  ipcMain.handle("motion-get-song", (_e, songId) => store.getSong(songId));
  ipcMain.handle("motion-save-song", (_e, songData) => {
    const saved = store.saveSong(songData);
    broadcastLiveIndexUpdated();
    return saved;
  });
  ipcMain.handle("motion-delete-song", (_e, songId) => {
    const cancelRes = cancelRenderJobs(renderQueueState, songId);
    if (cancelRes.cancelActiveJobId && renderWorkerWindow && !renderWorkerWindow.isDestroyed()) {
      try {
        renderWorkerWindow.webContents.send("motion-worker-cancel-job", cancelRes.cancelActiveJobId);
      } catch (_) {}
      renderer.cancelAllSessions();
    }
    if (cancelRes.cancelActiveJobId || cancelRes.removedCount > 0) {
      broadcastRenderQueueUpdate({ type: "queue-canceled" });
    }
    const res = store.deleteSong(songId);
    broadcastLiveIndexUpdated();
    pumpRenderQueue();
    return res;
  });
  ipcMain.handle("motion-get-live-index", () => store.buildLiveMotionIndex());

  // Portable .lyricpack Export / Import (lightweight JSON, no video files)
  function sanitizeSongForPackExport(song) {
    const cleanSlides = (song.slides || []).map((s) => ({
      ...s,
      renderState: {
        status: "draft",
        webmPath: "",
        movPath: "",
        renderedSpecHash: "",
        renderedAt: null,
        error: ""
      }
    }));
    return {
      ...song,
      audioPath: "",
      audioUrl: "",
      audioFileName: "",
      audioDurationSec: 0,
      audioAnalysisMode: "",
      whisperWords: [],
      slides: cleanSlides
    };
  }

  function importPackFromJsonText(jsonText) {
    let parsed = null;
    try {
      parsed = JSON.parse(String(jsonText || ""));
    } catch (err) {
      return { ok: false, error: `Format file tidak valid: ${err?.message || "JSON rusak"}` };
    }
    if (!parsed || typeof parsed !== "object") {
      return { ok: false, error: "Isi file tidak valid." };
    }

    let rawSongs = [];
    if (parsed.format === "lyric-animator-motion-pack" && Array.isArray(parsed.songs)) {
      rawSongs = parsed.songs;
    } else if (Array.isArray(parsed.slides) && parsed.title) {
      rawSongs = [parsed];
    } else {
      return {
        ok: false,
        error: "File bukan paket lagu Motion Studio (.lyricpack) yang valid."
      };
    }

    const imported = [];
    let totalSlides = 0;

    for (const rawSong of rawSongs) {
      if (!rawSong || typeof rawSong !== "object" || !Array.isArray(rawSong.slides)) continue;
      const cleanSong = sanitizeSongForPackExport(rawSong);
      const saved = store.saveSong(cleanSong);
      const slideCount = (saved.slides || []).length;
      totalSlides += slideCount;
      imported.push({
        songId: saved.songId,
        title: saved.title,
        slideCount
      });
    }

    if (imported.length === 0) {
      return { ok: false, error: "Tidak ada lagu yang valid di dalam paket." };
    }

    broadcastLiveIndexUpdated();
    return {
      ok: true,
      importedCount: imported.length,
      totalSlides,
      songs: imported
    };
  }

  ipcMain.handle("motion-export-pack", async (_e, payload = {}) => {
    const allSongs = store.listSongs();
    const requestedIds = Array.isArray(payload?.songIds) ? payload.songIds.filter(Boolean) : [];
    const selectedSongs =
      requestedIds.length > 0
        ? allSongs.filter((s) => requestedIds.includes(s.songId))
        : allSongs;

    if (selectedSongs.length === 0) {
      return { ok: false, error: "Belum ada lagu yang dipilih untuk di-export." };
    }

    const defaultBase =
      String(payload?.packName || "").trim() ||
      (selectedSongs.length === 1
        ? sanitizeWindowsName(selectedSongs[0].title, "Lagu")
        : `Paket_Ibadah_${selectedSongs.length}_Lagu`);

    const saveRes = await dialog.showSaveDialog(studioWindow || getMainWindow?.() || undefined, {
      title: "Export Paket Lagu Motion (.lyricpack)",
      defaultPath: `${sanitizeWindowsName(defaultBase, "Paket_Lagu")}.lyricpack`,
      filters: [
        { name: "Motion Lyric Pack (.lyricpack)", extensions: ["lyricpack"] },
        { name: "JSON File (.json)", extensions: ["json"] }
      ]
    });

    if (saveRes.canceled || !saveRes.filePath) {
      return { ok: false, canceled: true };
    }

    const exportedSongs = selectedSongs.map(sanitizeSongForPackExport);
    const slideCount = exportedSongs.reduce((sum, s) => sum + (s.slides?.length || 0), 0);
    const packPayload = {
      format: "lyric-animator-motion-pack",
      version: 1,
      exportedAt: Date.now(),
      packName: defaultBase,
      songs: exportedSongs
    };

    try {
      fs.writeFileSync(saveRes.filePath, JSON.stringify(packPayload, null, 2), "utf8");
      return {
        ok: true,
        canceled: false,
        filePath: saveRes.filePath,
        songCount: exportedSongs.length,
        slideCount
      };
    } catch (err) {
      return { ok: false, error: err?.message || "Gagal menulis file paket." };
    }
  });

  ipcMain.handle("motion-import-pack-json", (_e, payload = {}) => {
    const jsonText = typeof payload === "string" ? payload : payload?.jsonText || "";
    return importPackFromJsonText(jsonText);
  });

  ipcMain.handle("motion-import-pack-dialog", async () => {
    const openRes = await dialog.showOpenDialog(studioWindow || getMainWindow?.() || undefined, {
      title: "Import Paket Lagu Motion (.lyricpack)",
      filters: [
        { name: "Motion Lyric Pack (.lyricpack, .json)", extensions: ["lyricpack", "json"] },
        { name: "All Files", extensions: ["*"] }
      ],
      properties: ["openFile"]
    });
    if (openRes.canceled || !openRes.filePaths?.[0]) {
      return { ok: false, canceled: true };
    }
    try {
      const text = fs.readFileSync(openRes.filePaths[0], "utf8");
      return importPackFromJsonText(text);
    } catch (err) {
      return { ok: false, error: err?.message || "Gagal membaca file paket." };
    }
  });
  ipcMain.handle("motion-open-renders-folder", (_e, songTitleOrId) => {
    const song = songTitleOrId ? store.getSong(songTitleOrId) : null;
    const folderName = song?.title
      ? sanitizeWindowsName(song.title, "Lagu")
      : songTitleOrId
      ? sanitizeWindowsName(songTitleOrId, "Lagu")
      : "";
    const candidate = folderName ? path.join(store.songsOutputRoot, folderName) : store.songsOutputRoot;
    const dir = fs.existsSync(candidate) ? candidate : store.songsOutputRoot;
    try {
      fs.mkdirSync(store.songsOutputRoot, { recursive: true });
    } catch (_) {}
    shell.openPath(dir);
    return { ok: true, dir };
  });

  // Fonts (Bundled Google Fonts + Windows Installed + 1-Click Installer)
  ipcMain.handle("motion-get-fonts", () => getFontCatalog(app));
  ipcMain.handle("motion-install-bundled-fonts", () => installMissingBundledFontsToWindows(app));

  // Dual Render Pipeline (WebM VP9 Alpha + Export .MOV Alpha)
  ipcMain.handle("motion-select-export-folder", async () => {
    const res = await dialog.showOpenDialog(studioWindow || getMainWindow?.() || undefined, {
      title: "Pilih Folder Tujuan Export .MOV Alpha",
      properties: ["openDirectory", "createDirectory"]
    });
    if (res.canceled || !res.filePaths?.[0]) return { canceled: true, path: "" };
    return { canceled: false, path: res.filePaths[0] };
  });

  ipcMain.handle("motion-render-start", (_e, payload) => renderer.startSession(payload));
  ipcMain.handle("motion-render-frame", (_e, { sessionId, buffer }) =>
    renderer.writeFrame(sessionId, buffer)
  );
  ipcMain.handle("motion-render-finish", async (_e, { sessionId }) => {
    const res = await renderer.finishSession(sessionId);
    if (res.ok) broadcastLiveIndexUpdated();
    return res;
  });
  ipcMain.handle("motion-render-cancel", (_e, { sessionId }) => renderer.cancelSession(sessionId));

  // Background Render Queue (Hidden Worker BrowserWindow)
  ipcMain.handle("motion-enqueue-render-jobs", (_e, payload = {}) => {
    const jobs = Array.isArray(payload?.jobs) ? payload.jobs : [];
    const res = enqueueRenderJobs(renderQueueState, jobs);
    broadcastRenderQueueUpdate({ type: "enqueued", added: res.added, replaced: res.replaced });
    pumpRenderQueue();
    return { ok: true, added: res.added, replaced: res.replaced, ...getQueueSnapshot(renderQueueState) };
  });

  ipcMain.handle("motion-get-render-queue-status", () => getQueueSnapshot(renderQueueState));

  ipcMain.handle("motion-cancel-render-queue", (_e, payload = {}) => {
    const songId = typeof payload === "string" ? payload : payload?.songId || "";
    const cancelRes = cancelRenderJobs(renderQueueState, songId);
    if (cancelRes.cancelActiveJobId && renderWorkerWindow && !renderWorkerWindow.isDestroyed()) {
      try {
        renderWorkerWindow.webContents.send("motion-worker-cancel-job", cancelRes.cancelActiveJobId);
      } catch (_) {}
      if (!songId) {
        renderer.cancelAllSessions();
      }
    }
    broadcastRenderQueueUpdate({ type: "queue-canceled" });
    pumpRenderQueue();
    return { ok: true, ...cancelRes, ...getQueueSnapshot(renderQueueState) };
  });

  ipcMain.on("motion-worker-ready", () => {
    workerReady = true;
    pumpRenderQueue();
  });

  ipcMain.on("motion-worker-progress", (_e, payload = {}) => {
    if (renderQueueState.activeJob && renderQueueState.activeJob.jobId === payload.jobId) {
      renderQueueState.activeJob.percent = Number(payload.percent) || 0;
      renderQueueState.activeJob.frame = Number(payload.frame) || 0;
      renderQueueState.activeJob.totalFrames = Number(payload.totalFrames) || 0;
      broadcastRenderQueueUpdate({ type: "progress" });
    }
  });

  ipcMain.on("motion-worker-complete", (_e, payload = {}) => {
    const { jobId, result } = payload || {};
    const job = completeActiveRenderJob(renderQueueState, jobId);
    if (!job) {
      pumpRenderQueue();
      return;
    }

    if (result?.ok) {
      const latestSong = store.getSong(job.songId);
      const merged = applyRenderResultToSong(latestSong, job, result);
      if (merged.updated && merged.song) {
        store.saveSong(merged.song);
        broadcastLiveIndexUpdated();
      }
      broadcastRenderQueueUpdate({
        type: "job-finished",
        songId: job.songId,
        songTitle: job.songTitle || "",
        slideId: job.slideId,
        renderMov: Boolean(job.renderMov),
        movPath: result.movPath || "",
        cleanedOldFiles: result.cleanedOldFiles || 0,
        renderState: merged.renderState,
        queueFinished: !renderQueueState.activeJob && renderQueueState.queue.length === 0
      });
    } else if (!result?.canceled) {
      broadcastRenderQueueUpdate({
        type: "job-error",
        songId: job.songId,
        songTitle: job.songTitle || "",
        slideId: job.slideId,
        error: result?.error || "Render gagal.",
        queueFinished: !renderQueueState.activeJob && renderQueueState.queue.length === 0
      });
    } else {
      broadcastRenderQueueUpdate({
        type: "job-canceled",
        songId: job.songId,
        slideId: job.slideId,
        queueFinished: !renderQueueState.activeJob && renderQueueState.queue.length === 0
      });
    }

    pumpRenderQueue();
  });

  // Local Whisper + Audio BPM Analysis
  ipcMain.handle("motion-select-audio-file", async () => {
    const res = await dialog.showOpenDialog(studioWindow || getMainWindow?.() || undefined, {
      title: "Pilih Sample Audio / Video Lagu (MP3 / M4A / WAV / lainnya)",
      filters: [
        {
          name: "Audio & Video Files",
          extensions: [
            "mp3", "m4a", "wav", "flac", "ogg", "aac",
            "opus", "wma", "aiff", "aif", "alac", "amr", "mka", "weba",
            "mp4", "mov", "mkv", "webm", "m4v"
          ]
        },
        { name: "All Files", extensions: ["*"] }
      ],
      properties: ["openFile"]
    });
    if (res.canceled || !res.filePaths?.[0]) return { canceled: true, path: "" };
    return { canceled: false, path: res.filePaths[0] };
  });

  ipcMain.handle("motion-whisper-status", () => whisper.getStatus());
  ipcMain.handle("motion-whisper-open-dir", () => {
    const status = whisper.getStatus();
    shell.openPath(status.whisperDir);
    return status;
  });
  ipcMain.handle("motion-whisper-download-model", async (event) => {
    try {
      const res = await whisper.downloadBaseModel((progress) => {
        try {
          event.sender.send("motion-whisper-download-progress", progress);
        } catch (_) {}
      });
      return res;
    } catch (err) {
      return { ok: false, error: err?.message || String(err) };
    }
  });
  ipcMain.handle("motion-analyze-audio", (event, payload) => {
    const audioPath = typeof payload === "string" ? payload : payload?.audioPath || "";
    const prompt = typeof payload === "object" && payload ? String(payload.prompt || "") : "";
    const language = typeof payload === "object" && payload && payload.language ? String(payload.language) : "id";
    return whisper.analyzeAudioFile(audioPath, {
      prompt,
      language,
      onProgress: (progress) => {
        try {
          event.sender.send("motion-whisper-analyze-progress", progress);
        } catch (_) {}
      }
    });
  });

  function dispose() {
    clearWorkerIdleTimer();
    cancelRenderJobs(renderQueueState, "");
    if (renderWorkerWindow && !renderWorkerWindow.isDestroyed()) {
      try {
        renderWorkerWindow.destroy();
      } catch (_) {}
      renderWorkerWindow = null;
    }
    try {
      renderer.cancelAllSessions();
    } catch (_) {}
    try {
      whisper.killAllProcesses();
    } catch (_) {}
  }

  return {
    openMotionStudioWindow,
    store,
    dispose
  };
}

module.exports = {
  registerMotionStudioIpc
};
