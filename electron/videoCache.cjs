const fs = require("fs");
const http = require("http");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const { spawn, spawnSync } = require("child_process");
const { pathToFileURL } = require("url");

const CACHE_DIR = path.join(
  process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"),
  "ProPresenterLyricAnimator",
  "video_cache"
);

try {
  if (!fs.existsSync(CACHE_DIR)) {
    fs.mkdirSync(CACHE_DIR, { recursive: true });
  }
} catch (_) {}

const inProgressTranscodes = new Map();
const failedTranscodeHashes = new Map();
const prewarmQueue = [];
const queuedHashes = new Set();
let isRunningPrewarm = false;
let activeLiveStreamsCount = 0;
let activeBackgroundFinishes = 0;
let tempStreamSeq = 0;
let isDisposing = false;

const LIVE_FINISH_TIMEOUT_MS = 90 * 1000;
const MAX_HEADER_BUFFER_BYTES = 512 * 1024;
const MAX_VIDEO_CACHE_BYTES = 1.5 * 1024 * 1024 * 1024;
const CACHE_PROTECT_RECENT_MS = 10 * 60 * 1000;
const TEMP_FILE_STALE_MS = 5 * 60 * 1000;

let resolvedFfmpegBin = undefined;
let liveStreamServer = null;
let liveStreamPort = 0;
const activeLiveBroadcasters = new Map();
const activeRemuxChildren = new Set();
let activePrewarmChild = null;

const ALL_VIDEO_EXTS = new Set([".mp4", ".m4v", ".webm", ".mov", ".mkv", ".avi", ".wmv"]);

function isVideoExtension(ext) {
  return ALL_VIDEO_EXTS.has(String(ext || "").toLowerCase());
}

/**
 * Resolves a working ffmpeg executable path across any device:
 * 1. Bundled ffmpeg-static (handling Electron app.asar -> app.asar.unpacked automatically)
 * 2. System ffmpeg in PATH as fallback
 */
function getFfmpegPath() {
  if (resolvedFfmpegBin !== undefined) return resolvedFfmpegBin;

  try {
    const bundled = require("ffmpeg-static");
    if (bundled && typeof bundled === "string") {
      const unpacked = bundled.replace(/([\\/])app\.asar([\\/])/i, "$1app.asar.unpacked$2");
      if (fs.existsSync(unpacked)) {
        resolvedFfmpegBin = unpacked;
        return resolvedFfmpegBin;
      }
      if (fs.existsSync(bundled)) {
        resolvedFfmpegBin = bundled;
        return resolvedFfmpegBin;
      }
    }
  } catch (_) {}

  try {
    const res = spawnSync("ffmpeg", ["-version"], {
      windowsHide: true,
      timeout: 1500,
      stdio: "ignore"
    });
    if (!res.error && res.status === 0) {
      resolvedFfmpegBin = "ffmpeg";
      return resolvedFfmpegBin;
    }
  } catch (_) {}

  resolvedFfmpegBin = null;
  return null;
}

function isFfmpegAvailable() {
  return Boolean(getFfmpegPath());
}

function computeVideoHash(filePath, stat) {
  return crypto
    .createHash("md5")
    .update(`${filePath}:${stat.size}:${stat.mtimeMs}`)
    .digest("hex");
}

function isCachedWebmValid(cachedPath) {
  if (!fs.existsSync(cachedPath)) return false;
  try {
    return fs.statSync(cachedPath).size > 1024;
  } catch (_) {
    return false;
  }
}

function isHashFailed(hash, stat) {
  const entry = failedTranscodeHashes.get(hash);
  if (!entry) return false;
  if (stat && (entry.size !== stat.size || entry.mtimeMs !== stat.mtimeMs)) {
    failedTranscodeHashes.delete(hash);
    return false;
  }
  return true;
}

function markHashFailed(hash, stat) {
  if (!hash || !stat) return;
  failedTranscodeHashes.set(hash, {
    size: stat.size,
    mtimeMs: stat.mtimeMs,
    failedAt: Date.now()
  });
}

function safeUnlinkSync(filePath) {
  if (!filePath) return;
  try {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  } catch (_) {}
}

