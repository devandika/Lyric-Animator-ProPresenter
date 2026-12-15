/**
 * Local Audio BPM Detector + Local Whisper Service (100% offline).
 * - Converts audio (MP3/WAV/M4A) to 16kHz mono PCM via ffmpeg-static.
 * - Detects musical BPM from energy onset autocorrelation (zero external dependencies).
 * - Supports local whisper.cpp binary (whisper-cli.exe / main.exe) + GGML model if installed,
 *   and offers 1-click download of ggml-base.bin (~142 MB) into userData/motion-studio/whisper/.
 */

const fs = require("fs");
const path = require("path");
const https = require("https");
const { pathToFileURL } = require("url");
const { spawn } = require("child_process");
const { resolveFfmpegPath } = require("./motionRenderer.cjs");

function extractMonoPcm16k(audioPath) {
  return new Promise((resolve, reject) => {
    const ffmpegPath = resolveFfmpegPath();
    const proc = spawn(
      ffmpegPath,
      ["-i", audioPath, "-vn", "-ac", "1", "-ar", "16000", "-f", "s16le", "pipe:1"],
      { stdio: ["ignore", "pipe", "pipe"], windowsHide: true }
    );
    const chunks = [];
    let stderrTail = "";
    proc.stdout.on("data", (c) => chunks.push(c));
    proc.stderr.on("data", (d) => {
      stderrTail = (stderrTail + d.toString("utf8")).slice(-600);
    });
    proc.on("error", reject);
    proc.on("close", (code) => {
      if (code === 0 && chunks.length > 0) {
        resolve(Buffer.concat(chunks));
      } else if (code === 0) {
        reject(new Error("File tidak memiliki track audio yang dapat dibaca."));
      } else {
        reject(new Error(`Gagal membaca audio (ffmpeg code ${code}): ${stderrTail.slice(-180)}`));
      }
    });
  });
}

function extractVocalWav16k(audioPath, outWavPath) {
  return new Promise((resolve, reject) => {
    const ffmpegPath = resolveFfmpegPath();
    const proc = spawn(
      ffmpegPath,
      [
        "-y",
        "-i", audioPath,
        "-vn",
        "-ac", "1",
        "-ar", "16000",
        "-af", "highpass=f=170,lowpass=f=3800,dynaudnorm=f=150:g=15",
        "-c:a", "pcm_s16le",
        outWavPath
      ],
      { stdio: ["ignore", "ignore", "pipe"], windowsHide: true }
    );
    let stderrTail = "";
    proc.stderr.on("data", (d) => {
      stderrTail = (stderrTail + d.toString("utf8")).slice(-400);
    });
    proc.on("error", reject);
    proc.on("close", (code) => {
      if (code === 0 && fs.existsSync(outWavPath)) {
        resolve(outWavPath);
      } else {
        reject(new Error(`Gagal memfilter vokal (ffmpeg code ${code}): ${stderrTail.slice(-160)}`));
      }
    });
  });
}

/**
 * Reconstructs whole words from whisper.cpp `-ojf` JSON output.
 * Properly merges BPE subword continuation tokens (e.g. [" Ber", "gem", "a"] -> "Bergema")
 * and falls back to segment-level interpolation if token timestamps are absent.
 */
