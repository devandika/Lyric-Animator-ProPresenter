export const DEFAULT_OUTPUT_ID = "output-default";

export function normalizeUuid(val) {
  return String(val || "").trim().toLowerCase();
}

export function normalizePort(val, fallback = 50001) {
  const num = Number(val);
  if (!Number.isInteger(num) || num < 1 || num > 65535) return fallback;
  return num;
}

export function createDefaultOutput(overrides = {}) {
  return {
    id: DEFAULT_OUTPUT_ID,
    name: "Output Utama",
    enabled: true,
    displayId: "",
    displayIndex: 1,
    connectionMode: "primary", // "primary" | "custom"
    proHost: "",
    proPort: 50001,
    customWorkspaceDir: "",
    proScreenUuid: "",
    proScreenIndex: -1,
    ...overrides
  };
}

export function sanitizeOutputs(rawOutputs, fallbackScreenIndex = -1) {
  const fallbackIdx =
    typeof fallbackScreenIndex === "number" && Number.isInteger(fallbackScreenIndex) && fallbackScreenIndex >= -1
      ? fallbackScreenIndex
      : -1;

  if (!Array.isArray(rawOutputs) || rawOutputs.length === 0) {
    return [createDefaultOutput({ proScreenIndex: fallbackIdx })];
  }

  const seenIds = new Set();
  const result = [];

  for (let i = 0; i < rawOutputs.length; i++) {
    const item = rawOutputs[i];
    if (!item || typeof item !== "object") continue;

    let id = typeof item.id === "string" && item.id.trim() ? item.id.trim() : `output-${i + 1}`;
    while (seenIds.has(id)) {
      id = `${id}-${i + 1}`;
    }
    seenIds.add(id);

    const name =
      typeof item.name === "string" && item.name.trim()
        ? item.name.trim()
        : i === 0
        ? "Output Utama"
        : `Output ${i + 1}`;
    const displayId =
      item.displayId !== undefined && item.displayId !== null ? String(item.displayId).trim() : "";
    const displayIndexRaw = Number(item.displayIndex);
    const displayIndex =
      Number.isInteger(displayIndexRaw) && displayIndexRaw >= 0 ? displayIndexRaw : i === 0 ? 1 : i;
    const connectionMode = item.connectionMode === "custom" ? "custom" : "primary";
    const proHost = typeof item.proHost === "string" ? item.proHost.trim() : "";
    const proPort = normalizePort(item.proPort, 50001);
    const customWorkspaceDir =
      typeof item.customWorkspaceDir === "string" ? item.customWorkspaceDir.trim() : "";
    const proScreenUuid = normalizeUuid(item.proScreenUuid);
    const screenIdxRaw = Number(item.proScreenIndex);
    const proScreenIndex =
      Number.isInteger(screenIdxRaw) && screenIdxRaw >= -1 ? screenIdxRaw : -1;

    result.push({
      id,
      name,
      enabled: item.enabled !== false,
      displayId,
      displayIndex,
      connectionMode,
      proHost,
      proPort,
      customWorkspaceDir,
      proScreenUuid,
      proScreenIndex
    });
  }

  if (result.length === 0) {
    return [createDefaultOutput({ proScreenIndex: fallbackIdx })];
  }
  return result;
}

export function getOutputConnectionConfig(output, primaryConfig = {}) {
  const primaryHost = String(primaryConfig?.proHost || "127.0.0.1").trim() || "127.0.0.1";
  const primaryPort = normalizePort(primaryConfig?.proPort, 50001);
  const primaryWorkspace = String(primaryConfig?.customWorkspaceDir || "").trim();

  const useCustom = output?.connectionMode === "custom" && Boolean(String(output?.proHost || "").trim());
  const host = useCustom ? String(output.proHost).trim() : primaryHost;
  const port = useCustom ? normalizePort(output.proPort, primaryPort) : primaryPort;
  const customWorkspaceDir = useCustom
    ? String(output.customWorkspaceDir || "").trim()
    : primaryWorkspace;

  return {
    host,
    port,
    customWorkspaceDir,
    isCustom: useCustom,
    connKey: `${host.toLowerCase()}:${port}`
  };
}

/**
 * Groups outputs sharing the same ProPresenter host:port so each endpoint uses exactly 1 connector.
 */