function safeRenameSync(srcPath, destPath) {
  try {
    fs.renameSync(srcPath, destPath);
    return true;
  } catch (_) {
    // Windows can return EPERM/EEXIST when replacing an existing file
    try {
      if (fs.existsSync(destPath)) {
        fs.copyFileSync(srcPath, destPath);
        safeUnlinkSync(srcPath);
        return true;
      }
    } catch (__) {}
    return false;
  }
}

function remuxWebmWithCues(ffmpegBin, inputPath, outputPath) {
  return new Promise((resolve) => {
    if (!ffmpegBin || isDisposing || !fs.existsSync(inputPath)) {
      resolve(false);
      return;
    }
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      resolve(ok);
    };
    const child = spawn(
      ffmpegBin,
      ["-y", "-i", inputPath, "-c", "copy", "-map", "0", "-cues_to_front", "1", outputPath],
      {
        windowsHide: true,
        stdio: ["ignore", "ignore", "ignore"]
      }
    );
    activeRemuxChildren.add(child);
    const guardTimer = setTimeout(() => {
      try {
        child.kill();
      } catch (_) {}
      activeRemuxChildren.delete(child);
      safeUnlinkSync(outputPath);
      finish(false);
    }, 15000);
    guardTimer.unref?.();

    child.on("error", () => {
      clearTimeout(guardTimer);
      activeRemuxChildren.delete(child);
      safeUnlinkSync(outputPath);
      finish(false);
    });
    child.on("close", (code) => {
      clearTimeout(guardTimer);
      activeRemuxChildren.delete(child);
      const valid = code === 0 && isCachedWebmValid(outputPath);
      if (!valid) safeUnlinkSync(outputPath);
      finish(valid);
    });
  });
}

function finalizeStreamedWebm(ffmpegBin, tempStreamPath, cachedPath, hash, stat) {
  return new Promise((resolve) => {
    if (isDisposing || !fs.existsSync(tempStreamPath)) {
      safeUnlinkSync(tempStreamPath);
      resolve(false);
      return;
    }
    try {
      if (fs.statSync(tempStreamPath).size <= 1024) {
        safeUnlinkSync(tempStreamPath);
        markHashFailed(hash, stat);
        resolve(false);
        return;
      }
    } catch (_) {
      safeUnlinkSync(tempStreamPath);
      resolve(false);
      return;
    }

    const remuxTempPath = path.join(
      CACHE_DIR,
      `${hash}_remux_${process.pid}_${++tempStreamSeq}.webm`
    );
    remuxWebmWithCues(ffmpegBin, tempStreamPath, remuxTempPath).then((remuxOk) => {
      if (isDisposing) {
        safeUnlinkSync(remuxTempPath);
        safeUnlinkSync(tempStreamPath);
        resolve(false);
        return;
      }
      if (remuxOk) {
        const moved = safeRenameSync(remuxTempPath, cachedPath);
        safeUnlinkSync(tempStreamPath);
        if (!moved) safeUnlinkSync(remuxTempPath);
        resolve(moved);
        return;
      }
      safeUnlinkSync(remuxTempPath);
      const movedRaw = safeRenameSync(tempStreamPath, cachedPath);
      if (!movedRaw) safeUnlinkSync(tempStreamPath);
      resolve(movedRaw);
    });
  });
}

function evictDetachedBroadcastersIfNeeded(excludeHash = "") {
  const detached = [];
  for (const [h, b] of activeLiveBroadcasters.entries()) {
    if (h !== excludeHash && b.clients.size === 0 && !b.stopping) {
      detached.push(b);
    }
  }
  // Keep at most 1 detached background finish running when a new live stream starts
  detached.sort((a, b) => (a.detachedAt || 0) - (b.detachedAt || 0));
  for (const b of detached) {
    b.stopping = true;
    b.requeueOnAbort = true;
    try {
      b.child.kill();
    } catch (_) {}
  }
}

function readHeadAndTailLatin1(filePath) {
  const fd = fs.openSync(filePath, "r");
  try {
    const fileSize = fs.fstatSync(fd).size;
    const headSize = Math.min(65536, fileSize);
    const headBuf = Buffer.alloc(headSize);
    fs.readSync(fd, headBuf, 0, headSize, 0);
    let str = headBuf.toString("latin1");
    if (fileSize > headSize) {
      const tailSize = Math.min(65536, fileSize - headSize);
      const tailBuf = Buffer.alloc(tailSize);
      fs.readSync(fd, tailBuf, 0, tailSize, fileSize - tailSize);
      str += tailBuf.toString("latin1");
    }
    return str;
  } finally {
    fs.closeSync(fd);
  }
}

