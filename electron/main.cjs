const { app, BrowserWindow, ipcMain, screen, Menu, dialog, shell, session } = require("electron");
const { autoUpdater } = require("electron-updater");
const fs = require("fs");
const path = require("path");

// Keep renderer timers, ProPresenter polling/stream, and animations at full speed even when ProPresenter has window focus
app.commandLine.appendSwitch("disable-renderer-backgrounding");
app.commandLine.appendSwitch("disable-background-timer-throttling");
app.commandLine.appendSwitch("disable-backgrounding-occluded-windows");
app.commandLine.appendSwitch(
  "disable-features",
  "CalculateNativeWinOcclusion,UseEcoQoSForBackgroundProcess"
);
app.commandLine.appendSwitch("force_high_performance_gpu");
app.commandLine.appendSwitch("enable-accelerated-video-decode");
app.commandLine.appendSwitch("enable-gpu-rasterization");
app.commandLine.appendSwitch("enable-zero-copy");

const APP_PNG_ICON_PATH = path.join(__dirname, "assets/app-icon.png");
const APP_ICON_PATH = path.join(
  __dirname,
  process.platform === "win32" ? "assets/app-icon.ico" : "assets/app-icon.png"
);
const { getWindowsDisplays, forceWindowTopMost } = require("./windowsDisplays.cjs");
const {
  resolveSlideTheme,
  resolveActiveProps,
  resolveMediaItem,
  getDefaultScreenUuid,
  getMediaTransition,
  getLayerTransitions,
  getMediaCatalog
} = require("./propresenterThemeParser.cjs");
const { remoteControlServer } = require("./remoteServer.cjs");
const {
  startProPresenterDiscovery,
  stopProPresenterDiscovery,
  getDiscoveredDevices,
  testProPresenterEndpoint
} = require("./networkDiscovery.cjs");
const { registerMotionStudioIpc } = require("./motion/motionIpc.cjs");
const { disposeVideoCache } = require("./videoCache.cjs");

let mainWindow = null;
const projectorWindows = new Map();
const identifyWindows = new Set();
let identifyDismissTimer = null;
let activeIdentifyKey = "";
let motionStudioController = null;
let livePopoutWindow = null;
let hasCheckedStartupUpdate = false;
let currentUpdateState = {
  status: "idle", // idle | checking | available | not-available | downloading | downloaded | error
  currentVersion: app.getVersion(),
  isPackaged: app.isPackaged,
  version: "",
  releaseNotes: "",
  releaseDate: "",
  progress: null,
  error: "",
  source: "startup" // startup | manual
};