function extractWordsFromWhisperJson(parsed) {
  const words = [];
  const segments = Array.isArray(parsed?.transcription) ? parsed.transcription : [];

  const isNonSpeechToken = (txt) => {
    const trimmed = String(txt || "").trim();
    if (!trimmed) return true;
    if (/^\[.*\]$/.test(trimmed) || /^\(.*\)$/.test(trimmed) || /^♪+$/.test(trimmed)) return true;
    if (/^[^\p{L}\p{N}]+$/u.test(trimmed)) return true;
    return false;
  };

  for (const seg of segments) {
    const segStartMs = Number(seg?.offsets?.from ?? 0);
    const segEndMs = Number(seg?.offsets?.to ?? segStartMs + 500);
    const segWords = [];
    const tokens = Array.isArray(seg?.tokens) ? seg.tokens : [];

    let cur = null;
    const flushCur = () => {
      if (!cur) return;
      const cleaned = cur.text.trim().replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
      if (cleaned && !isNonSpeechToken(cleaned)) {
        segWords.push({
          word: cleaned,
          start: Number((cur.startMs / 1000).toFixed(2)),
          end: Number((Math.max(cur.startMs + 80, cur.endMs) / 1000).toFixed(2))
        });
      }
      cur = null;
    };

    for (const tok of tokens) {
      const raw = String(tok?.text || "");
      const trimmed = raw.trim();
      if (!trimmed || trimmed.startsWith("[") || trimmed.startsWith("<|")) {
        flushCur();
        continue;
      }
      // Skip pure punctuation tokens
      if (/^[^\p{L}\p{N}]+$/u.test(trimmed)) {
        flushCur();
        continue;
      }
      const startMs = Number(tok?.offsets?.from ?? segStartMs);
      const endMs = Number(tok?.offsets?.to ?? startMs + 200);
      const startsNewWord = /^\s/.test(raw) || !cur;

      if (startsNewWord) {
        flushCur();
        // If a single token contains multiple space-separated words, split evenly
        const parts = trimmed.split(/\s+/).filter(Boolean);
        if (parts.length > 1) {
          const span = Math.max(120, endMs - startMs);
          const step = span / parts.length;
          parts.forEach((p, idx) => {
            const pStart = startMs + idx * step;
            cur = { text: p, startMs: pStart, endMs: pStart + step };
            if (idx < parts.length - 1) flushCur();
          });
        } else {
          cur = { text: trimmed, startMs, endMs };
        }
      } else {
        // BPE subword continuation (no leading space) -> merge into current word
        cur.text += trimmed;
        cur.endMs = Math.max(cur.endMs, endMs);
      }
    }
    flushCur();

    if (segWords.length > 0) {
      words.push(...segWords);
    } else if (seg?.text) {
      // Fallback: distribute segment text words evenly across segment timestamps
      const rawSegText = String(seg.text)
        .replace(/\[[^\]]*\]/g, " ")
        .replace(/\([^)]*\)/g, " ")
        .trim();
      const parts = rawSegText
        .split(/\s+/)
        .map((p) => p.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))
        .filter((p) => p && !isNonSpeechToken(p));
      if (parts.length > 0) {
        const span = Math.max(200, segEndMs - segStartMs);
        const step = span / parts.length;
        parts.forEach((p, idx) => {
          const pStart = segStartMs + idx * step;
          const pEnd = pStart + step;
          words.push({
            word: p,
            start: Number((pStart / 1000).toFixed(2)),
            end: Number((pEnd / 1000).toFixed(2))
          });
        });
      }
    }
  }

  return words;
}

function writeWavFromPcm16k(pcmBuf, outWavPath) {
  const header = Buffer.alloc(44);
  const dataLen = pcmBuf.length;
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + dataLen, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(16000, 24); // sample rate
  header.writeUInt32LE(32000, 28); // byte rate
  header.writeUInt16LE(2, 32); // block align
  header.writeUInt16LE(16, 34); // bits per sample
  header.write("data", 36);
  header.writeUInt32LE(dataLen, 40);
  fs.writeFileSync(outWavPath, Buffer.concat([header, pcmBuf]));
}

/**
 * Pure-JS Onset Energy Autocorrelation BPM Detector (60–165 BPM).
 */