/**
 * Fast inspection of header + tail atoms to check if file uses exotic/unsupported codecs
 * (ProRes, QuickTime Animation/qtrle, HEVC/H.265, WMV, AVI) that Chromium cannot decode natively.
 */
function needsAlphaTranscode(filePath) {
  const ext = path.extname(filePath || "").toLowerCase();
  if (ext === ".webm") return false;
  if (ext === ".wmv") return true;

  if (ext === ".mp4" || ext === ".m4v") {
    try {
      const str = readHeadAndTailLatin1(filePath);
      if ((str.includes("hvc1") || str.includes("hev1")) && !str.includes("avc1")) {
        return true;
      }
    } catch (_) {}
    return false;
  }

  if (ext === ".mov" || ext === ".avi" || ext === ".mkv") {
    try {
      const str = readHeadAndTailLatin1(filePath);
      if (
        str.includes("rle ") ||
        str.includes("Animation") ||
        str.includes("qtrle") ||
        str.includes("ap4h") || // ProRes 4444
        str.includes("ap4x") || // ProRes 4444 XQ
        str.includes("apch") || // ProRes 422 HQ
        str.includes("apcn") || // ProRes 422
        str.includes("hvc1") || // HEVC in MOV
        str.includes("hev1")
      ) {
        return true;
      }
      if (str.includes("avc1") || str.includes("h264") || str.includes("mp4v")) {
        return false;
      }
    } catch (_) {}
    return true;
  }

  return false;
}

function buildVp9AlphaArgs(filePath, outputTarget, isPipe = false) {
  const threads = String(Math.max(2, Math.min(6, os.cpus()?.length || 4)));
  const args = [
    "-y",
    "-i",
    filePath,
    "-vf",
    "scale=trunc(iw/2)*2:trunc(ih/2)*2",
    "-c:v",
    "libvpx-vp9",
    "-pix_fmt",
    "yuva420p",
    "-b:v",
    "0",
    "-crf",
    "24",
    "-deadline",
    "realtime",
    "-cpu-used",
    "8",
    "-row-mt",
    "1",
    "-tile-columns",
    "2",
    "-threads",
    threads,
    "-auto-alt-ref",
    "0",
    "-an"
  ];
  if (isPipe) {
    args.push("-f", "webm", "pipe:1");
  } else {
    args.push("-cues_to_front", "1", outputTarget);
  }
  return args;
}

/**
 * Local loopback (127.0.0.1) live WebM alpha streamer:
 * Streams uncached .mov alpha videos in ~0.3s on first click (even 700MB+ ProRes 4444 files)
 * while simultaneously saving the completed .webm into CACHE_DIR for 0ms future playback.
 * Multicasts a single ffmpeg process if Main Preview + Projector request the same video simultaneously.
 */