export function groupOutputsByConnection(outputs, primaryConfig = {}, primaryPreviewOutputId = "") {
  const map = new Map();
  const safeOutputs = Array.isArray(outputs) ? outputs : [];

  for (const out of safeOutputs) {
    if (!out) continue;
    const isPreview = out.id === primaryPreviewOutputId;
    if (!out.enabled && !isPreview) continue;

    const conn = getOutputConnectionConfig(out, primaryConfig);
    if (!map.has(conn.connKey)) {
      map.set(conn.connKey, {
        ...conn,
        outputs: []
      });
    }
    map.get(conn.connKey).outputs.push(out);
  }

  // Always guarantee the primary configured connection exists even if every output is disabled
  const primaryHost = String(primaryConfig?.proHost || "127.0.0.1").trim() || "127.0.0.1";
  const primaryPort = normalizePort(primaryConfig?.proPort, 50001);
  const primaryKey = `${primaryHost.toLowerCase()}:${primaryPort}`;
  if (!map.has(primaryKey)) {
    map.set(primaryKey, {
      host: primaryHost,
      port: primaryPort,
      customWorkspaceDir: String(primaryConfig?.customWorkspaceDir || "").trim(),
      isCustom: false,
      connKey: primaryKey,
      outputs: []
    });
  }

  return Array.from(map.values());
}

/**
 * Resolves a physical display from Windows deviceName (stable across HDMI reorder) with index fallback.
 */
export function resolveOutputDisplay(output, screensList = []) {
  if (!Array.isArray(screensList) || screensList.length === 0) {
    return {
      index: Math.max(0, Number(output?.displayIndex) || 0),
      screen: null
    };
  }

  const targetId = String(output?.displayId || "").trim();
  if (targetId) {
    const byId = screensList.findIndex((s) => String(s?.id ?? "") === targetId);
    if (byId >= 0) {
      return { index: byId, screen: screensList[byId] };
    }
  }

  const fallbackIdx = Number(output?.displayIndex);
  if (Number.isInteger(fallbackIdx) && fallbackIdx >= 0 && fallbackIdx < screensList.length) {
    return { index: fallbackIdx, screen: screensList[fallbackIdx] };
  }

  const safeIdx = screensList.length > 1 ? 1 : 0;
  return { index: safeIdx, screen: screensList[safeIdx] };
}

/**
 * Detects when 2+ enabled outputs target the same physical monitor (used for non-blocking yellow warnings).
 */
export function findDuplicateDisplayConflicts(outputs = [], screensList = []) {
  const byDisplay = new Map();
  for (const out of outputs || []) {
    if (!out?.enabled) continue;
    const resolved = resolveOutputDisplay(out, screensList);
    const key = resolved.screen?.id ? String(resolved.screen.id) : `idx:${resolved.index}`;
    if (!byDisplay.has(key)) {
      byDisplay.set(key, { index: resolved.index, items: [] });
    }
    byDisplay.get(key).items.push(out);
  }

  const duplicatesByOutputId = {};
  const conflictingDisplayIndices = [];

  for (const entry of byDisplay.values()) {
    if (entry.items.length < 2) continue;
    conflictingDisplayIndices.push(entry.index);
    for (const out of entry.items) {
      duplicatesByOutputId[out.id] = entry.items
        .filter((other) => other.id !== out.id)
        .map((other) => other.name);
    }
  }

  return {
    hasConflicts: conflictingDisplayIndices.length > 0,
    conflictingDisplayIndices,
    duplicatesByOutputId
  };
}

function extractUuidFromRef(raw) {
  if (!raw) return "";
  if (typeof raw === "string") {
    const clean = raw.trim();
    if (!clean) return "";
    if (clean.includes(":")) {
      const parts = clean.split(":").map((s) => s.trim()).filter(Boolean);
      return parts[parts.length - 1] || "";
    }
    return clean;
  }
  if (typeof raw === "object") {
    return String(raw.slide?.uuid || raw.id?.uuid || raw.uuid || "").trim();
  }
  return "";
}

export function extractLookThemeSlideUuid(lookScr) {
  if (!lookScr) return "";
  // Support OpenAPI variants across ProPresenter 7/20+: `presentation`, `template`, or `theme`
  return (
    extractUuidFromRef(lookScr.presentation) ||
    extractUuidFromRef(lookScr.template) ||
    extractUuidFromRef(lookScr.theme) ||
    ""
  );
}

export function isLookLayerEnabled(lookScr, layerKey) {
  if (!lookScr || typeof lookScr !== "object") return true;
  const direct = lookScr[layerKey];
  if (direct === false) return false;
  if (direct && typeof direct === "object" && direct.enabled === false) return false;
  const nested = lookScr.layers?.[layerKey];
  if (nested === false) return false;
  if (nested && typeof nested === "object" && nested.enabled === false) return false;
  return true;
}

/**
 * Resolves the ProPresenter Audience Screen and matching Look screen override for a single output.
 */