function detectBpmFromPcm16k(pcmBuf) {
  const sampleRate = 16000;
  const totalSamples = Math.floor(pcmBuf.length / 2);
  const durationSec = totalSamples / sampleRate;
  if (totalSamples < sampleRate * 3) {
    return { bpm: 80, durationSec, onsets: [] };
  }

  const hopSize = 512; // ~31.25 frames/sec
  const frameRate = sampleRate / hopSize;
  const numFrames = Math.floor(totalSamples / hopSize);
  const energies = new Float32Array(numFrames);

  for (let f = 0; f < numFrames; f++) {
    let sum = 0;
    const base = f * hopSize;
    for (let i = 0; i < hopSize; i++) {
      const sample = pcmBuf.readInt16LE((base + i) * 2) / 32768;
      sum += sample * sample;
    }
    energies[f] = Math.sqrt(sum / hopSize);
  }

  // Positive energy flux (onset strength)
  const flux = new Float32Array(numFrames);
  let meanFlux = 0;
  for (let f = 1; f < numFrames; f++) {
    const diff = energies[f] - energies[f - 1];
    flux[f] = diff > 0 ? diff : 0;
    meanFlux += flux[f];
  }
  meanFlux /= Math.max(1, numFrames);

  // Extract strong onset timestamps (for rhythmic word pacing fallback)
  const onsets = [];
  const threshold = meanFlux * 1.9;
  let lastOnsetSec = -1;
  for (let f = 1; f < numFrames; f++) {
    if (flux[f] > threshold) {
      const sec = f / frameRate;
      if (sec - lastOnsetSec >= 0.22) {
        onsets.push(Number(sec.toFixed(2)));
        lastOnsetSec = sec;
      }
    }
  }

  // Autocorrelation across BPM range 62..164
  let bestBpm = 80;
  let bestScore = -1;
  for (let bpm = 62; bpm <= 164; bpm++) {
    const lag = Math.round((60 / bpm) * frameRate);
    if (lag <= 1 || lag >= numFrames) continue;
    let corr = 0;
    const limit = Math.min(numFrames - lag, Math.floor(frameRate * 45));
    for (let i = 0; i < limit; i++) {
      corr += flux[i] * flux[i + lag];
    }
    if (corr > bestScore) {
      bestScore = corr;
      bestBpm = bpm;
    }
  }

  return {
    bpm: bestBpm,
    durationSec: Number(durationSec.toFixed(2)),
    onsets
  };
}

