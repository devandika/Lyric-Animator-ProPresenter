/**
 * Pure FIFO background render queue helpers for Motion Lyric Studio.
 * Deduplicates waiting jobs by (songId, slideId) without blocking the active job,
 * cancels cleanly by songId or globally, and guards song.json merges with specHash.
 */

const { computeSlideSpecHash } = require("./motionProjectStore.cjs");

function getJobKey(songId, slideId) {
  return `${String(songId || "")}::${String(slideId || "")}`;
}

function createRenderQueueState() {
  return {
    queue: [],
    activeJob: null,
    completedCount: 0,
    batchTotal: 0,
    seq: 0
  };
}

function enqueueRenderJobs(state, rawJobs = []) {
  const valid = Array.isArray(rawJobs)
    ? rawJobs.filter((j) => j && j.songId && j.slideId && j.slideSpec)
    : [];
  if (valid.length === 0) return { added: 0, replaced: 0, enqueuedJobs: [] };

  let added = 0;
  let replaced = 0;
  const enqueuedJobs = [];

  for (const raw of valid) {
    const key = getJobKey(raw.songId, raw.slideId);
    const job = {
      ...raw,
      jobId: `job-${Date.now()}-${++state.seq}`,
      key,
      percent: 0,
      enqueuedAt: Date.now()
    };

    const existingIdx = state.queue.findIndex((q) => q.key === key);
    if (existingIdx >= 0) {
      state.queue[existingIdx] = job;
      replaced++;
    } else {
      state.queue.push(job);
      state.batchTotal++;
      added++;
    }
    enqueuedJobs.push(job);
  }

  return { added, replaced, enqueuedJobs };
}

function takeNextRenderJob(state) {
  if (state.activeJob || state.queue.length === 0) return null;
  const next = state.queue.shift();
  state.activeJob = next;
  return next;
}

function completeActiveRenderJob(state, jobId) {
  if (!state.activeJob || state.activeJob.jobId !== jobId) return null;
  const done = state.activeJob;
  state.activeJob = null;
  state.completedCount++;
  if (!state.activeJob && state.queue.length === 0) {
    state.completedCount = 0;
    state.batchTotal = 0;
  }
  return done;
}

function cancelRenderJobs(state, songId = "") {
  const target = String(songId || "");
  let cancelActiveJobId = "";
  let removedCount = 0;

  if (!target) {
    removedCount = state.queue.length;
    state.queue = [];
    if (state.activeJob) {
      cancelActiveJobId = state.activeJob.jobId;
      state.activeJob = null;
    }
    state.completedCount = 0;
    state.batchTotal = 0;
    return { cancelActiveJobId, removedCount };
  }

  const prevLen = state.queue.length;
  state.queue = state.queue.filter((j) => j.songId !== target);
  removedCount = prevLen - state.queue.length;
  state.batchTotal = Math.max(
    state.completedCount + (state.activeJob ? 1 : 0) + state.queue.length,
    0
  );

  if (state.activeJob && state.activeJob.songId === target) {
    cancelActiveJobId = state.activeJob.jobId;
    state.activeJob = null;
  }
  if (!state.activeJob && state.queue.length === 0) {
    state.completedCount = 0;
    state.batchTotal = 0;
  }
  return { cancelActiveJobId, removedCount };
}

function getQueueSnapshot(state) {
  const active = state.activeJob
    ? {
        jobId: state.activeJob.jobId,
        songId: state.activeJob.songId,
        songTitle: state.activeJob.songTitle || "",
        slideId: state.activeJob.slideId,
        movFileBaseName: state.activeJob.movFileBaseName || state.activeJob.slideId,
        renderMov: Boolean(state.activeJob.renderMov),
        percent: Number(state.activeJob.percent) || 0,
        frame: Number(state.activeJob.frame) || 0,
        totalFrames: Number(state.activeJob.totalFrames) || 0
      }
    : null;
  return {
    active,
    queuedCount: state.queue.length,
    completedCount: state.completedCount,
    batchTotal: state.batchTotal,
    busy: Boolean(active) || state.queue.length > 0
  };
}

/**
 * Safely merges a finished background render result into the latest song.json on disk.
 * Never resurrects a deleted song, and marks status "stale" if the slide changed mid-render.
 */
function applyRenderResultToSong(latestSong, job, result) {
  if (!latestSong || !Array.isArray(latestSong.slides) || !result?.ok) {
    return { updated: false, song: latestSong || null, renderState: null };
  }
  const idx = latestSong.slides.findIndex((s) => s.slideId === job.slideId);
  if (idx < 0) {
    return { updated: false, song: latestSong, renderState: null };
  }
  const currentSlide = latestSong.slides[idx];
  const currentHash = computeSlideSpecHash(currentSlide);
  const renderedSpecHash = result.specHash || job.specHash || "";
  const hashMatches = !renderedSpecHash || currentHash === renderedSpecHash;

  const renderState = {
    status: hashMatches ? "rendered" : "stale",
    webmPath: result.webmPath || currentSlide.renderState?.webmPath || "",
    movPath: result.movPath || currentSlide.renderState?.movPath || "",
    renderedSpecHash,
    renderedAt: Date.now(),
    error: ""
  };

  const nextSlides = latestSong.slides.map((s, sIdx) =>
    sIdx === idx ? { ...s, renderState } : s
  );

  return {
    updated: true,
    song: { ...latestSong, slides: nextSlides },
    renderState
  };
}

module.exports = {
  createRenderQueueState,
  enqueueRenderJobs,
  takeNextRenderJob,
  completeActiveRenderJob,
  cancelRenderJobs,
  getQueueSnapshot,
  applyRenderResultToSong
};