function ensureLiveStreamServer() {
  if (liveStreamServer) return liveStreamPort;
  try {
    const server = http.createServer((req, res) => {
      try {
        const u = new URL(req.url, "http://127.0.0.1");
        if (u.pathname !== "/live-alpha") {
          res.writeHead(404);
          res.end();
          return;
        }
        const filePath = u.searchParams.get("file") || "";
        if (!filePath || !fs.existsSync(filePath)) {
          res.writeHead(404);
          res.end();
          return;
        }

        const stat = fs.statSync(filePath);
        const hash = computeVideoHash(filePath, stat);
        const cachedPath = path.join(CACHE_DIR, `${hash}.webm`);

        // If already cached by the time the request arrives, serve file directly
        if (isCachedWebmValid(cachedPath)) {
          const fileStat = fs.statSync(cachedPath);
          res.writeHead(200, {
            "Content-Type": "video/webm",
            "Content-Length": fileStat.size,
            "Cache-Control": "no-cache"
          });
          fs.createReadStream(cachedPath).pipe(res);
          return;
        }

        const ffmpegBin = getFfmpegPath();
        if (!ffmpegBin) {
          res.writeHead(500);
          res.end();
          return;
        }

        res.writeHead(200, {
          "Content-Type": "video/webm",
          "Cache-Control": "no-store",
          "Accept-Ranges": "none",
          Connection: "keep-alive"
        });

        let broadcaster = activeLiveBroadcasters.get(hash);
        if (!broadcaster) {
          if (isHashFailed(hash, stat)) {
            res.writeHead(422);
            res.end();
            return;
          }
          // Ensure at most 1 live stream + no competing detached finalize on low-spec CPUs
          evictDetachedBroadcastersIfNeeded(hash);

          activeLiveStreamsCount++;
          const tempStreamPath = path.join(
            CACHE_DIR,
            `${hash}_live_${process.pid}_${++tempStreamSeq}.webm`
          );
          const fileOut = fs.createWriteStream(tempStreamPath);
          const child = spawn(ffmpegBin, buildVp9AlphaArgs(filePath, "pipe:1", true), {
            windowsHide: true,
            stdio: ["ignore", "pipe", "ignore"]
          });

          broadcaster = {
            hash,
            filePath,
            stat,
            child,
            fileOut,
            tempStreamPath,
            headerChunks: [],
            headerBytes: 0,
            headerOverflowed: false,
            clients: new Set(),
            isDetached: false,
            detachedAt: 0,
            stopping: false,
            requeueOnAbort: false,
            cleanedUp: false,
            safetyTimer: null
          };
          activeLiveBroadcasters.set(hash, broadcaster);

          child.stdout.on("data", (chunk) => {
            if (!broadcaster.stopping) {
              try {
                fileOut.write(chunk);
              } catch (_) {}
            }
            // Buffer initial header/cluster so a 2nd window (Projector) joining shortly after can attach cleanly
            if (!broadcaster.headerOverflowed) {
              if (broadcaster.headerBytes + chunk.length <= MAX_HEADER_BUFFER_BYTES) {
                broadcaster.headerChunks.push(chunk);
                broadcaster.headerBytes += chunk.length;
              } else {
                broadcaster.headerOverflowed = true;
              }
            }
            for (const clientRes of broadcaster.clients) {
              try {
                clientRes.write(chunk);
              } catch (_) {}
            }
          });

          const cleanupBroadcaster = (code) => {
            if (broadcaster.cleanedUp) return;
            broadcaster.cleanedUp = true;
            activeLiveBroadcasters.delete(hash);
            if (broadcaster.isDetached) {
              activeBackgroundFinishes = Math.max(0, activeBackgroundFinishes - 1);
            } else {
              activeLiveStreamsCount = Math.max(0, activeLiveStreamsCount - 1);
            }
            if (broadcaster.safetyTimer) {
              clearTimeout(broadcaster.safetyTimer);
              broadcaster.safetyTimer = null;
            }
            for (const clientRes of broadcaster.clients) {
              try {
                clientRes.end();
              } catch (_) {}
            }
            broadcaster.clients.clear();

            const finalizeAfterClose = () => {
              if (code === 0 && !broadcaster.stopping && !isDisposing) {
                finalizeStreamedWebm(ffmpegBin, tempStreamPath, cachedPath, hash, stat)
                  .catch(() => {})
                  .finally(() => {
                    drainPrewarmQueue();
                  });
                return;
              }
              safeUnlinkSync(tempStreamPath);
              if (code !== 0 && !broadcaster.requeueOnAbort && !isDisposing) {
                markHashFailed(hash, stat);
              } else if (broadcaster.requeueOnAbort && !isDisposing) {
                setImmediate(() => prewarmVideoAsync(filePath));
              }
              drainPrewarmQueue();
            };

            let closedHandled = false;
            const onStreamClosed = () => {
              if (closedHandled) return;
              closedHandled = true;
              finalizeAfterClose();
            };
            fileOut.once("close", onStreamClosed);
            fileOut.once("error", onStreamClosed);
            try {
              fileOut.end();
            } catch (_) {
              onStreamClosed();
            }
          };

          broadcaster.safetyTimer = setTimeout(() => {
            if (!broadcaster.cleanedUp) {
              broadcaster.stopping = true;
              try {
                broadcaster.child.kill();
              } catch (_) {}
            }
          }, LIVE_FINISH_TIMEOUT_MS);
          broadcaster.safetyTimer.unref?.();

          child.on("close", cleanupBroadcaster);
          child.on("error", () => cleanupBroadcaster(1));
        } else {
          // Reject late 2nd window if header+initial cluster already rolled over, preventing corrupt WebM stream
          if (broadcaster.headerOverflowed) {
            res.writeHead(503, {
              "Retry-After": "1",
              "Cache-Control": "no-store"
            });
            res.end();
            return;
          }
          if (broadcaster.isDetached) {
            broadcaster.isDetached = false;
            broadcaster.detachedAt = 0;
            activeBackgroundFinishes = Math.max(0, activeBackgroundFinishes - 1);
            activeLiveStreamsCount++;
          }
          for (const hc of broadcaster.headerChunks) {
            try {
              res.write(hc);
            } catch (_) {}
          }
        }

        broadcaster.clients.add(res);

        req.on("close", () => {
          broadcaster.clients.delete(res);
          // Do NOT kill FFmpeg on slide switch: detach stream delivery and let it finish caching to disk
          if (broadcaster.clients.size === 0 && !broadcaster.cleanedUp && !broadcaster.isDetached) {
            broadcaster.isDetached = true;
            broadcaster.detachedAt = Date.now();
            activeLiveStreamsCount = Math.max(0, activeLiveStreamsCount - 1);
            activeBackgroundFinishes++;
          }
        });
      } catch (_) {
        try {
          res.writeHead(500);
          res.end();
        } catch (__) {}
      }
    });

    server.on("error", () => {});
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (addr && typeof addr === "object") {
        liveStreamPort = addr.port;
      }
    });
    server.unref?.();
    liveStreamServer = server;
  } catch (_) {}
  return liveStreamPort;
}