function createWhisperService(motionRootDir) {
  const whisperDir = path.join(motionRootDir, "whisper");
  const activeProcs = new Set();
  let activeDownloadPromise = null;

  const bundledDirs = [
    process.resourcesPath ? path.join(process.resourcesPath, "whisper-bin") : "",
    path.join(__dirname, "whisper-bin"),
    whisperDir
  ].filter(Boolean);

  function findFirstExisting(fileNames) {
    for (const dir of bundledDirs) {
      for (const name of fileNames) {
        const candidate = path.join(dir, name);
        if (fs.existsSync(candidate)) return candidate;
      }
    }
    return "";
  }

  function getStatus() {
    fs.mkdirSync(whisperDir, { recursive: true });
    const binCandidates =
      process.platform === "win32"
        ? ["whisper-cli.exe", "main.exe"]
        : ["whisper-cli", "main"];
    const binPath = findFirstExisting(binCandidates);
    const modelPath = findFirstExisting(["ggml-base-q5_1.bin", "ggml-base.bin", "ggml-small-q5_1.bin"]);
    return {
      whisperDir,
      hasBinary: Boolean(binPath),
      binPath,
      hasModel: Boolean(modelPath),
      modelPath,
      readyForFullWhisper: Boolean(binPath && modelPath)
    };
  }

  function downloadBaseModel(onProgress) {
    if (activeDownloadPromise) return activeDownloadPromise;
    fs.mkdirSync(whisperDir, { recursive: true });
    const modelPath = path.join(whisperDir, "ggml-base-q5_1.bin");
    const url = "https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base-q5_1.bin";
    const tmpPath = `${modelPath}.download`;

    const cleanupTmp = () => {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch (_) {}
    };

    activeDownloadPromise = new Promise((resolve, reject) => {
      let settled = false;
      const fail = (err) => {
        if (settled) return;
        settled = true;
        cleanupTmp();
        reject(err);
      };

      function fetchUrl(targetUrl, redirects = 0) {
        if (redirects > 5) return fail(new Error("Terlalu banyak redirect saat mengunduh model Whisper."));
        const req = https.get(targetUrl, (res) => {
          if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
            res.resume();
            return fetchUrl(res.headers.location, redirects + 1);
          }
          if (res.statusCode !== 200) {
            res.resume();
            return fail(new Error(`HTTP ${res.statusCode} saat download model Whisper`));
          }
          const totalBytes = Number(res.headers["content-length"] || 0);
          let received = 0;
          const out = fs.createWriteStream(tmpPath);
          res.on("data", (chunk) => {
            received += chunk.length;
            if (onProgress && totalBytes > 0) {
              onProgress({
                received,
                totalBytes,
                percent: Math.round((received / totalBytes) * 100)
              });
            }
          });
          res.on("error", (err) => {
            try { out.destroy(); } catch (_) {}
            fail(err);
          });
          out.on("error", (err) => {
            try { res.destroy(); } catch (_) {}
            fail(err);
          });
          res.pipe(out);
          out.on("finish", () => {
            out.close((closeErr) => {
              if (closeErr) return fail(closeErr);
              if (totalBytes > 0 && received < totalBytes) {
                return fail(new Error("Download model Whisper terputus sebelum selesai."));
              }
              try {
                fs.renameSync(tmpPath, modelPath);
                if (!settled) {
                  settled = true;
                  resolve({ ok: true, modelPath });
                }
              } catch (renameErr) {
                fail(renameErr);
              }
            });
          });
        });
        req.setTimeout(30000, () => {
          req.destroy(new Error("Koneksi timeout saat mengunduh model Whisper."));
        });
        req.on("error", fail);
      }
      fetchUrl(url);
    }).finally(() => {
      activeDownloadPromise = null;
    });

    return activeDownloadPromise;
  }

  async function runWhisperCli(
    wavPath,
    binPath,
    modelPath,
    { language = "auto", timeoutMs = 180000, prompt = "", onProgress = null } = {}
  ) {
    return new Promise((resolve, reject) => {
      const jsonOutPrefix = wavPath.replace(/\.wav$/i, "");
      const outJson = `${jsonOutPrefix}.json`;
      const cliArgs = [
        "-m", modelPath,
        "-f", wavPath,
        "-l", language || "id",
        "-sow",
        "-ojf",
        "-pp",
        "-of", jsonOutPrefix
      ];
      const cleanPrompt = String(prompt || "").replace(/\s+/g, " ").trim().slice(0, 220);
      if (cleanPrompt) {
        cliArgs.push("--prompt", cleanPrompt);
      }
      const proc = spawn(
        binPath,
        cliArgs,
        {
          cwd: path.dirname(binPath),
          stdio: ["ignore", "pipe", "pipe"],
          windowsHide: true
        }
      );
      activeProcs.add(proc);

      let settled = false;
      let stderr = "";
      let lastReportedPct = -1;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          try { proc.kill("SIGKILL"); } catch (_) {}
          try { if (fs.existsSync(outJson)) fs.unlinkSync(outJson); } catch (_) {}
          reject(new Error("Proses Whisper melebihi batas waktu (3 menit)."));
        }
      }, timeoutMs);

      const finish = (err, data) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        activeProcs.delete(proc);
        if (err) {
          try { if (fs.existsSync(outJson)) fs.unlinkSync(outJson); } catch (_) {}
          reject(err);
        } else {
          resolve(data);
        }
      };

      proc.stderr.on("data", (d) => {
        const textChunk = d.toString("utf8");
        stderr = (stderr + textChunk).slice(-1000);
        if (typeof onProgress === "function") {
          const matches = [...textChunk.matchAll(/progress\s*=\s*(\d+)%/gi)];
          if (matches.length > 0) {
            const rawPct = Math.max(0, Math.min(100, Number(matches[matches.length - 1][1])));
            if (rawPct !== lastReportedPct) {
              lastReportedPct = rawPct;
              const mappedPct = Math.min(96, 30 + Math.round(rawPct * 0.66));
              onProgress({
                phase: "whisper",
                percent: mappedPct,
                label: "Whisper menganalisis lirik..."
              });
            }
          }
        }
      });
      proc.on("error", (err) => finish(err));
      proc.on("close", (code) => {
        if (code === 0 && fs.existsSync(outJson)) {
          try {
            const parsed = JSON.parse(fs.readFileSync(outJson, "utf8"));
            try { fs.unlinkSync(outJson); } catch (_) {}
            const words = extractWordsFromWhisperJson(parsed);
            finish(null, words);
          } catch (err) {
            finish(err);
          }
        } else {
          finish(new Error(`whisper-cli exited ${code}: ${stderr.slice(-200)}`));
        }
      });
    });
  }

  /**
   * Analyzes an audio sample:
   * - Always returns accurate BPM + audio duration + rhythmic onsets.
   * - If local whisper-cli + GGML model are available, also returns word-level timestamps!
   * - If Whisper fails (missing VC++ runtime, old CPU, timeout), gracefully falls back to bpm-onset.
   */
  async function analyzeAudioFile(audioPath, options = {}) {
    if (!audioPath || !fs.existsSync(audioPath)) {
      return { ok: false, error: "File audio tidak ditemukan." };
    }
    const emit = (phase, percent, label) => {
      try {
        options.onProgress?.({ phase, percent, label });
      } catch (_) {}
    };
    try {
      emit("extract", 10, "Mengekstrak audio lagu...");
      const pcm = await extractMonoPcm16k(audioPath);
      emit("bpm", 24, "Mendeteksi tempo BPM & ketukan...");
      const { bpm, durationSec, onsets } = detectBpmFromPcm16k(pcm);
      const status = getStatus();
      let whisperWords = [];
      let mode = "bpm-onset";
      let whisperWarning = "";

      if (status.readyForFullWhisper) {
        emit("whisper", 30, "Memisahkan pita vokal & menjalankan Whisper...");
        const tmpWav = path.join(whisperDir, `tmp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.wav`);
        try {
          // Vocal-boosted 16kHz WAV for singing recognition (falls back to raw PCM if filter fails)
          try {
            await extractVocalWav16k(audioPath, tmpWav);
          } catch (_) {
            writeWavFromPcm16k(pcm, tmpWav);
          }
          whisperWords = await runWhisperCli(tmpWav, status.binPath, status.modelPath, options);
          if (whisperWords.length > 0) {
            mode = "whisper-local";
          }
        } catch (whisperErr) {
          whisperWarning = whisperErr?.message || "Whisper tidak dapat dijalankan di perangkat ini.";
        } finally {
          if (fs.existsSync(tmpWav)) {
            try { fs.unlinkSync(tmpWav); } catch (_) {}
          }
        }
      }

      emit("done", 100, "Analisis lagu selesai!");
      return {
        ok: true,
        mode,
        bpm,
        durationSec,
        audioPath,
        audioUrl: pathToFileURL(audioPath).href,
        onsetCount: onsets.length,
        onsets,
        whisperWords,
        whisperWarning,
        whisperStatus: status
      };
    } catch (err) {
      return { ok: false, error: err?.message || String(err) };
    }
  }

  function killAllProcesses() {
    for (const proc of activeProcs) {
      try {
        proc.kill("SIGKILL");
      } catch (_) {}
    }
    activeProcs.clear();
  }

  return {
    getStatus,
    downloadBaseModel,
    analyzeAudioFile,
    killAllProcesses
  };
}

module.exports = {
  createWhisperService,
  detectBpmFromPcm16k,
  extractWordsFromWhisperJson
};