function normalizeReleaseNotes(rawNotes) {
  if (!rawNotes) return "";
  if (Array.isArray(rawNotes)) {
    return rawNotes
      .map((entry) => {
        if (!entry) return "";
        const ver = entry.version ? `v${entry.version}\n` : "";
        const note = normalizeReleaseNotes(entry.note || "");
        return `${ver}${note}`.trim();
      })
      .filter(Boolean)
      .join("\n\n");
  }
  const str = String(rawNotes);
  // Convert basic HTML from GitHub Releases API to clean readable plain text
  return str
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h[1-6]|tr)>/gi, "\n")
    .replace(/<li[^>]*>/gi, "• ")
    .replace(/<\/li>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function broadcastUpdateState(patch = {}) {
  currentUpdateState = {
    ...currentUpdateState,
    currentVersion: app.getVersion(),
    isPackaged: app.isPackaged,
    ...patch
  };
  if (mainWindow && !mainWindow.isDestroyed()) {
    try {
      mainWindow.webContents.send("update-status", currentUpdateState);
    } catch (_) { }
  }
  return currentUpdateState;
}

autoUpdater.autoDownload = false;
autoUpdater.autoInstallOnAppQuit = true;

autoUpdater.on("checking-for-update", () => {
  broadcastUpdateState({
    status: "checking",
    error: "",
    progress: null
  });
});

autoUpdater.on("update-available", (info) => {
  broadcastUpdateState({
    status: "available",
    version: String(info?.version || ""),
    releaseNotes: normalizeReleaseNotes(info?.releaseNotes),
    releaseDate: String(info?.releaseDate || ""),
    progress: null,
    error: ""
  });
});

autoUpdater.on("update-not-available", (info) => {
  broadcastUpdateState({
    status: "not-available",
    version: String(info?.version || app.getVersion()),
    releaseNotes: "",
    releaseDate: "",
    progress: null,
    error: ""
  });
});

autoUpdater.on("download-progress", (progressObj) => {
  broadcastUpdateState({
    status: "downloading",
    progress: {
      percent: Math.max(0, Math.min(100, Math.round(Number(progressObj?.percent) || 0))),
      bytesPerSecond: Number(progressObj?.bytesPerSecond) || 0,
      transferred: Number(progressObj?.transferred) || 0,
      total: Number(progressObj?.total) || 0
    },
    error: ""
  });
});

autoUpdater.on("update-downloaded", (info) => {
  broadcastUpdateState({
    status: "downloaded",
    version: String(info?.version || currentUpdateState.version || ""),
    releaseNotes: normalizeReleaseNotes(info?.releaseNotes) || currentUpdateState.releaseNotes || "",
    releaseDate: String(info?.releaseDate || currentUpdateState.releaseDate || ""),
    progress: {
      percent: 100,
      bytesPerSecond: 0,
      transferred: currentUpdateState.progress?.total || 0,
      total: currentUpdateState.progress?.total || 0
    },
    error: ""
  });
});

autoUpdater.on("error", (err) => {
  broadcastUpdateState({
    status: "error",
    error: err?.message || "Gagal memeriksa atau mengunduh pembaruan."
  });
});

async function runUpdateCheck(source = "manual") {
  if (!app.isPackaged) {
    const devMsg =
      "Auto-update hanya aktif pada versi aplikasi hasil build (packaged / installer).";
    if (source === "manual") {
      broadcastUpdateState({
        status: "error",
        source,
        error: devMsg
      });
    }
    return { ok: false, isDev: true, error: devMsg };
  }

  try {
    broadcastUpdateState({
      status: "checking",
      source,
      error: ""
    });
    const result = await autoUpdater.checkForUpdates();
    return { ok: true, version: result?.updateInfo?.version || "" };
  } catch (err) {
    const msg = err?.message || "Gagal menghubungi server GitHub Releases.";
    broadcastUpdateState({
      status: "error",
      source,
      error: msg
    });
    return { ok: false, error: msg };
  }
}
let currentProfileMenuState = {
  activeProfileId: "default",
  profiles: [{ id: "default", name: "Ibadah Raya" }],
  savedSongs: []
};

function sendProfileMenuAction(action) {
  if (mainWindow && !mainWindow.isDestroyed()) {
    try {
      mainWindow.webContents.send("profile-menu-action", action);
    } catch (_) { }
  }
}

function buildAndSetAppMenu() {
  const profiles = Array.isArray(currentProfileMenuState.profiles) && currentProfileMenuState.profiles.length > 0
    ? currentProfileMenuState.profiles
    : [{ id: "default", name: "Ibadah Raya", savedSongs: [] }];
  const activeId = currentProfileMenuState.activeProfileId || profiles[0].id;

  const profileSubmenuItems = profiles.map((p) => {
    const isActive = p.id === activeId;
    const songs = Array.isArray(p.savedSongs) ? p.savedSongs : [];

    const songItems =
      songs.length > 0
        ? [
          ...songs.map((s) => ({
            label: s.label,
            click: () =>
              sendProfileMenuAction({
                type: "remove-song",
                profileId: p.id,
                songKey: s.key
              })
          })),
          { type: "separator" },
          {
            label: "Reset Semua Lagu di Profil Ini",
            click: () =>
              sendProfileMenuAction({
                type: "clear-songs",
                profileId: p.id
              })
          }
        ]
        : [
          {
            label: "Belum ada lagu tersimpan",
            enabled: false
          }
        ];

    return {
      label: `${isActive ? "✓ " : "    "}${p.name}`,
      submenu: [
        {
          label: isActive ? "Profil Sedang Aktif" : "Gunakan Profil Ini",
          type: "checkbox",
          checked: isActive,
          click: () => sendProfileMenuAction({ type: "switch", profileId: p.id })
        },
        { type: "separator" },
        ...songItems
      ]
    };
  });

  const template = [
    { role: "fileMenu" },
    { role: "editMenu" },
    { role: "viewMenu" },
    {
      label: "Profil",
      submenu: [
        {
          label: "Simpan...",
          click: () => sendProfileMenuAction({ type: "save" })
        },
        {
          label: "Ganti Nama...",
          click: () => sendProfileMenuAction({ type: "rename" })
        },
        {
          label: "Hapus...",
          enabled: profiles.length > 1,
          click: () => sendProfileMenuAction({ type: "delete" })
        },
        { type: "separator" },
        {
          label: "Impor...",
          click: () => sendProfileMenuAction({ type: "import" })
        },
        {
          label: "Ekspor...",
          click: () => sendProfileMenuAction({ type: "export" })
        },
        { type: "separator" },
        ...profileSubmenuItems
      ]
    },
    { role: "windowMenu" }
  ];

  const menu = Menu.buildFromTemplate(template);
  Menu.setApplicationMenu(menu);
}

function getActiveOutputIds() {
  const ids = [];
  for (const [id, win] of projectorWindows.entries()) {
    if (win && !win.isDestroyed()) {
      ids.push(id);
    } else {
      projectorWindows.delete(id);
    }
  }
  return ids;
}

function getActiveProjectorWindows() {
  const list = [];
  for (const [id, win] of projectorWindows.entries()) {
    if (win && !win.isDestroyed()) {
      list.push(win);
    } else {
      projectorWindows.delete(id);
    }
  }
  return list;
}

function notifyProjectorStatus() {
  const activeOutputIds = getActiveOutputIds();
  const isLive = activeOutputIds.length > 0;
  if (mainWindow && !mainWindow.isDestroyed()) {
    try {
      mainWindow.webContents.send("projector-status", isLive);
      mainWindow.webContents.send("outputs-status", { isLive, activeOutputIds });
    } catch (_) { }
  }
}

function notifyIdentifyStatus(active, key = "") {
  if (mainWindow && !mainWindow.isDestroyed()) {
    try {
      mainWindow.webContents.send("identify-status", { active: Boolean(active), key: active ? String(key || "") : "" });
    } catch (_) { }
  }
}

function notifyLivePopoutStatus() {
  const isOpen = Boolean(livePopoutWindow && !livePopoutWindow.isDestroyed());
  if (mainWindow && !mainWindow.isDestroyed()) {
    try {
      mainWindow.webContents.send("live-popout-status", isOpen);
    } catch (_) { }
  }
}

function resolveElectronDisplayForWindows(winDisp) {
  const electronDisplays = screen.getAllDisplays();
  if (!winDisp) {
    return electronDisplays[electronDisplays.length - 1] || screen.getPrimaryDisplay();
  }
  const centerPhys = {
    x: winDisp.x + Math.floor(winDisp.width / 2),
    y: winDisp.y + Math.floor(winDisp.height / 2)
  };
  try {
    const dipPt = screen.screenToDipPoint(centerPhys);
    return screen.getDisplayNearestPoint(dipPt);
  } catch (_) {
    return (
      electronDisplays[winDisp.index] ||
      electronDisplays[electronDisplays.length - 1] ||
      screen.getPrimaryDisplay()
    );
  }
}

let isNativeDialogOpen = false;
let isMotionStudioModeActive = false;

function enforceAlwaysOnTop(win) {
  if (!win || win.isDestroyed() || win.isMinimized() || isNativeDialogOpen) return;
  if (win === mainWindow && isMotionStudioModeActive) return;
  try {
    win.setAlwaysOnTop(true, "screen-saver", 1);
    if (typeof win.setVisibleOnAllWorkspaces === "function") {
      win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    }
    if (process.platform === "win32" && typeof win.getNativeWindowHandle === "function") {
      forceWindowTopMost(win.getNativeWindowHandle());
    }
  } catch (_) {
    try {
      win.setAlwaysOnTop(true, "screen-saver");
    } catch (__) { }
  }
}

function attachAlwaysOnTopGuards(win) {
  enforceAlwaysOnTop(win);
  win.on("ready-to-show", () => enforceAlwaysOnTop(win));
  win.on("show", () => enforceAlwaysOnTop(win));
  win.on("restore", () => enforceAlwaysOnTop(win));
  win.on("blur", () => {
    setTimeout(() => enforceAlwaysOnTop(win), 40);
  });
}

const DEV_SERVER_URL = String(process.env.VITE_DEV_SERVER_URL || "")
  .trim()
  .replace(/\/+$/, "");

function loadRendererUrl(win, query = {}) {
  if (DEV_SERVER_URL) {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(query || {})) {
      if (k) params.set(k, String(v ?? ""));
    }
    const qs = params.toString();
    return win.loadURL(qs ? `${DEV_SERVER_URL}/?${qs}` : `${DEV_SERVER_URL}/`);
  }
  const hasQuery = query && Object.keys(query).length > 0;
  return win.loadFile(
    path.join(__dirname, "../dist/index.html"),
    hasQuery ? { query } : undefined
  );
}

function createMainWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 850,
    minWidth: 520,
    minHeight: 520,
    alwaysOnTop: true,
    title: "ProPresenter Lyric Animator",
    icon: APP_ICON_PATH,
    backgroundColor: "#0d0f12",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: false,
      backgroundThrottling: false
    }
  });

  attachAlwaysOnTopGuards(mainWindow);

  loadRendererUrl(mainWindow);

  // Automatically check for updates once on initial startup (production/packaged builds only)
  mainWindow.webContents.once("did-finish-load", () => {
    if (!hasCheckedStartupUpdate && app.isPackaged) {
      hasCheckedStartupUpdate = true;
      setTimeout(() => {
        runUpdateCheck("startup").catch(() => { });
      }, 1500);
    }
  });

  // Press F12 to toggle DevTools when debugging is needed
  mainWindow.webContents.on("before-input-event", (event, input) => {
    if (input.key === "F12" && input.type === "keyDown") {
      mainWindow.webContents.toggleDevTools();
    }
  });

  mainWindow.webContents.on("render-process-gone", (event, details) => {
    console.warn("Renderer gone:", details);
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
    closeIdentifyOverlays();
    closeAllProjectorOutputs();
    if (livePopoutWindow && !livePopoutWindow.isDestroyed()) {
      livePopoutWindow.close();
    }
  });
}

function applyProjectorBounds(win, bounds) {
  if (!win || win.isDestroyed() || !bounds) return;
  const { x, y, width, height } = bounds;
  win.setBounds({ x, y, width, height }, false);
  // Re-apply bounds once for Windows mixed-DPI monitors so content size matches physical monitor
  win.setBounds({ x, y, width, height }, false);
  enforceAlwaysOnTop(win);
}