// Initialize loopback streamer eagerly in Electron main process so port is ready in 0ms
ensureLiveStreamServer();

/**
 * Get cached WebM or transcode to WebM with alpha
 */
async function resolvePlayableVideo(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return null;

  const needsTranscode = needsAlphaTranscode(filePath);
  if (!needsTranscode) {
    return {
      filePath,
      fileUrl: pathToFileURL(filePath).href,
      isTranscoded: false
    };
  }

  const stat = fs.statSync(filePath);
  const hash = computeVideoHash(filePath, stat);
  const cachedPath = path.join(CACHE_DIR, `${hash}.webm`);

  if (isCachedWebmValid(cachedPath)) {
    return {
      filePath: cachedPath,
      fileUrl: pathToFileURL(cachedPath).href,
      isTranscoded: true
    };
  }

  if (isHashFailed(hash, stat) || activeLiveBroadcasters.has(hash)) {
    return {
      filePath,
      fileUrl: pathToFileURL(filePath).href,
      isTranscoded: false
    };
  }

  if (inProgressTranscodes.has(hash)) {
    try {
      const resultPath = await inProgressTranscodes.get(hash);
      return {
        filePath: resultPath,
        fileUrl: pathToFileURL(resultPath).href,
        isTranscoded: true
      };
    } catch (_) {
      return {
        filePath,
        fileUrl: pathToFileURL(filePath).href,
        isTranscoded: false
      };
    }
  }

  const ffmpegBin = getFfmpegPath();
  if (!ffmpegBin) {
    return {
      filePath,
      fileUrl: pathToFileURL(filePath).href,
      isTranscoded: false
    };
  }

  const transcodePromise = new Promise((resolve, reject) => {
    const tempPath = path.join(
      CACHE_DIR,
      `${hash}_tmp_${process.pid}_${++tempStreamSeq}.webm`
    );
    const child = spawn(ffmpegBin, buildVp9AlphaArgs(filePath, tempPath, false), {
      windowsHide: true,
      stdio: ["ignore", "ignore", "ignore"]
    });
    activePrewarmChild = child;

    const guardTimer = setTimeout(() => {
      try {
        child.kill();
      } catch (_) {}
    }, LIVE_FINISH_TIMEOUT_MS);
    guardTimer.unref?.();

    child.on("error", (err) => {
      clearTimeout(guardTimer);
      if (activePrewarmChild === child) activePrewarmChild = null;
      safeUnlinkSync(tempPath);
      markHashFailed(hash, stat);
      reject(err);
    });

    child.on("close", (code) => {
      clearTimeout(guardTimer);
      if (activePrewarmChild === child) activePrewarmChild = null;
      if (code === 0 && !isDisposing && isCachedWebmValid(tempPath)) {
        if (safeRenameSync(tempPath, cachedPath)) {
          resolve(cachedPath);
          return;
        }
        if (isCachedWebmValid(cachedPath)) {
          safeUnlinkSync(tempPath);
          resolve(cachedPath);
          return;
        }
        resolve(tempPath);
      } else {
        safeUnlinkSync(tempPath);
        if (!isDisposing) markHashFailed(hash, stat);
        reject(new Error(`ffmpeg exited with code ${code}`));
      }
    });
  });

  inProgressTranscodes.set(hash, transcodePromise);

  try {
    const resultPath = await transcodePromise;
    return {
      filePath: resultPath,
      fileUrl: pathToFileURL(resultPath).href,
      isTranscoded: true
    };
  } catch (err) {
    console.warn("[VideoCache] Transcode failed, falling back to original:", err.message);
    return {
      filePath,
      fileUrl: pathToFileURL(filePath).href,
      isTranscoded: false
    };
  } finally {
    inProgressTranscodes.delete(hash);
  }
}