export function resolveOutputLookScreen(meta, output, defaultScreenUuid = "") {
  const audienceScreens = Array.isArray(meta?.audienceScreens) ? meta.audienceScreens : [];
  const lookScreens = Array.isArray(meta?.lookScreens) ? meta.lookScreens : [];

  let screenIndex = 0;
  const targetUuid = normalizeUuid(output?.proScreenUuid);
  const targetIdx =
    typeof output?.proScreenIndex === "number" && Number.isInteger(output.proScreenIndex)
      ? output.proScreenIndex
      : -1;
  const normDefaultUuid = normalizeUuid(defaultScreenUuid);

  if (audienceScreens.length > 0) {
    if (targetUuid) {
      const byUuid = audienceScreens.findIndex((s) => normalizeUuid(s?.uuid) === targetUuid);
      if (byUuid >= 0) {
        screenIndex = byUuid;
      } else if (targetIdx >= 0 && targetIdx < audienceScreens.length) {
        screenIndex = targetIdx;
      } else if (normDefaultUuid) {
        const defIdx = audienceScreens.findIndex((s) => normalizeUuid(s?.uuid) === normDefaultUuid);
        screenIndex = defIdx >= 0 ? defIdx : 0;
      } else {
        const mainIdx = audienceScreens.findIndex((s) => /\bmain\b/i.test(s?.name || ""));
        screenIndex = mainIdx >= 0 ? mainIdx : 0;
      }
    } else if (targetIdx >= 0 && targetIdx < audienceScreens.length) {
      screenIndex = targetIdx;
    } else if (normDefaultUuid) {
      const defIdx = audienceScreens.findIndex((s) => normalizeUuid(s?.uuid) === normDefaultUuid);
      screenIndex = defIdx >= 0 ? defIdx : 0;
    } else {
      const mainIdx = audienceScreens.findIndex((s) => /\bmain\b/i.test(s?.name || ""));
      screenIndex = mainIdx >= 0 ? mainIdx : 0;
    }
  }

  const audienceScreen = audienceScreens[screenIndex] || null;
  let lookScreen = null;

  if (lookScreens.length > 0) {
    const matchUuid = targetUuid || normalizeUuid(audienceScreen?.uuid);
    if (matchUuid) {
      lookScreen =
        lookScreens.find(
          (ls) =>
            normalizeUuid(
              ls?.id?.uuid || ls?.screen?.uuid || ls?.uuid || ls?.screen_uuid
            ) === matchUuid
        ) || null;
    }
    if (!lookScreen && audienceScreen?.name) {
      const matchName = String(audienceScreen.name).trim().toLowerCase();
      lookScreen =
        lookScreens.find(
          (ls) =>
            String(ls?.id?.name || ls?.screen?.name || ls?.name || "")
              .trim()
              .toLowerCase() === matchName
        ) || null;
    }
    if (!lookScreen) {
      lookScreen = lookScreens[screenIndex] || lookScreens[0] || null;
    }
  }

  return {
    screenIndex,
    audienceScreen,
    lookScreen,
    themeSlideUuid: extractLookThemeSlideUuid(lookScreen),
    slideAllowed: isLookLayerEnabled(lookScreen, "slide"),
    mediaAllowed: isLookLayerEnabled(lookScreen, "media"),
    videoInputAllowed: isLookLayerEnabled(lookScreen, "video_input"),
    propsAllowed: isLookLayerEnabled(lookScreen, "props"),
    messagesAllowed: isLookLayerEnabled(lookScreen, "messages")
  };
}

/**
 * Builds a single-output Identify descriptor targeting only that output's mapped Windows monitor.
 */
export function buildSingleOutputIdentifyPayload(output, screensList = []) {
  if (!output) return [];
  const { index, screen } = resolveOutputDisplay(output, screensList);
  return [
    {
      key: String(output.id || "output-default"),
      outputId: String(output.id || "output-default"),
      displayId: screen?.id !== undefined && screen?.id !== null ? String(screen.id) : String(output.displayId || ""),
      displayIndex: index,
      label: screen?.monitorName || screen?.label || `Layar ${index + 1}`,
      width: Number(screen?.width) || 1920,
      height: Number(screen?.height) || 1080,
      hz: Number(screen?.hz) || 60,
      isPrimary: Boolean(screen?.isPrimary),
      mappedOutputs: [output.name || output.id || "Output"]
    }
  ];
}

/**
 * Builds overlay descriptors for Electron's Identify feature across all physical monitors.
 */
export function buildIdentifyPayload(screensList = [], outputs = []) {
  const mappedByIdx = new Map();
  for (const out of outputs || []) {
    if (!out?.enabled) continue;
    const { index } = resolveOutputDisplay(out, screensList);
    if (!mappedByIdx.has(index)) mappedByIdx.set(index, []);
    mappedByIdx.get(index).push(out.name || out.id);
  }

  return (screensList || []).map((scr, idx) => ({
    displayId: scr?.id !== undefined && scr?.id !== null ? String(scr.id) : "",
    displayIndex: idx,
    number: idx + 1,
    label: scr?.monitorName || scr?.label || `Layar ${idx + 1}`,
    width: Number(scr?.width) || 1920,
    height: Number(scr?.height) || 1080,
    hz: Number(scr?.hz) || 60,
    isPrimary: Boolean(scr?.isPrimary),
    mappedOutputs: mappedByIdx.get(idx) || []
  }));
}
