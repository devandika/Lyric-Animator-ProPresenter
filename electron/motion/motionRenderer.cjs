/**
 * Dual-Format Alpha Video Render Pipeline using ffmpeg-static.
 * Receives raw RGBA frame buffers from Canvas 2D Engine over IPC and encodes:
 * 1. WebM VP9 Alpha (yuva420p) for zero-lag 60fps internal Electron live playback
 * 2. Optional .MOV Alpha (ProRes 4444 yuva444p10le or QuickTime RLE argb) for Resolume/ProPresenter/EasyWorship
 * Automatically cleans up older render files for the same slide.
 */

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawn } = require("child_process");
const { sanitizeId, sanitizeWindowsName } = require("./motionProjectStore.cjs");

function getBackgroundFfmpegThreads() {
  const cpuCount = os.cpus()?.length || 4;
  return String(Math.max(1, Math.min(4, Math.floor(cpuCount / 2))));
}

function resolveFfmpegPath() {
  try {
    const p = require("ffmpeg-static");
    // Check app.asar.unpacked FIRST: Electron's patched fs.existsSync returns true for paths
    // inside app.asar, but Windows child_process.spawn cannot execute binaries inside .asar (-4058 ENOENT).
    if (p && p.includes("app.asar") && !p.includes("app.asar.unpacked")) {
      const unpacked = p.replace("app.asar", "app.asar.unpacked");
      if (fs.existsSync(unpacked)) return unpacked;
    }
    if (p && fs.existsSync(p)) return p;
    return p;
  } catch (_) {
    return "ffmpeg";
  }
}