function drainPrewarmQueue() {
  if (
    isDisposing ||
    isRunningPrewarm ||
    activeLiveStreamsCount > 0 ||
    activeBackgroundFinishes > 0 ||
    prewarmQueue.length === 0
  ) {
    return;
  }
  const next = prewarmQueue.shift();
  if (!next) return;
  queuedHashes.delete(next.hash);

  if (
    isCachedWebmValid(next.cachedPath) ||
    activeLiveBroadcasters.has(next.hash) ||
    isHashFailed(next.hash, next.stat)
  ) {
    drainPrewarmQueue();
    return;
  }

  isRunningPrewarm = true;
  resolvePlayableVideo(next.filePath)
    .catch(() => {})
    .finally(() => {
      isRunningPrewarm = false;
      setTimeout(drainPrewarmQueue, 80);
    });
}

/**
 * Serialized 1-at-a-time background pre-warmer: never chokes CPU with 10 simultaneous ffmpeg spawns,
 * and yields whenever a live slide video stream or detached finish is active.
 */
function prewarmVideoAsync(filePath) {
  if (isDisposing || !filePath || !fs.existsSync(filePath)) return;
  if (!needsAlphaTranscode(filePath)) return;
  if (!isFfmpegAvailable()) return;

  try {
    const stat = fs.statSync(filePath);
    const hash = computeVideoHash(filePath, stat);
    const cachedPath = path.join(CACHE_DIR, `${hash}.webm`);
    if (
      isCachedWebmValid(cachedPath) ||
      queuedHashes.has(hash) ||
      inProgressTranscodes.has(hash) ||
      activeLiveBroadcasters.has(hash) ||
      isHashFailed(hash, stat)
    ) {
      return;
    }
    queuedHashes.add(hash);
    prewarmQueue.push({ filePath, hash, stat, cachedPath });
    drainPrewarmQueue();
  } catch (_) {}
}

/**
 * Synchronous resolver:
 * 1. Native video (.mp4 H.264 / .webm) -> direct fileUrl (0ms)
 * 2. Cached .webm -> direct cached fileUrl (0ms)
 * 3. Uncached .mov alpha -> instant live loopback WebM stream (~0.3s to first frame!) that finishes caching in background
 */
function resolvePlayableVideoSync(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return null;

  const needsTranscode = needsAlphaTranscode(filePath);
  if (!needsTranscode) {
    return {
      filePath,
      fileUrl: pathToFileURL(filePath).href,
      isTranscoded: false
    };
  }

  const stat = fs.statSync(filePath);
  const hash = computeVideoHash(filePath, stat);
  const cachedPath = path.join(CACHE_DIR, `${hash}.webm`);

  if (isCachedWebmValid(cachedPath)) {
    return {
      filePath: cachedPath,
      fileUrl: pathToFileURL(cachedPath).href,
      isTranscoded: true
    };
  }

  if (isHashFailed(hash, stat) || !isFfmpegAvailable()) {
    return {
      filePath,
      fileUrl: pathToFileURL(filePath).href,
      isTranscoded: false
    };
  }

  const port = ensureLiveStreamServer();
  if (port > 0) {
    const streamUrl = `http://127.0.0.1:${port}/live-alpha?file=${encodeURIComponent(filePath)}&h=${hash}`;
    return {
      filePath,
      fileUrl: streamUrl,
      isTranscoded: false,
      isPendingTranscode: true
    };
  }

  prewarmVideoAsync(filePath);

  return {
    filePath,
    fileUrl: pathToFileURL(filePath).href,
    isTranscoded: false,
    isPendingTranscode: true
  };
}

