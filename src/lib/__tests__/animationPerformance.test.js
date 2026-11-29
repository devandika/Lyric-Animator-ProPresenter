import { describe, it, expect } from "vitest";
import { ANIMATION_PRESETS, runLyricAnimation } from "../animationPresets.js";

function createFakeUnit() {
  let recordedKeyframes = null;
  let recordedOpts = null;
  const allCalls = [];
  let cancelled = false;

  const unit = {
    style: {},
    classList: { contains: () => false },
    contains: () => false,
    animate(keyframes, opts) {
      recordedKeyframes = keyframes;
      recordedOpts = opts;
      allCalls.push({ keyframes, opts });
      let resolveFinished;
      const finished = new Promise((resolve) => {
        resolveFinished = resolve;
      });
      const timer = setTimeout(() => resolveFinished(), Math.min(40, opts?.duration || 16));
      return {
        finished,
        cancel() {
          cancelled = true;
          clearTimeout(timer);
          resolveFinished();
        },
        finish() {
          clearTimeout(timer);
          resolveFinished();
        }
      };
    },
    getRecorded: () => ({ recordedKeyframes, recordedOpts, allCalls, cancelled })
  };
  return unit;
}

describe("Lyric Animation Performance & Responsiveness", () => {
  it("omits filter keyframes when preset has zero blur and clears willChange after enter", async () => {
    const unit = createFakeUnit();
    await runLyricAnimation({
      units: [unit],
      phase: "enter",
      preset: ANIMATION_PRESETS["smooth-fade-slide"],
      durationSeconds: 0.5
    });

    const { recordedKeyframes, cancelled } = unit.getRecorded();
    expect(recordedKeyframes).toBeTruthy();
    expect("filter" in recordedKeyframes).toBe(false);
    expect(unit.style.willChange).toBe("");
    expect(unit.style.filter).toBe("");
    expect(cancelled).toBe(true);
  });

  it("caps live exit duration and aborts in-flight animation immediately on abortSignal", async () => {
    const unit = createFakeUnit();
    const ac = new AbortController();

    let finished = false;
    const promise = runLyricAnimation({
      units: [unit],
      phase: "exit",
      preset: ANIMATION_PRESETS["cinematic-blur"],
      durationSeconds: 2.5,
      fastExit: true,
      abortSignal: ac.signal,
      onFinished: () => {
        finished = true;
      }
    });

    const { recordedOpts } = unit.getRecorded();
    // fastExit caps exit at 220ms even when durationSeconds is 2.5s
    expect(recordedOpts.duration).toBeLessThanOrEqual(220);

    ac.abort();
    await promise;
    expect(finished).toBe(true);
  });

  it("applies subtle lead/tail opacity micro-fade instead of 1ms instant snap on smooth presets", async () => {
    const enterUnit = createFakeUnit();
    await runLyricAnimation({
      units: [enterUnit],
      phase: "enter",
      preset: ANIMATION_PRESETS["cinematic-blur"],
      durationSeconds: 0.6
    });
    const enterRec = enterUnit.getRecorded();
    expect(enterRec.allCalls.some((c) => c.opts?.easing === "steps(1, end)")).toBe(false);
    expect(enterRec.recordedKeyframes.opacity).toEqual([0, 0.88, 1]);
    expect(enterUnit.style.opacity).toBe("1");

    const exitUnit = createFakeUnit();
    await runLyricAnimation({
      units: [exitUnit],
      phase: "exit",
      preset: ANIMATION_PRESETS["smooth-fade-slide"],
      durationSeconds: 0.6
    });
    const exitRec = exitUnit.getRecorded();
    expect(exitRec.allCalls.some((c) => c.opts?.easing === "steps(1, end)")).toBe(false);
    expect(exitRec.recordedKeyframes.opacity).toEqual([1, 0.82, 0]);
  });

  it("preserves crisp stepped cuts on intentional discrete presets and avoids braking exit curves", async () => {
    const typeUnit = createFakeUnit();
    await runLyricAnimation({
      units: [typeUnit],
      phase: "enter",
      preset: ANIMATION_PRESETS["typewriter"],
      durationSeconds: 0.5
    });
    const typeRec = typeUnit.getRecorded();
    expect(typeRec.allCalls.some((c) => c.opts?.easing === "steps(1, end)")).toBe(true);

    for (const preset of Object.values(ANIMATION_PRESETS)) {
      if (preset.exit?.stepped || preset.customRenderer === "enchanted-flicker") continue;
      const [x1, , x2, y2] = preset.exit.easing;
      // Ensure no smooth preset decelerates/brakes to a stop at the end of exit
      const brakesAtEnd = x2 < 0.75 && y2 >= 0.9;
      expect(brakesAtEnd, `Preset ${preset.id} exit easing [${x1}, ..., ${x2}, ${y2}] brakes at end`).toBe(false);
    }
  });

  it("finalizes has-line-bg pill opacity to 1 after enter completes", async () => {
    const unit = createFakeUnit();
    const fakePill = createFakeUnit();
    fakePill.style.opacity = "0";
    fakePill.classList = { contains: (cls) => cls === "has-line-bg" };
    const fakeContainer = {
      dataset: {},
      querySelectorAll(sel) {
        if (sel === ".lyric-line-pill.has-line-bg") return [fakePill];
        return [];
      }
    };

    await runLyricAnimation({
      container: fakeContainer,
      units: [unit],
      phase: "enter",
      preset: ANIMATION_PRESETS["smooth-fade-slide"],
      durationSeconds: 0.5
    });

    expect(fakePill.style.opacity).toBe("1");
  });

  it("matches normal exit duration 1:1 with durationSeconds while keeping fastExit capped", async () => {
    const unit = createFakeUnit();
    await runLyricAnimation({
      units: [unit],
      phase: "exit",
      preset: ANIMATION_PRESETS["cinematic-blur"],
      durationSeconds: 1.5,
      fastExit: false
    });

    const { recordedOpts } = unit.getRecorded();
    expect(recordedOpts.duration).toBe(1500);
  });
});