function resolveTargetDisplay({ displayId = "", displayIndex = 1 } = {}) {
  const targetId = String(displayId || "").trim();
  const safeIdx = Number.isInteger(Number(displayIndex)) ? Number(displayIndex) : 1;

  if (process.platform === "win32") {
    try {
      const winDisplays = getWindowsDisplays();
      if (winDisplays.length > 0) {
        let chosenWin = targetId
          ? winDisplays.find((d) => String(d.deviceName || "") === targetId)
          : null;
        if (!chosenWin) {
          chosenWin =
            winDisplays[safeIdx] || winDisplays[winDisplays.length - 1] || winDisplays[0];
        }
        return resolveElectronDisplayForWindows(chosenWin);
      }
    } catch (_) { }
  }

  const electronDisplays = screen.getAllDisplays();
  if (targetId) {
    const byId = electronDisplays.find((d) => String(d.id) === targetId);
    if (byId) return byId;
  }
  return (
    electronDisplays[safeIdx] ||
    electronDisplays[electronDisplays.length - 1] ||
    screen.getPrimaryDisplay()
  );
}

function openProjectorOutput(output = {}) {
  const outputId = String(output?.id || "output-default").trim() || "output-default";
  const outputName = String(output?.name || "Output Utama").trim() || "Output Utama";
  const targetDisplay = resolveTargetDisplay({
    displayId: output?.displayId || "",
    displayIndex: output?.displayIndex ?? 1
  });
  const { x, y, width, height } = targetDisplay.bounds;

  const existing = projectorWindows.get(outputId);
  if (existing && !existing.isDestroyed()) {
    if (existing.isFullScreen()) {
      existing.setFullScreen(false);
    }
    applyProjectorBounds(existing, { x, y, width, height });
    if (typeof existing.showInactive === "function") {
      existing.showInactive();
    } else {
      existing.show();
    }
    enforceAlwaysOnTop(existing);
    notifyProjectorStatus();
    return existing;
  }

  // Borderless DWM-composed topmost window (matches livePopoutWindow's smooth swapchain
  // and avoids Windows exclusive fullscreen / background FPS driver throttling)
  const win = new BrowserWindow({
    x,
    y,
    width,
    height,
    show: false,
    title: `Lyric Projector — ${outputName}`,
    icon: APP_ICON_PATH,
    frame: false,
    fullscreen: false,
    fullscreenable: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    thickFrame: false,
    hasShadow: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    enableLargerThanScreen: true,
    autoHideMenuBar: true,
    backgroundColor: "#000000",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: false,
      backgroundThrottling: false
    }
  });

  projectorWindows.set(outputId, win);
  win.setMenuBarVisibility(false);
  win.setMenu(null);
  win.webContents.setBackgroundThrottling(false);
  attachAlwaysOnTopGuards(win);
  applyProjectorBounds(win, { x, y, width, height });

  if (typeof win.showInactive === "function") {
    win.showInactive();
  } else {
    win.show();
  }
  enforceAlwaysOnTop(win);

  loadRendererUrl(win, { mode: "projector", outputId });

  win.on("closed", () => {
    if (projectorWindows.get(outputId) === win) {
      projectorWindows.delete(outputId);
    }
    notifyProjectorStatus();
  });

  notifyProjectorStatus();
  return win;
}

function openProjectorOnDisplay(displayIndex = 1) {
  return openProjectorOutput({
    id: "output-default",
    name: "Output Utama",
    displayIndex
  });
}

function closeAllProjectorOutputs() {
  const wins = Array.from(projectorWindows.values());
  projectorWindows.clear();
  for (const win of wins) {
    try {
      if (win && !win.isDestroyed()) win.close();
    } catch (_) { }
  }
  notifyProjectorStatus();
}

function syncProjectorOutputs(outputsList = []) {
  const enabledList = (Array.isArray(outputsList) ? outputsList : []).filter(
    (o) => o && o.enabled !== false
  );
  const keepIds = new Set(
    enabledList.map((o) => String(o.id || "output-default").trim() || "output-default")
  );

  for (const [id, win] of Array.from(projectorWindows.entries())) {
    if (!keepIds.has(id)) {
      projectorWindows.delete(id);
      try {
        if (win && !win.isDestroyed()) win.close();
      } catch (_) { }
    }
  }

  for (const out of enabledList) {
    openProjectorOutput(out);
  }
  notifyProjectorStatus();
}

function closeIdentifyOverlays() {
  if (identifyDismissTimer) {
    clearTimeout(identifyDismissTimer);
    identifyDismissTimer = null;
  }
  activeIdentifyKey = "";
  const list = Array.from(identifyWindows);
  identifyWindows.clear();
  for (const win of list) {
    try {
      if (win && !win.isDestroyed()) win.destroy();
    } catch (_) { }
  }
  notifyIdentifyStatus(false, "");
}

