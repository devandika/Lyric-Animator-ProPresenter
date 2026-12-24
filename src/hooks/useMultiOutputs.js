import { useCallback, useEffect, useRef, useState } from "react";
import { ProPresenterConnector } from "../lib/propresenterConnector";
import {
  createMediaLatchState,
  reconcileActiveBackgroundMedia,
  resetMediaLatchState
} from "../lib/mediaLayerLatch";
import {
  getOutputConnectionConfig,
  resolveOutputLookScreen
} from "../lib/outputRouter";
import { isScriptureSlide } from "../lib/smartScriptureDetector";

function createOutputRuntime() {
  return {
    text: "",
    nextText: "",
    themeInfo: null,
    layerState: {
      activeMedia: null,
      mediaTransition: null,
      slideTransition: null,
      stageMessage: "",
      showVideoInput: false,
      activePropLayouts: [],
      propLiveText: "",
      propCueTextBoxes: []
    },
    motionClipState: { activeClip: null, nextClip: null },
    lastThemeVersion: "",
    lastMediaKey: "",
    mediaLatch: createMediaLatchState(),
    slideSyncSeq: 0,
    slideSyncInFlight: false,
    suppressedSlideKey: ""
  };
}

function getConnBaseKey(host, port) {
  return `${String(host || "127.0.0.1").trim().toLowerCase()}:${Number(port) || 50001}`;
}

/**
 * Manages secondary (non-primary) ProPresenter outputs with:
 * - Connection reuse: outputs sharing the primary host:port reuse primaryMeta/primarySlide directly (0 extra sockets)
 * - Custom host:port pool: opens exactly 1 ProPresenterConnector per unique custom endpoint
 * - Isolated per-output runtime: media latch, theme version, sync sequence & layer state never cross-talk
 */
