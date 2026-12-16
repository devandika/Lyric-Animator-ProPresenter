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

function registerMotionStudioIpc({ ipcMain, app, dialog, shell, getMainWindow, getProjectorWindow, loadAppUrl, iconPath }) {
  const motionRootDir = path.join(app.getPath("userData"), "motion-studio");
  const laguRootDir = resolveWritableLaguRoot(app);
  const store = createMotionProjectStore(motionRootDir, laguRootDir);
  const renderer = createMotionRenderSessionManager(store);
  const whisper = createWhisperService(motionRootDir);

  let studioWindow = null;

  // Purge legacy render folders & orphan cache on startup (no silent registry edits)
  setTimeout(() => {
    try {
      store.runGlobalOrphanGc();
    } catch (_) {}
  }, 2000);

  function broadcastLiveIndexUpdated() {
    const index = store.buildLiveMotionIndex();
    const targets = [getMainWindow?.(), getProjectorWindow?.(), studioWindow].filter(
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
    const res = store.deleteSong(songId);
    broadcastLiveIndexUpdated();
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
