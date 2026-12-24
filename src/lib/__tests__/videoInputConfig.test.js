import { describe, it, expect } from "vitest";
import {
  DEFAULT_VIDEO_INPUT_CONFIG,
  formatVideoInputError,
  resolveVideoInputOpacityTransition,
  sanitizeVideoInputConfig
} from "../videoInputConfig.js";

describe("videoInputConfig", () => {
  it("sanitizes missing or malformed configs safely", () => {
    expect(sanitizeVideoInputConfig(null)).toEqual(DEFAULT_VIDEO_INPUT_CONFIG);
    expect(sanitizeVideoInputConfig({ deviceId: 123, label: "Foo" })).toEqual({
      deviceId: "",
      label: ""
    });
    expect(sanitizeVideoInputConfig({ deviceId: "  ", label: "USB Capture" })).toEqual({
      deviceId: "",
      label: ""
    });
    expect(
      sanitizeVideoInputConfig({ deviceId: " abc-123 ", label: " Switcher HDMI " })
    ).toEqual({
      deviceId: "abc-123",
      label: "Switcher HDMI"
    });
  });

  it("maps ProPresenter GlobalBackground transition to CSS opacity transition", () => {
    expect(resolveVideoInputOpacityTransition(null)).toBe(
      "opacity 500ms cubic-bezier(0.37, 0, 0.63, 1)"
    );
    expect(
      resolveVideoInputOpacityTransition({ type: "cut", durationSeconds: 0.5 })
    ).toBe("none");
    expect(
      resolveVideoInputOpacityTransition({ type: "dissolve", durationSeconds: 0 })
    ).toBe("none");
    expect(
      resolveVideoInputOpacityTransition({ type: "dissolve", durationSeconds: 0.75 })
    ).toBe("opacity 750ms cubic-bezier(0.37, 0, 0.63, 1)");
    expect(
      resolveVideoInputOpacityTransition({ type: "dissolve", durationSeconds: 99 })
    ).toBe("opacity 10000ms cubic-bezier(0.37, 0, 0.63, 1)");
  });

  it("formats capture card errors into actionable Indonesian messages", () => {
    expect(formatVideoInputError({ name: "NotReadableError" })).toContain(
      "dipakai aplikasi lain"
    );
    expect(formatVideoInputError({ name: "NotFoundError" })).toContain(
      "tidak ditemukan"
    );
    expect(formatVideoInputError({ name: "NotAllowedError" })).toContain(
      "ditolak"
    );
    expect(formatVideoInputError({ message: "Custom error" })).toBe("Custom error");
    expect(formatVideoInputError(null)).toBe("Gagal membuka capture card.");
  });
});