export function useMultiOutputs({
  config,
  primaryOutput,
  primaryConnKey,
  primaryMeta,
  primarySlideText,
  primaryNextText,
  primaryDefaultScreenUuid,
  primaryLayerTransitions,
  buildMotionClipStateForSlide,
  perOutputStateRef,
  safeBroadcast
}) {
  const secondaryConnPoolRef = useRef(new Map());
  const secondaryRuntimesRef = useRef(new Map());
  const defaultScreenUuidByConnRef = useRef(new Map());
  const mediaCacheByConnRef = useRef(new Map());
  const propsCacheByConnRef = useRef(new Map());
  const layerTransitionsByConnRef = useRef(new Map());
  const [secondaryConnStatusByKey, setSecondaryConnStatusByKey] = useState({});
  const [secondaryScreensByKey, setSecondaryScreensByKey] = useState({});

  const configRef = useRef(config);
  configRef.current = config;
  const primaryMetaRef = useRef(primaryMeta);
  primaryMetaRef.current = primaryMeta;
  const primarySlideTextRef = useRef(primarySlideText);
  primarySlideTextRef.current = primarySlideText;
  const primaryNextTextRef = useRef(primaryNextText);
  primaryNextTextRef.current = primaryNextText;
  const primaryDefaultScreenUuidRef = useRef(primaryDefaultScreenUuid);
  primaryDefaultScreenUuidRef.current = primaryDefaultScreenUuid;
  const primaryLayerTransitionsRef = useRef(primaryLayerTransitions);
  primaryLayerTransitionsRef.current = primaryLayerTransitions;
  const primaryConnKeyRef = useRef(primaryConnKey);
  primaryConnKeyRef.current = primaryConnKey;
  const buildMotionClipRef = useRef(buildMotionClipStateForSlide);
  buildMotionClipRef.current = buildMotionClipStateForSlide;
  const safeBroadcastRef = useRef(safeBroadcast);
  safeBroadcastRef.current = safeBroadcast;

  const getOrCreateRuntime = useCallback((outputId) => {
    let rt = secondaryRuntimesRef.current.get(outputId);
    if (!rt) {
      rt = createOutputRuntime();
      secondaryRuntimesRef.current.set(outputId, rt);
    }
    return rt;
  }, []);

  const syncSnapshot = useCallback(
    (outputId, rt) => {
      perOutputStateRef.current.set(outputId, {
        text: rt.text,
        nextText: rt.nextText,
        themeInfo: rt.themeInfo,
        layerState: rt.layerState,
        motionClipState: rt.motionClipState
      });
    },
    [perOutputStateRef]
  );

  const emitToOutput = useCallback(
    (outputId, rt, msg) => {
      syncSnapshot(outputId, rt);
      safeBroadcastRef.current?.({
        ...msg,
        outputId,
        isPrimaryPreview: false
      });
    },
    [syncSnapshot]
  );

  const getMediaCacheForConn = useCallback((connKey) => {
    let cache = mediaCacheByConnRef.current.get(connKey);
    if (!cache) {
      cache = new Map();
      mediaCacheByConnRef.current.set(connKey, cache);
    }
    return cache;
  }, []);

  const syncOutputLayers = useCallback(
    async ({ output, connCfg, meta, lookInfo, rt, layerTransitions }) => {
      const lookScr = lookInfo?.lookScreen || null;
      const showVideoInput = Boolean(
        meta?.layers?.video_input && lookInfo?.videoInputAllowed !== false
      );
      const showProps = Boolean(meta?.layers?.props && lookInfo?.propsAllowed !== false);
      const showMediaLayer = Boolean(meta?.layers?.media && lookInfo?.mediaAllowed !== false);
      const showMessageOverlay = Boolean(
        meta?.layers?.messages && lookInfo?.messagesAllowed !== false && meta?.stageMessage
      );

      let activePropLayouts = [];
      if (showProps && Array.isArray(meta?.activeProps) && meta.activeProps.length > 0) {
        let propsCache = propsCacheByConnRef.current.get(connCfg.connKey);
        if (!propsCache) {
          propsCache = new Map();
          propsCacheByConnRef.current.set(connCfg.connKey, propsCache);
        }
        const effWs = connCfg.customWorkspaceDir || "";
        const uncached = meta.activeProps.filter((ap) => {
          const u = String(ap?.uuid || "").toLowerCase();
          const n = String(ap?.name || "").trim().toLowerCase();
          return !propsCache.has(`${effWs}:${u || n}`);
        });
        if (uncached.length > 0 && window.electronAPI?.resolveActiveProps) {
          try {
            const resolvedLocal =
              (await window.electronAPI.resolveActiveProps({
                activeProps: uncached,
                customWorkspaceDir: effWs,
                proHost: connCfg.host
              })) || [];
            const byUuid = new Map();
            const byName = new Map();
            for (const lp of resolvedLocal) {
              if (lp?.uuid) byUuid.set(String(lp.uuid).toLowerCase(), lp);
              if (lp?.name) byName.set(String(lp.name).toLowerCase(), lp);
            }
            for (const ap of uncached) {
              const u = String(ap?.uuid || "").toLowerCase();
              const n = String(ap?.name || "").trim();
              const match = (u && byUuid.get(u)) || (n && byName.get(n.toLowerCase())) || null;
              if (match) {
                propsCache.set(`${effWs}:${u || n.toLowerCase()}`, match);
              }
            }
          } catch (_) {}
        }
        activePropLayouts = meta.activeProps.map((ap) => {
          const u = String(ap?.uuid || "").toLowerCase();
          const n = String(ap?.name || "").trim();
          const match = propsCache.get(`${effWs}:${u || n.toLowerCase()}`) || null;
          const thumbnailUrl = u
            ? `http://${connCfg.host}:${connCfg.port}/v1/prop/${u}/thumbnail?quality=1920`
            : "";
          return match
            ? { ...match, thumbnailUrl }
            : { uuid: u, name: n, layout: null, transition: null, thumbnailUrl };
        });
      }

      let resolvedPlaylistMedia = null;
      let thumbUrl = "";

      if (showMediaLayer && (meta?.activeMediaItem?.uuid || meta?.activeMediaItem?.name)) {
        const cache = getMediaCacheForConn(connCfg.connKey);
        const normUuid = String(meta.activeMediaItem.uuid || "").toLowerCase();
        const normName = String(meta.activeMediaItem.name || "").trim().toLowerCase();
        const normNameNoExt = normName.replace(/\.[^.]+$/, "");
        const cacheKey = `${normUuid}::${normName}::${meta.presentationPath || ""}`;
        let resolved =
          cache.get(cacheKey) ||
          (normUuid && cache.get(`uuid:${normUuid}`)) ||
          (normName && cache.get(`name:${normName}`)) ||
          (normNameNoExt && cache.get(`name:${normNameNoExt}`));
        if (resolved === undefined && window.electronAPI?.resolveMediaItem) {
          try {
            resolved = await window.electronAPI.resolveMediaItem({
              mediaUuid: meta.activeMediaItem.uuid,
              mediaName: meta.activeMediaItem.name,
              presentationPath: meta.presentationPath || "",
              customWorkspaceDir: connCfg.customWorkspaceDir || "",
              proHost: connCfg.host
            });
            if (resolved?.fileUrl) {
              cache.set(cacheKey, resolved);
            }
          } catch (_) {}
        }
        resolvedPlaylistMedia = resolved || null;
        thumbUrl = meta.activeMediaItem.uuid
          ? `http://${connCfg.host}:${connCfg.port}/v1/media/${meta.activeMediaItem.uuid}/thumbnail?quality=1920`
          : "";
      }

      const cueIdentity = `${rt.themeInfo?.resolvedPresentationPath || meta?.presentationPath || ""}::${meta?.cueUuid || rt.themeInfo?.cueUuid || rt.themeInfo?.versionKey || ""}`;
      const nextMedia = reconcileActiveBackgroundMedia(rt.mediaLatch, {
        showMediaLayer,
        activeMediaItem: meta?.activeMediaItem || null,
        resolvedPlaylistMedia,
        thumbUrl,
        cueMedia: rt.themeInfo?.cueMedia || null,
        cueIdentity
      });

      const effTransitions = layerTransitions || { media: null, slide: null };
      const stageMessage = showMessageOverlay ? meta?.stageMessage || "" : "";
      const propLiveText =
        showProps && meta?.layers?.slide !== false
          ? String(meta?.liveText || rt.text || "").trim()
          : "";
      const propCueTextBoxes =
        showProps && Array.isArray(rt.themeInfo?.cueTextBoxes)
          ? rt.themeInfo.cueTextBoxes
          : [];
      const propsKey = activePropLayouts
        .map((p) => `${p.uuid || p.name}:${p.layout?.elements?.length || 0}:${p.thumbnailUrl ? 1 : 0}`)
        .join(",");
      const propCueKey = propCueTextBoxes
        .map((b) => `${b.name || ""}:${b.text?.plainText || ""}`)
        .join("|");
      const mediaKey = JSON.stringify({
        nextMedia,
        layerTransitions: effTransitions,
        stageMessage,
        showVideoInput,
        propsKey,
        propLiveText,
        propCueKey
      });
      if (mediaKey !== rt.lastMediaKey) {
        rt.lastMediaKey = mediaKey;
        rt.layerState = {
          activeMedia: nextMedia,
          mediaTransition: effTransitions.media || null,
          slideTransition: effTransitions.slide || null,
          stageMessage,
          showVideoInput,
          activePropLayouts,
          propLiveText,
          propCueTextBoxes
        };
        emitToOutput(output.id, rt, {
          type: "LAYER_STATE_UPDATE",
          layerState: rt.layerState
        });
      }
    },
    [emitToOutput, getMediaCacheForConn]
  );

  const pushOutputUpdate = useCallback(
    async ({ output, connCfg, meta, rawText, nextText = "", slideUuid = "", slideIndex = -1, themeCache = null, isSlideEvent = false }) => {
      const rt = getOrCreateRuntime(output.id);
      const defaultUuid =
        connCfg.connKey === primaryConnKeyRef.current
          ? primaryDefaultScreenUuidRef.current
          : defaultScreenUuidByConnRef.current.get(connCfg.connKey) || "";
      const lookInfo = resolveOutputLookScreen(meta, output, defaultUuid);
      const effectiveUuid = lookInfo.slideAllowed ? String(slideUuid || meta?.cueUuid || "").toLowerCase() : "";
      const effectiveText = lookInfo.slideAllowed ? String(rawText || "").trim() : "";

      const layerTransitions =
        connCfg.connKey === primaryConnKeyRef.current
          ? primaryLayerTransitionsRef.current
          : layerTransitionsByConnRef.current.get(connCfg.connKey) || { media: null, slide: null };

      const motionClipState =
        connCfg.connKey === primaryConnKeyRef.current && buildMotionClipRef.current
          ? buildMotionClipRef.current(effectiveText, nextText || "", effectiveUuid, slideIndex)
          : { activeClip: null, nextClip: null };

      const canResolveTheme =
        (Boolean(effectiveUuid) || (Boolean(effectiveText) && isScriptureSlide(effectiveText))) &&
        Boolean(window.electronAPI?.resolveSlideTheme) &&
        lookInfo.slideAllowed;

      const seq = ++rt.slideSyncSeq;

      if (!canResolveTheme) {
        rt.slideSyncInFlight = false;
        const themeChanged = rt.lastThemeVersion !== (lookInfo.slideAllowed ? "none" : "disabled");
        if (themeChanged) {
          rt.lastThemeVersion = lookInfo.slideAllowed ? "none" : "disabled";
          rt.themeInfo = null;
        }
        const textChanged = rt.text !== effectiveText || rt.nextText !== nextText;
        rt.text = effectiveText;
        rt.nextText = nextText;
        rt.motionClipState = motionClipState;

        if (isSlideEvent || textChanged) {
          emitToOutput(output.id, rt, {
            type: "SLIDE_UPDATE",
            text: effectiveText,
            nextText: nextText || "",
            config: configRef.current,
            hasThemeInfo: true,
            themeInfo: null,
            motionClipState
          });
        } else if (themeChanged) {
          emitToOutput(output.id, rt, {
            type: "THEME_UPDATE",
            themeInfo: null
          });
        } else {
          syncSnapshot(output.id, rt);
        }

        await syncOutputLayers({ output, connCfg, meta, lookInfo, rt, layerTransitions });
        return;
      }

      const presPath = meta?.presentationPath || "";
      const themeCacheKey = `${connCfg.connKey}::${presPath}::${effectiveUuid}::${lookInfo.themeSlideUuid}::${effectiveText}`;
      rt.slideSyncInFlight = true;

      let resolved = null;
      try {
        if (themeCache && themeCache.has(themeCacheKey)) {
          resolved = themeCache.get(themeCacheKey);
        } else {
          resolved = await window.electronAPI.resolveSlideTheme({
            presentationPath: presPath,
            cueUuid: effectiveUuid,
            themeSlideUuid: lookInfo.themeSlideUuid,
            customWorkspaceDir: connCfg.customWorkspaceDir || "",
            proHost: connCfg.host,
            liveText: effectiveText
          });
          if (themeCache) themeCache.set(themeCacheKey, resolved || null);
        }
      } catch (_) {
        resolved = null;
      }

      if (seq !== rt.slideSyncSeq) return;
      rt.slideSyncInFlight = false;

      const nextTheme = resolved || null;
      const vKey = nextTheme?.versionKey || "none";
      const themeChanged = vKey !== rt.lastThemeVersion;
      const textChanged = rt.text !== effectiveText || rt.nextText !== nextText;
      rt.lastThemeVersion = vKey;
      rt.themeInfo = nextTheme;
      rt.text = effectiveText;
      rt.nextText = nextText;
      rt.motionClipState = motionClipState;

      if (isSlideEvent || textChanged) {
        emitToOutput(output.id, rt, {
          type: "SLIDE_UPDATE",
          text: effectiveText,
          nextText: nextText || "",
          config: configRef.current,
          hasThemeInfo: true,
          themeInfo: nextTheme,
          motionClipState
        });
      } else if (themeChanged) {
        emitToOutput(output.id, rt, {
          type: "THEME_UPDATE",
          themeInfo: nextTheme
        });
      } else {
        syncSnapshot(output.id, rt);
      }

      await syncOutputLayers({ output, connCfg, meta, lookInfo, rt, layerTransitions });
    },
    [emitToOutput, getOrCreateRuntime, syncOutputLayers, syncSnapshot]
  );

  // Sync secondary custom host:port connectors (never duplicates primary host:port)
  const outputsSig = JSON.stringify(
    (config.outputs || []).map((o) => ({
      id: o.id,
      enabled: o.enabled,
      connectionMode: o.connectionMode,
      proHost: o.proHost,
      proPort: o.proPort,
      customWorkspaceDir: o.customWorkspaceDir,
      proScreenUuid: o.proScreenUuid,
      proScreenIndex: o.proScreenIndex
    }))
  );

  useEffect(() => {
    const outputs = configRef.current?.outputs || [];
    const primaryId = primaryOutput?.id || "";
    const activeSecondary = outputs.filter((o) => o && o.enabled && o.id !== primaryId);

    // Clean runtimes for removed or disabled secondary outputs
    const activeIds = new Set(activeSecondary.map((o) => o.id));
    for (const id of Array.from(secondaryRuntimesRef.current.keys())) {
      if (!activeIds.has(id)) {
        secondaryRuntimesRef.current.delete(id);
        perOutputStateRef.current.delete(id);
      }
    }

    // Group secondary outputs requiring a custom host:port different from primary
    const neededCustomConns = new Map();
    for (const out of activeSecondary) {
      const connCfg = getOutputConnectionConfig(out, configRef.current);
      if (connCfg.connKey === primaryConnKey) continue;
      if (!neededCustomConns.has(connCfg.connKey)) {
        neededCustomConns.set(connCfg.connKey, { ...connCfg, outputs: [] });
      }
      neededCustomConns.get(connCfg.connKey).outputs.push(out);
    }

    // Tear down custom connectors no longer needed
    for (const [key, entry] of Array.from(secondaryConnPoolRef.current.entries())) {
      if (!neededCustomConns.has(key)) {
        try {
          entry.connector.disconnect();
        } catch (_) {}
        secondaryConnPoolRef.current.delete(key);
        setSecondaryConnStatusByKey((prev) => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
        setSecondaryScreensByKey((prev) => {
          const next = { ...prev };
          delete next[key];
          return next;
        });
      }
    }

    // Create/update custom connectors
    for (const [key, info] of neededCustomConns.entries()) {
      const existing = secondaryConnPoolRef.current.get(key);
      if (existing) {
        existing.outputs = info.outputs;
        existing.customWorkspaceDir = info.customWorkspaceDir;
        continue;
      }

      const poolEntry = {
        connKey: key,
        host: info.host,
        port: info.port,
        customWorkspaceDir: info.customWorkspaceDir,
        outputs: info.outputs,
        meta: null,
        text: "",
        nextText: "",
        uuid: "",
        slideIndex: -1,
        connector: null
      };

      window.electronAPI
        ?.getDefaultProScreen?.({ proHost: info.host })
        ?.then((uuid) => defaultScreenUuidByConnRef.current.set(key, uuid || ""))
        .catch(() => {});

      window.electronAPI
        ?.getLayerTransitions?.({ proHost: info.host })
        ?.then((lt) => layerTransitionsByConnRef.current.set(key, lt || { media: null, slide: null }))
        .catch(() => {});

      const conn = new ProPresenterConnector({
        host: info.host,
        port: info.port,
        onStatusChange: (status) => {
          setSecondaryConnStatusByKey((prev) => ({
            ...prev,
            [key]: status
          }));
        },
        onSlideChange: ({ text, uuid, slideIndex = -1, nextText }) => {
          poolEntry.text = text || "";
          poolEntry.nextText = nextText || "";
          poolEntry.uuid = uuid || "";
          poolEntry.slideIndex = slideIndex;

          const themeCache = new Map();
          for (const out of poolEntry.outputs) {
            const rt = getOrCreateRuntime(out.id);
            const slideKey = `${uuid}::${text}`;
            if (rt.suppressedSlideKey && rt.suppressedSlideKey === slideKey) continue;
            rt.suppressedSlideKey = "";
            pushOutputUpdate({
              output: out,
              connCfg: getOutputConnectionConfig(out, configRef.current),
              meta: poolEntry.meta || {},
              rawText: text || "",
              nextText: nextText || "",
              slideUuid: uuid || "",
              slideIndex,
              themeCache,
              isSlideEvent: true
            });
          }
        },
        onMetaChange: (meta) => {
          poolEntry.meta = meta;
          if (Array.isArray(meta?.audienceScreens)) {
            setSecondaryScreensByKey((prev) => ({
              ...prev,
              [key]: meta.audienceScreens
            }));
          }
          const themeCache = new Map();
          for (const out of poolEntry.outputs) {
            pushOutputUpdate({
              output: out,
              connCfg: getOutputConnectionConfig(out, configRef.current),
              meta,
              rawText: poolEntry.text || meta?.liveText || "",
              nextText: poolEntry.nextText || "",
              slideUuid: poolEntry.uuid || meta?.cueUuid || "",
              slideIndex: poolEntry.slideIndex,
              themeCache,
              isSlideEvent: false
            });
          }
        }
      });

      poolEntry.connector = conn;
      secondaryConnPoolRef.current.set(key, poolEntry);
      conn.connect();
    }
  }, [outputsSig, primaryOutput?.id, primaryConnKey, getOrCreateRuntime, perOutputStateRef, pushOutputUpdate]);

  // Fan out primary connection live updates to secondary outputs that share primary host:port
  useEffect(() => {
    const outputs = configRef.current?.outputs || [];
    const primaryId = primaryOutput?.id || "";
    const sharedSecondary = outputs.filter((o) => {
      if (!o || !o.enabled || o.id === primaryId) return false;
      return getOutputConnectionConfig(o, configRef.current).connKey === primaryConnKey;
    });
    if (sharedSecondary.length === 0) return;

    const themeCache = new Map();
    for (const out of sharedSecondary) {
      pushOutputUpdate({
        output: out,
        connCfg: getOutputConnectionConfig(out, configRef.current),
        meta: primaryMeta,
        rawText: primarySlideText,
        nextText: primaryNextText,
        slideUuid: primaryMeta?.cueUuid || "",
        slideIndex:
          Number.isInteger(primaryMeta?.slidePosition?.index) && primaryMeta.slidePosition.index > 0
            ? primaryMeta.slidePosition.index - 1
            : -1,
        themeCache,
        isSlideEvent: false
      });
    }
  }, [
    outputsSig,
    primaryOutput?.id,
    primaryConnKey,
    primaryMeta,
    primarySlideText,
    primaryNextText,
    primaryDefaultScreenUuid,
    primaryLayerTransitions,
    pushOutputUpdate
  ]);

  // Cleanup all custom connectors on unmount
  useEffect(() => {
    return () => {
      for (const [, entry] of secondaryConnPoolRef.current.entries()) {
        try {
          entry.connector?.disconnect?.();
        } catch (_) {}
      }
      secondaryConnPoolRef.current.clear();
    };
  }, []);

  const reconnectAllSecondary = useCallback(() => {
    for (const [, rt] of secondaryRuntimesRef.current.entries()) {
      rt.lastThemeVersion = "";
      rt.lastMediaKey = "";
      rt.suppressedSlideKey = "";
      resetMediaLatchState(rt.mediaLatch);
    }
    for (const [, entry] of secondaryConnPoolRef.current.entries()) {
      entry.connector?.connect?.();
    }
  }, []);

  const clearAllSecondary = useCallback(() => {
    for (const [, entry] of secondaryConnPoolRef.current.entries()) {
      const prevKey = entry.connector
        ? `${entry.connector.currentUuid || ""}::${entry.connector.currentText || ""}`
        : "";
      for (const out of entry.outputs || []) {
        const rt = getOrCreateRuntime(out.id);
        rt.slideSyncSeq++;
        rt.slideSyncInFlight = false;
        rt.lastThemeVersion = "none";
        rt.text = "";
        rt.themeInfo = null;
        if (prevKey && prevKey !== "::") rt.suppressedSlideKey = prevKey;
        emitToOutput(out.id, rt, {
          type: "SLIDE_UPDATE",
          text: "",
          nextText: "",
          hasThemeInfo: true,
          themeInfo: null,
          motionClipState: { activeClip: null, nextClip: null }
        });
      }
    }

    const outputs = configRef.current?.outputs || [];
    const primaryId = primaryOutput?.id || "";
    for (const out of outputs) {
      if (!out?.enabled || out.id === primaryId) continue;
      if (getOutputConnectionConfig(out, configRef.current).connKey !== primaryConnKeyRef.current) {
        continue;
      }
      const rt = getOrCreateRuntime(out.id);
      rt.slideSyncSeq++;
      rt.slideSyncInFlight = false;
      rt.lastThemeVersion = "none";
      rt.text = "";
      rt.themeInfo = null;
      emitToOutput(out.id, rt, {
        type: "SLIDE_UPDATE",
        text: "",
        nextText: "",
        hasThemeInfo: true,
        themeInfo: null,
        motionClipState: { activeClip: null, nextClip: null }
      });
    }
  }, [emitToOutput, getOrCreateRuntime, primaryOutput?.id]);

  const resetSuppressedKeys = useCallback(() => {
    for (const [, rt] of secondaryRuntimesRef.current.entries()) {
      rt.suppressedSlideKey = "";
    }
  }, []);

  const getSecondaryConnectors = useCallback(
    () =>
      Array.from(secondaryConnPoolRef.current.values())
        .map((e) => e.connector)
        .filter(Boolean),
    []
  );

  const refreshSecondaryAudienceScreens = useCallback(() => {
    for (const [, entry] of secondaryConnPoolRef.current.entries()) {
      entry.connector?.refreshAudienceScreens?.();
    }
  }, []);

  // Expose helper to re-query host:port screens explicitly for Settings UI
  const fetchScreensForEndpoint = useCallback(async (host, port) => {
    const cleanHost = String(host || "127.0.0.1").trim();
    const cleanPort = Number(port) || 50001;
    const key = getConnBaseKey(cleanHost, cleanPort);
    const ac = new AbortController();
    const timer = setTimeout(() => {
      try {
        ac.abort();
      } catch (_) {}
    }, 2500);
    try {
      const res = await fetch(`http://${cleanHost}:${cleanPort}/v1/status/screens`, {
        cache: "no-store",
        signal: ac.signal
      });
      if (!res.ok) return [];
      const json = await res.json();
      if (!Array.isArray(json)) return [];
      const audience = json
        .filter((s) => s?.screen_type === "audience")
        .map((s, idx) => ({
          index: idx,
          uuid: String(s?.id?.uuid || "").toLowerCase(),
          name: s?.id?.name || `Audience ${idx + 1}`,
          width: s?.size?.width || 1920,
          height: s?.size?.height || 1080
        }));
      setSecondaryScreensByKey((prev) => ({
        ...prev,
        [key]: audience
      }));
      return audience;
    } catch (_) {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }, []);

  return {
    secondaryConnStatusByKey,
    secondaryScreensByKey,
    reconnectAllSecondary,
    clearAllSecondary,
    resetSuppressedKeys,
    getSecondaryConnectors,
    refreshSecondaryAudienceScreens,
    fetchScreensForEndpoint
  };
}