function toggleIdentifyOverlays(descriptors = []) {
  const list = Array.isArray(descriptors) && descriptors.length > 0 ? descriptors : null;
  const requestedKey =
    list && list.length === 1 && list[0]?.key
      ? String(list[0].key)
      : list && list.length === 1 && list[0]?.outputId
        ? String(list[0].outputId)
        : "all";

  if (identifyWindows.size > 0) {
    const isSameTarget = activeIdentifyKey === requestedKey;
    closeIdentifyOverlays();
    if (isSameTarget) {
      return { active: false, key: "" };
    }
  }

  const targets = [];

  if (list) {
    for (const item of list) {
      const disp = resolveTargetDisplay({
        displayId: item.displayId || "",
        displayIndex: item.displayIndex ?? 0
      });
      targets.push({ item, bounds: disp.bounds });
    }
  } else {
    const allDisplays = screen.getAllDisplays();
    const primaryId = screen.getPrimaryDisplay().id;
    allDisplays.forEach((d, idx) => {
      const scale = d.scaleFactor || 1;
      targets.push({
        item: {
          label: `Layar ${idx + 1}`,
          width: Math.round(d.bounds.width * scale),
          height: Math.round(d.bounds.height * scale),
          hz: Math.round(Number(d.displayFrequency) || 60),
          isPrimary: d.id === primaryId,
          mappedOutputs: []
        },
        bounds: d.bounds
      });
    });
  }

  activeIdentifyKey = requestedKey;

  for (const { bounds } of targets) {
    const win = new BrowserWindow({
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      show: false,
      frame: false,
      transparent: true,
      alwaysOnTop: true,
      focusable: false,
      skipTaskbar: true,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      hasShadow: false,
      enableLargerThanScreen: true,
      backgroundColor: "#00000000",
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
        backgroundThrottling: false
      }
    });

    identifyWindows.add(win);
    win.setMenuBarVisibility(false);
    win.setMenu(null);
    try {
      win.setIgnoreMouseEvents(true);
    } catch (_) { }

    const identifyHtml = `<!doctype html><html><head><meta charset="utf-8"><style>
      html,body{margin:0;padding:0;width:100vw;height:100vh;overflow:hidden;background:transparent;}
      .frame{box-sizing:border-box;width:100vw;height:100vh;display:flex;align-items:center;justify-content:center;background:rgba(14,165,233,0.06);border:8px solid rgba(56,189,248,0.92);box-shadow:inset 0 0 64px rgba(14,165,233,0.5),inset 0 0 18px rgba(56,189,248,0.75);pointer-events:none;user-select:none;}
      .label{font-family:'Segoe UI',system-ui,sans-serif;font-size:clamp(48px,11vmin,156px);font-weight:900;letter-spacing:0.14em;line-height:1;color:#f0f9ff;-webkit-text-stroke:2px rgba(2,132,199,0.9);text-shadow:0 0 28px rgba(56,189,248,0.95),0 0 12px rgba(14,165,233,0.9),0 4px 16px rgba(0,0,0,0.75);}
    </style></head><body><div class="frame"><div class="label">IDENTIFY</div></div></body></html>`;

    win.once("ready-to-show", () => {
      if (win.isDestroyed()) return;
      applyProjectorBounds(win, bounds);
      if (typeof win.showInactive === "function") {
        win.showInactive();
      } else {
        win.show();
      }
      enforceAlwaysOnTop(win);
    });

    win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(identifyHtml)}`);

    win.on("closed", () => {
      identifyWindows.delete(win);
    });
  }

  notifyIdentifyStatus(true, activeIdentifyKey);
  identifyDismissTimer = setTimeout(() => {
    closeIdentifyOverlays();
  }, 3500);
  identifyDismissTimer.unref?.();
  return { active: true, key: activeIdentifyKey };
}

function openLivePopoutWindow(bounds = {}) {
  const targetW = Math.max(240, Math.round(Number(bounds?.width) || 720));
  const targetH = Math.max(135, Math.round(Number(bounds?.height) || 405));

  let targetX;
  let targetY;
  if (mainWindow && !mainWindow.isDestroyed()) {
    const contentBounds = mainWindow.getContentBounds();
    const rawX = Math.round(contentBounds.x + (Number(bounds?.left) || 0) + 24);
    const rawY = Math.round(contentBounds.y + (Number(bounds?.top) || 0) + 24);
    const disp = screen.getDisplayNearestPoint({ x: rawX, y: rawY });
    const wa = disp?.workArea || { x: 0, y: 0, width: 1920, height: 1080 };
    targetX = Math.max(wa.x, Math.min(rawX, wa.x + wa.width - targetW - 16));
    targetY = Math.max(wa.y, Math.min(rawY, wa.y + wa.height - targetH - 40));
  }

  if (livePopoutWindow && !livePopoutWindow.isDestroyed()) {
    livePopoutWindow.setContentSize(targetW, targetH);
    if (typeof targetX === "number" && typeof targetY === "number") {
      livePopoutWindow.setPosition(targetX, targetY);
    }
    livePopoutWindow.show();
    livePopoutWindow.focus();
    notifyLivePopoutStatus();
    return;
  }

  livePopoutWindow = new BrowserWindow({
    x: targetX,
    y: targetY,
    width: targetW,
    height: targetH,
    useContentSize: true,
    minWidth: 240,
    minHeight: 135,
    resizable: true,
    maximizable: true,
    alwaysOnTop: true,
    autoHideMenuBar: true,
    title: "Live Program Preview",
    icon: APP_ICON_PATH,
    backgroundColor: "#000000",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      nodeIntegration: false,
      contextIsolation: true,
      webSecurity: false,
      backgroundThrottling: false
    }
  });

  livePopoutWindow.setMenuBarVisibility(false);
  livePopoutWindow.setMenu(null);
  attachAlwaysOnTopGuards(livePopoutWindow);

  livePopoutWindow.webContents.setBackgroundThrottling(false);

  loadRendererUrl(livePopoutWindow, { mode: "live-popout" });

  livePopoutWindow.on("closed", () => {
    livePopoutWindow = null;
    notifyLivePopoutStatus();
  });

  notifyLivePopoutStatus();
}

// IPC Handlers: Direct Windows Display Resolution
ipcMain.handle("get-screens", () => {
  try {
    const winDisplays = getWindowsDisplays();
    if (winDisplays.length > 0) {
      return winDisplays.map((d) => {
        const hzNum = Math.round(Number(d.hz) || 0);
        const hzLabel = hzNum > 1 ? ` @ ${hzNum}Hz` : "";
        return {
          id: d.deviceName,
          index: d.index,
          label: `Layar ${d.index + 1} (${d.width}x${d.height}${hzLabel})`,
          width: d.width,
          height: d.height,
          hz: hzNum || 60,
          isPrimary: d.isPrimary,
          monitorName: d.monitorName
        };
      });
    }
  } catch (err) {
    console.warn("Windows Win32 display query failed, using Electron fallback:", err);
  }

  const displays = screen.getAllDisplays();
  const primaryId = screen.getPrimaryDisplay().id;
  return displays.map((d, index) => {
    const scale = d.scaleFactor || 1;
    const width = Math.round(d.bounds.width * scale);
    const height = Math.round(d.bounds.height * scale);
    const hzNum = Math.round(Number(d.displayFrequency) || 0);
    const hzLabel = hzNum > 1 ? ` @ ${hzNum}Hz` : "";
    return {
      id: d.id,
      index,
      label: `Layar ${index + 1} (${width}x${height}${hzLabel})`,
      width,
      height,
      hz: hzNum || 60,
      isPrimary: d.id === primaryId
    };
  });
});

ipcMain.handle("get-projector-status", () => {
  return getActiveOutputIds().length > 0;
});

ipcMain.on("launch-projector", (_event, displayIndex) => {
  openProjectorOnDisplay(displayIndex);
});

ipcMain.on("close-projector", () => {
  closeAllProjectorOutputs();
});

ipcMain.handle("get-outputs-status", () => {
  const activeOutputIds = getActiveOutputIds();
  return { isLive: activeOutputIds.length > 0, activeOutputIds };
});

ipcMain.on("launch-outputs", (_event, outputsList) => {
  syncProjectorOutputs(outputsList);
});

ipcMain.on("close-all-outputs", () => {
  closeAllProjectorOutputs();
});

ipcMain.handle("identify-displays", (_event, descriptors) => {
  return toggleIdentifyOverlays(descriptors);
});

ipcMain.on("close-identify", () => {
  closeIdentifyOverlays();
});

ipcMain.handle("get-live-popout-status", () => {
  return Boolean(livePopoutWindow && !livePopoutWindow.isDestroyed());
});

ipcMain.on("launch-live-popout", (_event, bounds) => {
  openLivePopoutWindow(bounds);
});

ipcMain.on("close-live-popout", () => {
  if (livePopoutWindow && !livePopoutWindow.isDestroyed()) {
    livePopoutWindow.close();
  }
  notifyLivePopoutStatus();
});

// IPC Handlers: ProPresenter Theme, Presentation & Media Resolution
ipcMain.handle("resolve-slide-theme", (_event, payload) => {
  try {
    return resolveSlideTheme(payload);
  } catch (err) {
    console.warn("resolve-slide-theme failed:", err);
    return null;
  }
});

ipcMain.handle("resolve-active-props", (_event, payload) => {
  try {
    return resolveActiveProps(payload);
  } catch (err) {
    console.warn("resolve-active-props failed:", err);
    return [];
  }
});

ipcMain.handle("resolve-media-item", (_event, payload) => {
  try {
    return resolveMediaItem(payload);
  } catch (err) {
    console.warn("resolve-media-item failed:", err);
    return null;
  }
});

ipcMain.handle("get-default-pro-screen", (_event, payload) => {
  try {
    return getDefaultScreenUuid(payload);
  } catch (_) {
    return "";
  }
});

ipcMain.handle("get-media-transition", (_event, payload) => {
  try {
    return getMediaTransition(payload);
  } catch (_) {
    return { type: "dissolve", name: "Dissolve", durationSeconds: 0.5, direction: "left", source: "default" };
  }
});

ipcMain.handle("get-layer-transitions", (_event, payload) => {
  try {
    return getLayerTransitions(payload);
  } catch (_) {
    const fallback = { type: "dissolve", name: "Dissolve", durationSeconds: 0.5, direction: "left", source: "default" };
    return { media: fallback, slide: fallback };
  }
});

ipcMain.handle("select-propresenter-folder", async () => {
  isNativeDialogOpen = true;
  try {
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
      title: "Pilih Folder Data / Workspace ProPresenter",
      properties: ["openDirectory"]
    });
    if (canceled || !filePaths || filePaths.length === 0) {
      return { ok: false, canceled: true };
    }
    return { ok: true, folderPath: filePaths[0] };
  } catch (err) {
    return { ok: false, error: err?.message || "Gagal memilih folder ProPresenter." };
  } finally {
    isNativeDialogOpen = false;
    enforceAlwaysOnTop(mainWindow);
  }
});

ipcMain.handle("get-media-catalog", (_event, payload) => {
  try {
    return getMediaCatalog(payload);
  } catch (_) {
    return [];
  }
});

// Mobile Web Remote Control IPC Handlers
ipcMain.handle("get-remote-info", async () => {
  try {
    return await remoteControlServer.getRemoteInfo();
  } catch (err) {
    console.warn("get-remote-info failed:", err);
    return null;
  }
});

ipcMain.handle("get-qr-for-url", async (_event, targetUrl) => {
  try {
    return await remoteControlServer.getQrForUrl(targetUrl);
  } catch (err) {
    console.warn("get-qr-for-url failed:", err);
    return "";
  }
});

ipcMain.on("sync-remote-state", (_event, state) => {
  try {
    remoteControlServer.updateDesktopState(state);
  } catch (err) {
    console.warn("sync-remote-state failed:", err);
  }
});

// ProPresenter Auto-Discovery & Connection Check
ipcMain.on("start-propresenter-discovery", () => {
  startProPresenterDiscovery((devices) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send("discovered-propresenter-devices", devices);
    }
  });
});

ipcMain.on("stop-propresenter-discovery", () => {
  stopProPresenterDiscovery();
});

ipcMain.handle("get-discovered-propresenter-devices", () => {
  return getDiscoveredDevices();
});

ipcMain.handle("test-propresenter-connection", async (_event, payload) => {
  const host = payload?.host || "127.0.0.1";
  const port = Number(payload?.port) || 50001;
  return await testProPresenterEndpoint(host, port, 1000);
});

// OBS-style Profil Acara Menu IPC Handlers
let lastSyncedProfileMenuJson = "";
let lastWindowTitle = "";
let profileMenuRebuildTimer = null;

ipcMain.on("sync-profile-menu", (_event, payload) => {
  if (payload && Array.isArray(payload.profiles)) {
    const normalized = {
      activeProfileId: payload.activeProfileId || "default",
      profiles: payload.profiles.map((p) => ({
        id: String(p.id),
        name: String(p.name || "Profil"),
        savedSongs: Array.isArray(p.savedSongs)
          ? p.savedSongs.map((s) => ({
            key: String(s.key || ""),
            label: String(s.label || "")
          }))
          : []
      }))
    };

    const nextJson = JSON.stringify(normalized);
    if (nextJson === lastSyncedProfileMenuJson) return;
    lastSyncedProfileMenuJson = nextJson;
    currentProfileMenuState = normalized;

    if (mainWindow && !mainWindow.isDestroyed()) {
      const active = currentProfileMenuState.profiles.find(
        (p) => p.id === currentProfileMenuState.activeProfileId
      );
      if (active) {
        const nextTitle = `ProPresenter Lyric Animator — Profil: ${active.name}`;
        if (nextTitle !== lastWindowTitle) {
          lastWindowTitle = nextTitle;
          mainWindow.setTitle(nextTitle);
        }
      }
    }

    if (profileMenuRebuildTimer) clearTimeout(profileMenuRebuildTimer);
    profileMenuRebuildTimer = setTimeout(() => {
      profileMenuRebuildTimer = null;
      buildAndSetAppMenu();
    }, 260);
  }
});

ipcMain.handle("export-profile-file", async (_event, payload) => {
  isNativeDialogOpen = true;
  try {
    const safeName = String(payload?.defaultName || "profil-acara")
      .replace(/[^a-zA-Z0-9_-]/g, "_")
      .toLowerCase();
    const { canceled, filePath } = await dialog.showSaveDialog(mainWindow, {
      title: "Ekspor Profil Acara",
      defaultPath: `${safeName}.json`,
      filters: [{ name: "JSON Profile", extensions: ["json"] }]
    });
    if (canceled || !filePath) return { ok: false, canceled: true };
    fs.writeFileSync(filePath, String(payload?.content || "{}"), "utf8");
    return { ok: true, filePath };
  } catch (err) {
    return { ok: false, error: err?.message || "Gagal menyimpan file profil." };
  } finally {
    isNativeDialogOpen = false;
    enforceAlwaysOnTop(mainWindow);
  }
});

ipcMain.handle("import-profile-file", async () => {
  isNativeDialogOpen = true;
  try {
    const { canceled, filePaths } = await dialog.showOpenDialog(mainWindow, {
      title: "Impor Profil Acara",
      properties: ["openFile"],
      filters: [{ name: "JSON Profile", extensions: ["json"] }]
    });
    if (canceled || !filePaths || filePaths.length === 0) {
      return { ok: false, canceled: true };
    }
    const targetPath = filePaths[0];
    const content = fs.readFileSync(targetPath, "utf8");
    const fileName = path.basename(targetPath, path.extname(targetPath));
    return { ok: true, content, fileName };
  } catch (err) {
    return { ok: false, error: err?.message || "Gagal membaca file profil." };
  } finally {
    isNativeDialogOpen = false;
    enforceAlwaysOnTop(mainWindow);
  }
});

// Auto-Updater IPC Handlers (electron-updater / GitHub Releases)
ipcMain.handle("get-app-version", () => app.getVersion());

ipcMain.handle("get-update-state", () => ({
  ...currentUpdateState,
  currentVersion: app.getVersion(),
  isPackaged: app.isPackaged
}));

ipcMain.handle("check-for-updates", async () => {
  return await runUpdateCheck("manual");
});

ipcMain.handle("download-update", async () => {
  if (!app.isPackaged) {
    return { ok: false, error: "Unduhan update hanya tersedia pada aplikasi yang sudah di-build." };
  }
  try {
    broadcastUpdateState({
      status: "downloading",
      progress: { percent: 0, bytesPerSecond: 0, transferred: 0, total: 0 },
      error: ""
    });
    await autoUpdater.downloadUpdate();
    return { ok: true };
  } catch (err) {
    const msg = err?.message || "Gagal mengunduh file pembaruan.";
    broadcastUpdateState({
      status: "error",
      error: msg
    });
    return { ok: false, error: msg };
  }
});

ipcMain.on("quit-and-install", () => {
  if (!app.isPackaged) return;
  autoUpdater.quitAndInstall(false, true);
});

if (process.platform === "win32") {
  app.setAppUserModelId("com.lyricanimator.propresenter");
}

function isAllowedLocalOrigin(rawUrl) {
  const url = String(rawUrl || "").trim().toLowerCase();
  if (!url) return false;
  return (
    url.startsWith("file://") ||
    url.startsWith("http://127.0.0.1") ||
    url.startsWith("http://localhost") ||
    url.startsWith("https://127.0.0.1") ||
    url.startsWith("https://localhost")
  );
}

app.whenReady().then(() => {
  // Restrict media permissions strictly to video-only capture on local app origins
  if (session?.defaultSession) {
    session.defaultSession.setPermissionCheckHandler(
      (webContents, permission, requestingOrigin, details) => {
        const origin = requestingOrigin || webContents?.getURL?.() || "";
        if (!isAllowedLocalOrigin(origin)) return false;
        if (permission === "media") {
          const mediaType = details?.mediaType;
          return !mediaType || mediaType === "video";
        }
        return (
          permission === "fullscreen" ||
          permission === "clipboard-sanitized-write" ||
          permission === "clipboard-read"
        );
      }
    );

    session.defaultSession.setPermissionRequestHandler(
      (webContents, permission, callback, details) => {
        const origin = details?.requestingUrl || webContents?.getURL?.() || "";
        if (!isAllowedLocalOrigin(origin)) {
          callback(false);
          return;
        }
        if (permission === "media") {
          const types = Array.isArray(details?.mediaTypes) ? details.mediaTypes : [];
          const allowVideoOnly =
            types.length === 0 || (types.includes("video") && !types.includes("audio"));
          callback(allowVideoOnly);
          return;
        }
        callback(
          permission === "fullscreen" ||
          permission === "clipboard-sanitized-write" ||
          permission === "clipboard-read"
        );
      }
    );
  }

  if (process.platform === "darwin" && app.dock?.setIcon) {
    try {
      app.dock.setIcon(APP_PNG_ICON_PATH);
    } catch (_) { }
  }
  buildAndSetAppMenu();
  createMainWindow();

  // Isolated Motion Lyric Studio sub-app IPC & window manager
  ipcMain.on("motion-set-studio-mode", (_event, active) => {
    isMotionStudioModeActive = Boolean(active);
    if (!mainWindow || mainWindow.isDestroyed()) return;
    try {
      if (isMotionStudioModeActive) {
        mainWindow.setAlwaysOnTop(false);
      } else {
        enforceAlwaysOnTop(mainWindow);
      }
    } catch (_) { }
  });

  motionStudioController = registerMotionStudioIpc({
    ipcMain,
    app,
    dialog,
    shell,
    getMainWindow: () => mainWindow,
    getProjectorWindow: () => getActiveProjectorWindows()[0] || null,
    getProjectorWindows: () => getActiveProjectorWindows(),
    iconPath: APP_ICON_PATH,
    loadAppUrl: (win, queryStr) => {
      const query = {};
      for (const pair of String(queryStr || "").split("&")) {
        const [k, v] = pair.split("=");
        if (k) query[k] = v || "";
      }
      loadRendererUrl(win, query);
    }
  });

  // Initialize background local HTTP and WebSocket server for smartphone control
  remoteControlServer
    .init({
      onConfigUpdate: (configDelta) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send("remote-config-update", configDelta);
        }
      },
      onAction: (action) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send("remote-action-trigger", action);
        }
      },
      onClientCountChange: (count) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send("remote-client-count", count);
        }
      }
    })
    .then(({ port }) => {
      console.log(`[RemoteServer] Started on port ${port}`);
    })
    .catch((err) => {
      console.warn("[RemoteServer] Failed to initialize:", err);
    });

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createMainWindow();
    }
  });
});

app.on("before-quit", () => {
  try {
    closeIdentifyOverlays();
  } catch (_) { }
  try {
    disposeVideoCache();
  } catch (_) { }
  try {
    motionStudioController?.dispose?.();
  } catch (_) { }
});

app.on("will-quit", () => {
  try {
    closeIdentifyOverlays();
  } catch (_) { }
  try {
    closeAllProjectorOutputs();
  } catch (_) { }
  try {
    disposeVideoCache();
  } catch (_) { }
  try {
    motionStudioController?.dispose?.();
  } catch (_) { }
  stopProPresenterDiscovery();
  remoteControlServer.close();
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});