/**
 * Removes stale temp files and evicts oldest cached .webm files when CACHE_DIR exceeds maxBytes.
 * Skips active hashes and recently modified files so live playback is never interrupted.
 */
function pruneVideoCacheIfNeeded({
  cacheDir = CACHE_DIR,
  maxBytes = MAX_VIDEO_CACHE_BYTES,
  protectRecentMs = CACHE_PROTECT_RECENT_MS
} = {}) {
  try {
    if (!fs.existsSync(cacheDir)) return { removedFiles: 0, freedBytes: 0 };
    const now = Date.now();
    const entries = fs.readdirSync(cacheDir, { withFileTypes: true });
    const cachedFiles = [];
    let totalBytes = 0;
    let removedFiles = 0;
    let freedBytes = 0;

    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const name = entry.name;
      if (!name.toLowerCase().endsWith(".webm")) continue;
      const fullPath = path.join(cacheDir, name);
      let st;
      try {
        st = fs.statSync(fullPath);
      } catch (_) {
        continue;
      }

      const isTemp = /_(live|tmp|remux)(_|\.)/i.test(name);
      const hashPrefix = name.split(/[_ .]/)[0];
      const isActive =
        activeLiveBroadcasters.has(hashPrefix) ||
        inProgressTranscodes.has(hashPrefix) ||
        queuedHashes.has(hashPrefix);

      if (isTemp) {
        if (!isActive && now - st.mtimeMs > TEMP_FILE_STALE_MS) {
          safeUnlinkSync(fullPath);
          removedFiles++;
          freedBytes += st.size;
        }
        continue;
      }

      totalBytes += st.size;
      cachedFiles.push({
        fullPath,
        size: st.size,
        mtimeMs: st.mtimeMs,
        protected: isActive || now - st.mtimeMs < protectRecentMs
      });
    }

    if (totalBytes <= maxBytes) {
      return { removedFiles, freedBytes };
    }

    cachedFiles.sort((a, b) => a.mtimeMs - b.mtimeMs);
    for (const item of cachedFiles) {
      if (totalBytes <= maxBytes) break;
      if (item.protected) continue;
      safeUnlinkSync(item.fullPath);
      totalBytes -= item.size;
      removedFiles++;
      freedBytes += item.size;
    }

    return { removedFiles, freedBytes };
  } catch (_) {
    return { removedFiles: 0, freedBytes: 0 };
  }
}

/**
 * Terminates any active live/prewarm/remux ffmpeg processes and removes leftover temp files on app quit.
 */
function disposeVideoCache() {
  isDisposing = true;
  prewarmQueue.length = 0;
  queuedHashes.clear();

  for (const [, broadcaster] of activeLiveBroadcasters.entries()) {
    broadcaster.stopping = true;
    broadcaster.requeueOnAbort = false;
    if (broadcaster.safetyTimer) {
      clearTimeout(broadcaster.safetyTimer);
      broadcaster.safetyTimer = null;
    }
    try {
      broadcaster.child.kill();
    } catch (_) {}
    try {
      broadcaster.fileOut?.destroy?.();
    } catch (_) {}
    safeUnlinkSync(broadcaster.tempStreamPath);
  }
  activeLiveBroadcasters.clear();
  activeLiveStreamsCount = 0;
  activeBackgroundFinishes = 0;

  if (activePrewarmChild) {
    try {
      activePrewarmChild.kill();
    } catch (_) {}
    activePrewarmChild = null;
  }

  for (const child of activeRemuxChildren) {
    try {
      child.kill();
    } catch (_) {}
  }
  activeRemuxChildren.clear();

  if (liveStreamServer) {
    try {
      liveStreamServer.close();
    } catch (_) {}
    liveStreamServer = null;
    liveStreamPort = 0;
  }
}

// Schedule startup cache cleanup safely after initialization without slowing boot
const startupPruneTimer = setTimeout(() => {
  if (!isDisposing) pruneVideoCacheIfNeeded();
}, 1500);
startupPruneTimer.unref?.();

module.exports = {
  CACHE_DIR,
  MAX_VIDEO_CACHE_BYTES,
  isVideoExtension,
  needsAlphaTranscode,
  resolvePlayableVideo,
  resolvePlayableVideoSync,
  prewarmVideoAsync,
  pruneVideoCacheIfNeeded,
  disposeVideoCache
};
