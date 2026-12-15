import { describe, it, expect } from "vitest";
import { ANIMATION_CATEGORIES, ANIMATION_PRESETS, runLyricAnimation } from "../animationPresets.js";
import { importPresetsFromJsonString, getCustomAnimationPresets } from "../customPresetManager.js";

function createFakeUnit() {
  let recordedKeyframes = null;
  let recordedOpts = null;
  const allCalls = [];
  let cancelled = false;
  const classSet = new Set();
  const cssVars = {};

  const unit = {
    style: {
      setProperty(k, v) {
        cssVars[k] = v;
      },
      removeProperty(k) {
        delete cssVars[k];
      }
    },
    classList: {
      contains: (cls) => classSet.has(cls),
      add: (...cls) => cls.forEach((c) => classSet.add(c)),
      remove: (...cls) => cls.forEach((c) => classSet.delete(c))
    },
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
    getRecorded: () => ({ recordedKeyframes, recordedOpts, allCalls, cancelled, classSet, cssVars })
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
    expect(enterRec.recordedKeyframes.opacity).toEqual([0, 0.42, 0.84, 1]);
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
    expect(exitRec.recordedKeyframes.opacity).toEqual([1, 0.68, 0.28, 0]);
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

  it("runs multi-stop WAAPI keyframes in offset order with linear effect easing and per-segment easing", async () => {
    const unit = createFakeUnit();
    await runLyricAnimation({
      units: [unit],
      phase: "enter",
      preset: ANIMATION_PRESETS["vano-optical-blur"],
      durationSeconds: 0.9
    });

    const { recordedKeyframes, recordedOpts } = unit.getRecorded();
    expect(Array.isArray(recordedKeyframes)).toBe(true);
    expect(recordedOpts.easing).toBe("linear");
    expect(recordedOpts.duration).toBe(1800);
    expect(recordedKeyframes[0].easing).toBe("cubic-bezier(0.16, 1, 0.3, 1)");
    expect(recordedKeyframes[1].easing).toBe("cubic-bezier(0.42, 0, 0.58, 1)");
    expect(recordedKeyframes.map((k) => k.offset)).toEqual([0, 0.55, 0.82, 1]);
    expect(recordedKeyframes[0].opacity).toBe(0);
    expect(recordedKeyframes[1].opacity).toBe(1);
    expect(recordedKeyframes[1].filter).toBe("blur(3.5px)");
    expect(recordedKeyframes[3].filter).toBe("blur(0px)");
  });

  it("formats translateZ and dynamic perspective for 3D depth presets", async () => {
    const unit = createFakeUnit();
    await runLyricAnimation({
      units: [unit],
      phase: "enter",
      preset: ANIMATION_PRESETS["vano-3d-z-slam"],
      durationSeconds: 0.75
    });

    const { recordedKeyframes, recordedOpts } = unit.getRecorded();
    expect(Array.isArray(recordedKeyframes)).toBe(true);
    expect(recordedOpts.easing).toBe("linear");
    expect(recordedKeyframes[0].transform).toContain("perspective(760px)");
    expect(recordedKeyframes[0].transform).toContain("translate3d(0px, 0px, 340px)");
    expect(recordedKeyframes[1].transform).toContain("translate3d(0px, 0px, -22px)");
    expect(recordedKeyframes[2].transform).toContain("translate3d(0px, 0px, 0px)");
  });

  it("applies and cleans up CSS mask reveal properties for maskSpread presets", async () => {
    const unit = createFakeUnit();
    await runLyricAnimation({
      units: [unit],
      phase: "enter",
      preset: ANIMATION_PRESETS["vano-top-center-fade"],
      durationSeconds: 0.8
    });

    const { recordedKeyframes, classSet, cssVars } = unit.getRecorded();
    expect(Array.isArray(recordedKeyframes)).toBe(true);
    expect(recordedKeyframes[0]["--mask-spread"]).toBe("0%");
    expect(recordedKeyframes[recordedKeyframes.length - 1]["--mask-spread"]).toBe("220%");
    // Cleaned up after enter finalization
    expect(classSet.has("lyric-mask-top-center")).toBe(false);
    expect("--mask-spread" in cssVars).toBe(false);
  });

  it("clears inline clipPath after enter finishes on clipPath reveal presets so text stays visible", async () => {
    for (const id of [
      "vano-diagonal-slash",
      "vano-center-split"
    ]) {
      const unit = createFakeUnit();
      await runLyricAnimation({
        units: [unit],
        phase: "enter",
        preset: ANIMATION_PRESETS[id],
        durationSeconds: 0.6
      });
      expect(unit.style.clipPath, `${id} left stale clipPath after enter`).toBe("");
      expect(unit.style.opacity, `${id} did not finalize opacity to 1`).toBe("1");
    }
  });

  it("exposes the 20 curated VanoWorship Studio presets under the vanoworship category", () => {
    expect(ANIMATION_CATEGORIES.some((c) => c.id === "vanoworship")).toBe(true);
    const vanoPresets = Object.values(ANIMATION_PRESETS).filter((p) => p.category === "vanoworship");
    expect(vanoPresets.length).toBe(20);
    for (const p of vanoPresets) {
      expect(p.enter).toBeTruthy();
      expect(p.exit).toBeTruthy();
      expect(Array.isArray(p.enter.easing) && p.enter.easing.length).toBe(4);
      expect(Array.isArray(p.exit.easing) && p.exit.easing.length).toBe(4);
    }
  });

  it("preserves extraKeyframes, z, perspective, maskSpread, and staggerShare on JSON import", () => {
    const store = {};
    const prevWindow = globalThis.window;
    globalThis.window = {
      localStorage: {
        getItem: (k) => store[k] ?? null,
        setItem: (k, v) => {
          store[k] = v;
        }
      },
      dispatchEvent: () => {}
    };
    try {
      const payload = JSON.stringify({
        pack: "Test Vano Pack",
        animations: [
          {
            id: "test-vano-multi",
            name: "Test Multi",
            target: "per-line",
            staggerShare: 0.24,
            enter: {
              durationMs: 850,
              staggerMs: 60,
              easing: [0.16, 1, 0.3, 1],
              from: { opacity: 0, z: 240, perspective: 750, maskSpread: "0%" },
              extraKeyframes: [{ offset: 0.5, opacity: 1, z: -20 }],
              to: { opacity: 1, z: 0, perspective: 750, maskSpread: "170%" }
            },
            exit: {
              durationMs: 420,
              staggerMs: 30,
              easing: [0.42, 0, 0.85, 0.2],
              from: { opacity: 1, z: 0 },
              to: { opacity: 0, z: -200 }
            }
          }
        ]
      });

      const res = importPresetsFromJsonString(payload);
      expect(res.success).toBe(true);
      const saved = getCustomAnimationPresets()["test-vano-multi"];
      expect(saved).toBeTruthy();
      expect(saved.staggerShare).toBe(0.24);
      expect(saved.allowOpacityFade).toBe(true);
      expect(saved.enter.extraKeyframes).toEqual([{ offset: 0.5, opacity: 1, z: -20 }]);
      expect(saved.enter.from.z).toBe(240);
      expect(saved.enter.from.perspective).toBe(750);
      expect(saved.enter.from.maskSpread).toBe("0%");
    } finally {
      globalThis.window = prevWindow;
    }
  });
});
