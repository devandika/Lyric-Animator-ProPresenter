const fs = require("fs");
const path = require("path");
const { execFile } = require("child_process");

function resolveBundledFontsDir(app) {
  const candidates = [
    path.join(__dirname, "../../dist/motion-fonts"),
    path.join(__dirname, "../../public/motion-fonts")
  ];
  if (app && app.isPackaged && process.resourcesPath) {
    candidates.unshift(path.join(process.resourcesPath, "app.asar.unpacked", "dist", "motion-fonts"));
    candidates.unshift(path.join(process.resourcesPath, "dist", "motion-fonts"));
  }
  for (const dir of candidates) {
    if (fs.existsSync(dir) && fs.existsSync(path.join(dir, "manifest.json"))) {
      return dir;
    }
  }
  return candidates[candidates.length - 1];
}

function readBundledFontManifest(app) {
  const dir = resolveBundledFontsDir(app);
  const manifestPath = path.join(dir, "manifest.json");
  if (!fs.existsSync(manifestPath)) {
    return { dir, entries: [], families: [] };
  }
  try {
    const raw = fs.readFileSync(manifestPath, "utf8").replace(/^\uFEFF/, "");
    const parsed = JSON.parse(raw);
    const entries = Array.isArray(parsed) ? parsed : [];
    const families = [...new Set(entries.map((e) => e.family).filter(Boolean))].sort();
    return { dir, entries, families };
  } catch (_) {
    return { dir, entries: [], families: [] };
  }
}

function runRegQuery(keyPath) {
  return new Promise((resolve) => {
    if (process.platform !== "win32") return resolve([]);
    execFile("reg", ["query", keyPath], { windowsHide: true, timeout: 4000 }, (err, stdout) => {
      if (err || !stdout) return resolve([]);
      const names = [];
      const lines = String(stdout).split(/\r?\n/);
      for (const line of lines) {
        const match = line.match(/^\s+(.+?)\s+REG_SZ\s+(.+)$/);
        if (!match) continue;
        const displayName = match[1]
          .replace(/\s*\((TrueType|OpenType|All res)\)\s*$/i, "")
          .replace(/\s+(Bold|Italic|Light|Medium|SemiBold|ExtraBold|Black|Thin|Regular|Condensed).*$/i, "")
          .trim();
        if (displayName && !displayName.startsWith("@")) {
          names.push(displayName);
        }
      }
      resolve(names);
    });
  });
}

async function listWindowsInstalledFonts() {
  if (process.platform !== "win32") return [];
  const [sysFonts, userFonts] = await Promise.all([
    runRegQuery("HKLM\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Fonts"),
    runRegQuery("HKCU\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Fonts")
  ]);
  return [...new Set([...sysFonts, ...userFonts])].sort((a, b) => a.localeCompare(b));
}

function registerUserFontInWindows(displayName, destPath) {
  return new Promise((resolve) => {
    if (process.platform !== "win32") return resolve(false);
    execFile(
      "reg",
      [
        "add",
        "HKCU\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion\\Fonts",
        "/v",
        `${displayName} (TrueType)`,
        "/t",
        "REG_SZ",
        "/d",
        destPath,
        "/f"
      ],
      { windowsHide: true, timeout: 4000 },
      (err) => resolve(!err)
    );
  });
}

/**
 * Installs any bundled Google Fonts that are not yet installed in Windows User Fonts.
 * Uses %LOCALAPPDATA%\Microsoft\Windows\Fonts + HKCU registry (no Admin/UAC prompt required).
 */
async function installMissingBundledFontsToWindows(app) {
  if (process.platform !== "win32") {
    return { ok: false, installed: 0, skipped: 0, message: "Hanya didukung di Windows." };
  }

  const { dir, entries } = readBundledFontManifest(app);
  if (!entries.length) {
    return { ok: false, installed: 0, skipped: 0, message: "Bundled font tidak ditemukan." };
  }

  const localAppData = process.env.LOCALAPPDATA || path.join(process.env.USERPROFILE || "", "AppData", "Local");
  const userFontsDir = path.join(localAppData, "Microsoft", "Windows", "Fonts");
  fs.mkdirSync(userFontsDir, { recursive: true });

  const sysFontsDir = path.join(process.env.WINDIR || "C:\\Windows", "Fonts");
  let installed = 0;
  let skipped = 0;

  for (const entry of entries) {
    const srcPath = path.join(dir, entry.file);
    if (!fs.existsSync(srcPath)) continue;

    const destPath = path.join(userFontsDir, entry.file);
    const sysPath = path.join(sysFontsDir, entry.file);

    if (fs.existsSync(destPath) || fs.existsSync(sysPath)) {
      skipped++;
      continue;
    }

    try {
      fs.copyFileSync(srcPath, destPath);
      const weightLabel = entry.weight && entry.weight !== 400 ? ` ${entry.weight}` : "";
      const styleLabel = entry.style === "italic" ? " Italic" : "";
      await registerUserFontInWindows(`${entry.family}${weightLabel}${styleLabel}`, destPath);
      installed++;
    } catch (_) {}
  }

  return {
    ok: true,
    installed,
    skipped,
    total: entries.length,
    message:
      installed > 0
        ? `${installed} file font baru berhasil diinstall ke Windows (${skipped} sudah terpasang).`
        : `Semua ${skipped} font bawaan sudah terpasang di Windows.`
  };
}

async function getFontCatalog(app) {
  const { entries, families: bundledFamilies } = readBundledFontManifest(app);
  const systemFamilies = await listWindowsInstalledFonts();
  return {
    bundledFamilies,
    bundledCount: entries.length,
    systemFamilies
  };
}

module.exports = {
  resolveBundledFontsDir,
  readBundledFontManifest,
  listWindowsInstalledFonts,
  installMissingBundledFontsToWindows,
  getFontCatalog
};