function createMotionRenderSessionManager(projectStore) {
  const sessions = new Map();

  function startSession({
    sessionId,
    songId,
    songTitle = "",
    slideId,
    movFileBaseName = "",
    previousMovPath = "",
    specHash,
    width = 1920,
    height = 1080,
    fps = 30,
    renderWebm = true,
    renderMov = true,
    exportMovPath = "",
    movCodec = "prores_4444" // "prores_4444" | "qtrle"
  }) {
    const ffmpegPath = resolveFfmpegPath();
    const cacheDir = projectStore.getSongLiveCacheDir(songId);
    const safeSlide = sanitizeId(slideId);
    const safeHash = sanitizeId(specHash || Date.now());
    const safeWidth = Math.max(64, Math.min(3840, Math.round(Number(width) || 1920)));
    const safeHeight = Math.max(64, Math.min(2160, Math.round(Number(height) || 1080)));
    const safeFps = Math.max(12, Math.min(60, Math.round(Number(fps) || 30)));

    const webmPath = renderWebm
      ? path.join(cacheDir, `${safeSlide}_${safeHash}.webm`)
      : "";

    let movPath = "";
    if (exportMovPath) {
      const resolvedCustom = path.resolve(String(exportMovPath));
      movPath = resolvedCustom.toLowerCase().endsWith(".mov")
        ? resolvedCustom
        : `${resolvedCustom}.mov`;
    } else if (renderMov) {
      const movDir = projectStore.getSongMovOutputDir(songTitle || songId);
      const baseName = sanitizeWindowsName(movFileBaseName || safeSlide, safeSlide);
      const candidate = path.resolve(movDir, `${baseName}.mov`);
      const resolvedMovDir = path.resolve(movDir);
      // Guard against any path traversal outside movDir
      if (!candidate.toLowerCase().startsWith(resolvedMovDir.toLowerCase() + path.sep)) {
        return { ok: false, error: "Nama file output .MOV tidak valid." };
      }
      movPath = candidate;
    }

    if (!webmPath && !movPath) {
      return { ok: false, error: "Tidak ada format output render yang dipilih." };
    }

    if (movPath) {
      fs.mkdirSync(path.dirname(movPath), { recursive: true });
    }

    // Build FFmpeg arguments with rawvideo RGBA stdin and 1 or 2 outputs
    const args = [
      "-y",
      "-f", "rawvideo",
      "-pix_fmt", "rgba",
      "-s", `${safeWidth}x${safeHeight}`,
      "-r", String(safeFps),
      "-i", "pipe:0"
    ];

    const renderThreads = getBackgroundFfmpegThreads();

    if (webmPath) {
      args.push(
        "-c:v", "libvpx-vp9",
        "-pix_fmt", "yuva420p",
        "-auto-alt-ref", "0",
        "-deadline", "realtime",
        "-cpu-used", "5",
        "-threads", renderThreads,
        "-crf", "26",
        "-b:v", "0",
        "-an",
        webmPath
      );
    }

    if (movPath) {
      if (movCodec === "qtrle") {
        args.push(
          "-c:v", "qtrle",
          "-pix_fmt", "argb",
          "-threads", renderThreads,
          "-an",
          movPath
        );
      } else {
        args.push(
          "-c:v", "prores_ks",
          "-profile:v", "4444",
          "-pix_fmt", "yuva444p10le",
          "-alpha_bits", "16",
          "-vendor", "apl0",
          "-threads", renderThreads,
          "-an",
          movPath
        );
      }
    }

    const proc = spawn(ffmpegPath, args, {
      stdio: ["pipe", "ignore", "pipe"],
      windowsHide: true
    });

    // Keep background encoding polite so the foreground editor stays responsive
    try {
      if (proc.pid && typeof os.setPriority === "function" && os.constants?.priority) {
        os.setPriority(proc.pid, os.constants.priority.PRIORITY_BELOW_NORMAL);
      }
    } catch (_) {}

    let stderrTail = "";
    proc.stderr.on("data", (chunk) => {
      stderrTail = (stderrTail + chunk.toString("utf8")).slice(-2000);
    });

    const session = {
      sessionId,
      songId,
      slideId,
      webmPath,
      movPath,
      previousMovPath,
      proc,
      exitPromise: null,
      framesWritten: 0,
      exited: false,
      aborted: false,
      exitError: null
    };

    // Prevent uncaught EPIPE from crashing Electron main process if FFmpeg exits early
    proc.stdin.on("error", (err) => {
      if (!session.exitError) {
        session.exitError = err;
      }
    });

    const exitPromise = new Promise((resolve, reject) => {
      proc.on("error", (err) => {
        session.exited = true;
        session.exitError = err;
        reject(err);
      });
      proc.on("close", (code) => {
        session.exited = true;
        if (code === 0 && !session.aborted) {
          resolve({ ok: true, webmPath, movPath });
        } else {
          const err = new Error(
            session.aborted
              ? "Render dibatalkan."
              : `FFmpeg render failed (code ${code}): ${stderrTail.slice(-300)}`
          );
          session.exitError = err;
          reject(err);
        }
      });
    });

    // Attach silent catch so early rejections before finishSession() never trigger UnhandledPromiseRejection
    exitPromise.catch(() => {});
    session.exitPromise = exitPromise;

    sessions.set(sessionId, session);
    return { ok: true, sessionId, webmPath, movPath };
  }

  function writeFrame(sessionId, frameBuffer) {
    return new Promise((resolve, reject) => {
      const session = sessions.get(sessionId);
      if (!session) return reject(new Error("Render session not found"));
      if (session.aborted) return reject(new Error("Render dibatalkan."));
      if (session.exited || session.proc.stdin.destroyed || session.proc.stdin.writableEnded) {
        return reject(session.exitError || new Error("FFmpeg berhenti sebelum selesai menerima frame."));
      }

      const buf = Buffer.isBuffer(frameBuffer) ? frameBuffer : Buffer.from(frameBuffer);
      session.framesWritten++;

      let settled = false;
      const done = (err) => {
        if (settled) return;
        settled = true;
        session.proc.stdin.removeListener("drain", onDrain);
        session.proc.stdin.removeListener("error", onErr);
        session.proc.stdin.removeListener("close", onClose);
        session.proc.removeListener("close", onClose);
        if (err) reject(err);
        else resolve({ ok: true, framesWritten: session.framesWritten });
      };

      const onDrain = () => done(null);
      const onErr = (err) => done(err || new Error("FFmpeg pipe error"));
      const onClose = () =>
        done(
          session.exitError ||
            new Error(session.aborted ? "Render dibatalkan." : "FFmpeg pipe ditutup secara tak terduga.")
        );

      try {
        const ok = session.proc.stdin.write(buf);
        if (ok) {
          done(null);
        } else {
          session.proc.stdin.once("drain", onDrain);
          session.proc.stdin.once("error", onErr);
          session.proc.stdin.once("close", onClose);
          session.proc.once("close", onClose);
        }
      } catch (err) {
        done(err);
      }
    });
  }

  async function finishSession(sessionId) {
    const session = sessions.get(sessionId);
    if (!session) return { ok: false, error: "Render session not found" };
    sessions.delete(sessionId);

    try {
      if (!session.proc.stdin.destroyed && !session.proc.stdin.writableEnded) {
        session.proc.stdin.end();
      }
      const result = await session.exitPromise;

      // Auto-cleanup older live cache & old .mov file for this slide so disk never bloats!
      const cleanup = projectStore.cleanupOldSlideRenders(
        session.songId,
        session.slideId,
        [result.webmPath, result.movPath].filter(Boolean),
        session.previousMovPath || ""
      );

      return {
        ok: true,
        webmPath: result.webmPath,
        movPath: result.movPath,
        framesWritten: session.framesWritten,
        cleanedOldFiles: cleanup.deleted
      };
    } catch (err) {
      // Remove partial output files on failure
      for (const p of [session.webmPath, session.movPath]) {
        if (p && fs.existsSync(p)) {
          try { fs.unlinkSync(p); } catch (_) {}
        }
      }
      return { ok: false, error: err?.message || String(err) };
    }
  }

  function cancelSession(sessionId) {
    const session = sessions.get(sessionId);
    if (!session) return { ok: true };
    session.aborted = true;
    sessions.delete(sessionId);
    try {
      if (!session.proc.stdin.destroyed) session.proc.stdin.destroy();
    } catch (_) {}
    try {
      session.proc.kill("SIGKILL");
    } catch (_) {}
    for (const p of [session.webmPath, session.movPath]) {
      if (p && fs.existsSync(p)) {
        try { fs.unlinkSync(p); } catch (_) {}
      }
    }
    return { ok: true };
  }

  function cancelAllSessions() {
    for (const id of [...sessions.keys()]) {
      cancelSession(id);
    }
  }

  return {
    startSession,
    writeFrame,
    finishSession,
    cancelSession,
    cancelAllSessions
  };
}

module.exports = {
  createMotionRenderSessionManager,
  resolveFfmpegPath
};
