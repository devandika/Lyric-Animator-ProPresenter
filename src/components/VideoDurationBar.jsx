/**
 * Static, read-only video duration indicator rendered beneath the Live Program preview.
 * Mirrors ProPresenter's idle (flat grey bar) and active (filename, filled bar + white
 * vertical playhead, elapsed MM:SS left, negative remaining -MM:SS right) appearance.
 */
export function VideoDurationBar({ playback = null }) {
  const isActive = Boolean(playback);
  const pct = isActive && playback.hasKnownDuration
    ? Math.max(0, Math.min(100, playback.progress * 100))
    : 0;
  const showPlayhead = isActive && playback.hasKnownDuration;

  return (
    <section
      className={`video-duration-bar ${isActive ? "active" : "idle"}`}
      aria-label="Durasi video aktif"
    >
      <div
        className="video-duration-title"
        title={isActive ? playback.name : undefined}
      >
        {isActive ? playback.name : ""}
      </div>

      <div
        className="video-duration-track-wrap"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={showPlayhead ? Math.round(pct) : undefined}
        aria-label={isActive ? `Progres video ${playback.name}` : "Tidak ada video diputar"}
      >
        <div className="video-duration-track">
          {showPlayhead && (
            <div
              className="video-duration-fill"
              style={{ width: `${pct.toFixed(2)}%` }}
            />
          )}
        </div>
        {showPlayhead && (
          <div
            className="video-duration-head"
            style={{ left: `clamp(2px, ${pct.toFixed(2)}%, calc(100% - 2px))` }}
            aria-hidden="true"
          />
        )}
      </div>

      <div className="video-duration-times">
        <span className="video-duration-elapsed">
          {isActive ? playback.elapsedText : ""}
        </span>
        <span className="video-duration-remaining">
          {isActive ? playback.remainingText : ""}
        </span>
      </div>
    </section>
  );
}
