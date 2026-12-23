import { describe, it, expect } from "vitest";
import {
  buildIdentifyPayload,
  buildSingleOutputIdentifyPayload,
  findDuplicateDisplayConflicts,
  getOutputConnectionConfig,
  groupOutputsByConnection,
  resolveOutputDisplay,
  resolveOutputLookScreen,
  sanitizeOutputs
} from "../outputRouter.js";

describe("outputRouter (Multi-Output routing & connection pool)", () => {
  const primaryCfg = {
    proHost: "127.0.0.1",
    proPort: 50001,
    customWorkspaceDir: "D:\\ProPresenter"
  };

  const screensList = [
    { id: "\\\\.\\DISPLAY1", index: 0, label: "Layar 1 (1920x1080 @ 60Hz)", width: 1920, height: 1080, hz: 60, isPrimary: true, monitorName: "Laptop" },
    { id: "\\\\.\\DISPLAY2", index: 1, label: "Layar 2 (1920x1080 @ 60Hz)", width: 1920, height: 1080, hz: 60, isPrimary: false, monitorName: "Projector" },
    { id: "\\\\.\\DISPLAY3", index: 2, label: "Layar 3 (1280x720 @ 60Hz)", width: 1280, height: 720, hz: 60, isPrimary: false, monitorName: "Stream" }
  ];

  it("reuses 1 connection group for outputs sharing host:port and splits custom endpoints", () => {
    const outputs = sanitizeOutputs([
      { id: "out-1", name: "Main", enabled: true, connectionMode: "primary", displayIndex: 1 },
      { id: "out-2", name: "Stream", enabled: true, connectionMode: "primary", displayIndex: 2 },
      { id: "out-3", name: "PC 2", enabled: true, connectionMode: "custom", proHost: "192.168.1.99", proPort: 50002, displayIndex: 2 }
    ]);

    const groups = groupOutputsByConnection(outputs, primaryCfg, "out-1");
    expect(groups).toHaveLength(2);
    expect(groups[0].connKey).toBe("127.0.0.1:50001");
    expect(groups[0].outputs.map((o) => o.id)).toEqual(["out-1", "out-2"]);
    expect(groups[1].connKey).toBe("192.168.1.99:50002");
    expect(groups[1].outputs.map((o) => o.id)).toEqual(["out-3"]);
  });

  it("matches physical displays by Windows deviceName before falling back to index", () => {
    const reordered = [screensList[0], screensList[2], screensList[1]];
    const byStableId = resolveOutputDisplay(
      { displayId: "\\\\.\\DISPLAY2", displayIndex: 1 },
      reordered
    );
    expect(byStableId.index).toBe(2);
    expect(byStableId.screen.id).toBe("\\\\.\\DISPLAY2");

    const byFallback = resolveOutputDisplay(
      { displayId: "\\\\.\\DISPLAY99", displayIndex: 1 },
      reordered
    );
    expect(byFallback.index).toBe(1);
  });

  it("detects duplicate physical displays across enabled outputs only", () => {
    const outputs = sanitizeOutputs([
      { id: "a", name: "Output A", enabled: true, displayId: "\\\\.\\DISPLAY2", displayIndex: 1 },
      { id: "b", name: "Output B", enabled: true, displayId: "\\\\.\\DISPLAY2", displayIndex: 1 },
      { id: "c", name: "Output C", enabled: false, displayId: "\\\\.\\DISPLAY2", displayIndex: 1 }
    ]);
    const conflicts = findDuplicateDisplayConflicts(outputs, screensList);
    expect(conflicts.hasConflicts).toBe(true);
    expect(conflicts.duplicatesByOutputId.a).toEqual(["Output B"]);
    expect(conflicts.duplicatesByOutputId.b).toEqual(["Output A"]);
    expect(conflicts.duplicatesByOutputId.c).toBeUndefined();
  });

  it("resolves per-output ProPresenter Look override by Audience Screen UUID or index", () => {
    const meta = {
      audienceScreens: [
        { index: 0, uuid: "scr-main", name: "Main", width: 1920, height: 1080 },
        { index: 1, uuid: "scr-stream", name: "Livestream", width: 1280, height: 720 }
      ],
      lookScreens: [
        { id: { uuid: "scr-main", name: "Main" }, presentation: "theme-main", slide: true, media: true },
        { id: { uuid: "scr-stream", name: "Livestream" }, presentation: "theme-lower-third", slide: true, media: false }
      ]
    };

    const mainLook = resolveOutputLookScreen(meta, { proScreenUuid: "scr-main", proScreenIndex: 0 });
    expect(mainLook.themeSlideUuid).toBe("theme-main");
    expect(mainLook.lookScreen.media).toBe(true);

    const streamLook = resolveOutputLookScreen(meta, { proScreenUuid: "scr-stream", proScreenIndex: 1 });
    expect(streamLook.themeSlideUuid).toBe("theme-lower-third");
    expect(streamLook.lookScreen.media).toBe(false);
  });

  it("builds Identify overlay payload mapping output names to Windows physical displays", () => {
    const outputs = sanitizeOutputs([
      { id: "out-1", name: "Proyektor", enabled: true, displayId: "\\\\.\\DISPLAY2", displayIndex: 1 },
      { id: "out-2", name: "Livestream", enabled: true, displayId: "\\\\.\\DISPLAY3", displayIndex: 2 },
      { id: "out-3", name: "Nonaktif", enabled: false, displayId: "\\\\.\\DISPLAY1", displayIndex: 0 }
    ]);
    const payload = buildIdentifyPayload(screensList, outputs);
    expect(payload).toHaveLength(3);
    expect(payload[0].mappedOutputs).toEqual([]);
    expect(payload[1]).toMatchObject({ number: 2, width: 1920, height: 1080, mappedOutputs: ["Proyektor"] });
    expect(payload[2]).toMatchObject({ number: 3, width: 1280, height: 720, mappedOutputs: ["Livestream"] });
  });

  it("builds single-output Identify payload targeting only that output's monitor", () => {
    const out = sanitizeOutputs([
      { id: "out-stream", name: "Livestream", enabled: true, displayId: "\\\\.\\DISPLAY3", displayIndex: 2 }
    ])[0];
    const single = buildSingleOutputIdentifyPayload(out, screensList);
    expect(single).toHaveLength(1);
    expect(single[0]).toMatchObject({
      key: "out-stream",
      outputId: "out-stream",
      displayId: "\\\\.\\DISPLAY3",
      displayIndex: 2,
      width: 1280,
      height: 720,
      mappedOutputs: ["Livestream"]
    });
  });

  it("falls back to primary connection config when custom host is blank", () => {
    const cfg = getOutputConnectionConfig({ connectionMode: "custom", proHost: "", proPort: 50002 }, primaryCfg);
    expect(cfg.isCustom).toBe(false);
    expect(cfg.connKey).toBe("127.0.0.1:50001");
  });
});
