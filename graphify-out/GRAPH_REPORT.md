# Graph Report - Animasi lirik gemini  (2026-12-16)

## Corpus Check
- 137 files · ~217,921 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 57 file(s) not represented in the graph (top: .ttf 38, .dll 12, .bat 2)

## Summary
- 931 nodes · 2189 edges · 33 communities (31 shown, 2 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 90 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `754abb2a`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- propresenterThemeParser.cjs
- ProPresenterLiveApp.jsx
- videoCache.cjs
- Animate-Text Catalog & Specs
- package.json
- build
- main.cjs
- ProPresenterConnector
- Animate-Text Spec Finder
- animationPresets.js
- PNG App Icon Branding
- SVG App Icon Vector
- SettingsView.jsx
- ThemedLyricStage.jsx
- 🎵 ProPresenter Lyric Animator
- RemoteControlServer
- MotionStudioView
- MotionStudioView.jsx
- motionCanvasEngine.js
- Analisis Preset: ProPresenter Animator Lyric vs VanoWorship
- motionIpc.cjs
- motionStudio.test.js
- whisperService.cjs
- autoChoreographer.js
- createMotionProjectStore
- remoteServer.cjs
- motionRenderer.cjs
- networkDiscovery.cjs
- whisperAligner.js
- motionProjectStore.cjs
- registerMotionStudioIpc
- windowsDisplays.cjs
- fetchUrl

## God Nodes (most connected - your core abstractions)
1. `MotionStudioView()` - 81 edges
2. `ProPresenterLiveApp()` - 56 edges
3. `runLyricAnimation()` - 24 edges
4. `react` - 23 edges
5. `parseProtoFields()` - 22 edges
6. `getField()` - 21 edges
7. `ProPresenterConnector` - 21 edges
8. `createMotionProjectStore()` - 19 edges
9. `ThemedLyricStage()` - 18 edges
10. `notify()` - 18 edges

## Surprising Connections (you probably didn't know these)
- `Field di dalam `from` / `to`` --references--> `rotate()`  [INFERRED]
  presets/Analysis.md → src/lib/__tests__/motionStudio.test.js
- `Preset kamu` --references--> `rotate()`  [INFERRED]
  presets/Analysis.md → src/lib/__tests__/motionStudio.test.js
- `Preset Vano` --references--> `rotate()`  [INFERRED]
  presets/Analysis.md → src/lib/__tests__/motionStudio.test.js
- `Field di dalam `from` / `to`` --references--> `scale()`  [INFERRED]
  presets/Analysis.md → src/lib/__tests__/motionStudio.test.js
- `Preset kamu` --references--> `scale()`  [INFERRED]
  presets/Analysis.md → src/lib/__tests__/motionStudio.test.js

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Animate Text Two-Tier Contract Architecture** — _agents_skills_animate_text_skill_animate_text, _agents_skills_animate_text_references_schema_portable_spec_schema, _agents_skills_animate_text_references_schema_exact_effect_schema, _agents_skills_animate_text_references_implementation_notes_library_stack_adapters [EXTRACTED 1.00]
- **Layout-Aware Kinetic Build Renderers** — _agents_skills_animate_text_references_catalog_kinetic_center_build, _agents_skills_animate_text_references_catalog_short_slide_right, _agents_skills_animate_text_references_catalog_short_slide_down, _agents_skills_animate_text_references_implementation_notes_layout_aware_effects, _agents_skills_animate_text_references_schema_showcase_renderer [EXTRACTED 1.00]
- **ProPresenter NDI-Free Sync and Output Pipeline** — panduan_propresenter_propresenter_lyric_animator, panduan_propresenter_propresenter_network_sync, panduan_propresenter_theme_slide_sync, panduan_propresenter_media_and_messages_layers, panduan_propresenter_fullscreen_display_output [EXTRACTED 1.00]

## Communities (33 total, 2 thin omitted)

### Community 0 - "propresenterThemeParser.cjs"
Cohesion: 0.05
Nodes (101): appPrefsCache, biblePrefsCache, buildBibleThemeInfo(), buildFontFamilyStack(), buildLayoutSignature(), classifyMediaFile(), collectProPresentationFiles(), collectThemeFiles() (+93 more)

### Community 1 - "ProPresenterLiveApp.jsx"
Cohesion: 0.06
Nodes (72): react, App(), LazyMotionStudioView, src_assets_app_icon, ErrorBoundary, MediaLayer(), LiveMotionCanvasPlayer(), MotionLyricOverlay() (+64 more)

### Community 2 - "videoCache.cjs"
Cohesion: 0.15
Nodes (26): activeLiveBroadcasters, ALL_VIDEO_EXTS, buildVp9AlphaArgs(), CACHE_DIR, computeVideoHash(), crypto, drainPrewarmQueue(), ensureLiveStreamServer() (+18 more)

### Community 3 - "Animate-Text Catalog & Specs"
Cohesion: 0.07
Nodes (33): Hidden Bundled Specs (4 Website-Hidden Effects), kinetic-center-build (per-word), shared-axis-y (per-word), short-slide-down (per-word), short-slide-right (per-word), soft-blur-in (per-character), Text Effect Catalog (24 Specs, 20 Visible), typewriter (per-character) (+25 more)

### Community 4 - "package.json"
Cohesion: 0.04
Nodes (43): { contextBridge, ipcRenderer, webUtils }, author, dependencies, electron-updater, ffmpeg-static, koffi, motion, qrcode (+35 more)

### Community 5 - "build"
Cohesion: 0.08
Nodes (26): build, appId, asarUnpack, directories, files, linux, mac, nsis (+18 more)

### Community 6 - "main.cjs"
Cohesion: 0.10
Nodes (29): { app, BrowserWindow, ipcMain, screen, Menu, dialog, shell }, APP_ICON_PATH, APP_PNG_ICON_PATH, applyProjectorBounds(), attachAlwaysOnTopGuards(), { autoUpdater }, broadcastUpdateState(), buildAndSetAppMenu() (+21 more)

### Community 7 - "ProPresenterConnector"
Cohesion: 0.19
Nodes (6): extractActiveProps(), extractJsonObjectsFromBuffer(), fetchJsonWithTimeout(), flattenPresentationSlides(), normalizeSlideText(), ProPresenterConnector

### Community 8 - "Animate-Text Spec Finder"
Cohesion: 0.11
Nodes (18): catalog, query, rawQuery, readJson(), results, scoreSpec(), specsDir, terms (+10 more)

### Community 9 - "animationPresets.js"
Cohesion: 0.14
Nodes (30): appendFxLineContent(), appendFxText(), appendLineRows(), appendTextWithSuperscript(), applyMaskClipStyle(), buildHasBgLinePillAnims(), buildMultiStopKeyframes(), buildPillFadeAnims() (+22 more)

### Community 10 - "PNG App Icon Branding"
Cohesion: 0.29
Nodes (8): AI / Gemini-Assisted Visual Generation, Electron Desktop Application Branding, Electron App Icon (app-icon.png), Lyric Animation & Audio-Synced Motion, Three Stacked White-to-Ice-Blue Horizontal Pill Bars (Lyric Lines), Dual Undulating Wave Ribbons (Cyan-to-Magenta & Dark Blue), Four-Pointed Lavender-Pink Sparkle Star (Upper Right), Deep Indigo Squircle Frame with Purple-to-Cyan Gradient Border

### Community 11 - "SVG App Icon Vector"
Cohesion: 0.43
Nodes (8): SVG Indigo-Violet-Cyan Gradient Palette, Flowing Kinetic Wave Ribbon (Wiggle / Motion Motif), Animated Lyric Lines (Staggered Typography Bars), Lyric Animation & After Effects Motion Branding, After Effects 4-Point Motion Sparkle, Soft Drop Shadow Filter (softShadow), Outer Rounded App Squircle Frame, App Icon SVG (512x512)

### Community 12 - "SettingsView.jsx"
Cohesion: 0.08
Nodes (50): ref_react_clock, vitest, CountdownOverlay(), formatCountdownTime(), DEVICE_FONT_OPTIONS, MobilePreviewMonitor(), MobileRemoteView(), MobileStepper() (+42 more)

### Community 13 - "ThemedLyricStage.jsx"
Cohesion: 0.08
Nodes (58): applyStyleVarsToElement(), commitAndCancelSubtreeAnimations(), computeProPresenterLineHeight(), getNaturalFontLineHeightRatio(), LiveLyricStage(), naturalLineHeightCache, startSmoothFade(), getMediaKey() (+50 more)

### Community 14 - "🎵 ProPresenter Lyric Animator"
Cohesion: 0.15
Nodes (12): 1. Menjalankan Aplikasi, 2. Pengaturan di ProPresenter (Sekali Saja), 🖥️ Antarmuka & Alur Kerja, 🌟 Fitur Utama, 📄 Lisensi, 🚀 Panduan Memulai Cepat, 📱 Panduan Web Remote Smartphone, 🛠️ Perintah Pengembangan (Scripts) (+4 more)

### Community 16 - "MotionStudioView"
Cohesion: 0.08
Nodes (49): formatMmSs(), MotionStudioView(), computeEndOfLastLine(), handleApplyActiveSlideSettings(), handleApplyActiveSlideSettingsToAll(), handleApplyPackToSong(), handleAudioWhisperSync(), handleCanvasPointerDown() (+41 more)

### Community 17 - "MotionStudioView.jsx"
Cohesion: 0.11
Nodes (28): src_components_motion_motionstudio, DEMO_SLIDES, EditableNumberValue(), formatEditableNum(), getSectionHeaderColor(), GROUPED_LEGACY_ENTRANCES, loadLastMotionSession(), loadMotionFavorites() (+20 more)

### Community 18 - "motionCanvasEngine.js"
Cohesion: 0.17
Nodes (26): react-dom, FavoriteSelect(), buildSimulatedSlideSpec(), computePopupStyle(), getFieldBadge(), mapLegacyTargetToUnit(), MotionHoverPreview(), clamp01() (+18 more)

### Community 19 - "Analisis Preset: ProPresenter Animator Lyric vs VanoWorship"
Cohesion: 0.08
Nodes (28): 1. Schema preset milik app kamu, 2. Schema / data VanoWorship, 3. Perbedaan utama, 4. Perbedaan nilai secara detail, 5. Contoh perbandingan satu animasi, 6. Hal yang tidak bisa dipetakan 1:1, 7. Ringkasan hasil konversi, 8. Kesimpulan (+20 more)

### Community 20 - "motionIpc.cjs"
Cohesion: 0.14
Nodes (19): { execFile }, fs, getFontCatalog(), installMissingBundledFontsToWindows(), listWindowsInstalledFonts(), path, readBundledFontManifest(), registerUserFontInWindows() (+11 more)

### Community 21 - "motionStudio.test.js"
Cohesion: 0.10
Nodes (5): electron_motion_motionprojectstore_motion_schema_version, ref_module, {
  createMotionProjectStore,
  normalizeSongProject,
  MOTION_SCHEMA_VERSION
}, { extractWordsFromWhisperJson }, require

### Community 22 - "whisperService.cjs"
Cohesion: 0.15
Nodes (18): resolveFfmpegPath(), createWhisperService(), analyzeAudioFile(), findFirstExisting(), getStatus(), runWhisperCli(), detectBpmFromPcm16k(), extractMonoPcm16k() (+10 more)

### Community 23 - "autoChoreographer.js"
Cohesion: 0.21
Nodes (18): fetchActivePresentationFromProPresenter(), handleImportFromProPresenter(), handleRefreshActiveSongFromProPresenter(), handleResetSlide(), handleTapTempo(), buildSlidePhrases(), classifySongSection(), cleanWordToken() (+10 more)

### Community 24 - "createMotionProjectStore"
Cohesion: 0.27
Nodes (18): createMotionProjectStore(), buildLiveMotionIndex(), cleanupOldSlideRenders(), cleanupOrphanRendersForSong(), deleteSong(), ensureDirs(), getSong(), getSongDir() (+10 more)

### Community 25 - "remoteServer.cjs"
Cohesion: 0.14
Nodes (12): fs, getLanIpv4Addresses(), http, MIME_TYPES, os, path, QRCode, { WebSocketServer, WebSocket } (+4 more)

### Community 26 - "motionRenderer.cjs"
Cohesion: 0.18
Nodes (10): sanitizeWindowsName(), createMotionRenderSessionManager(), cancelAllSessions(), cancelSession(), startSession(), fs, path, { sanitizeId, sanitizeWindowsName } (+2 more)

### Community 27 - "networkDiscovery.cjs"
Cohesion: 0.22
Nodes (12): dgram, discoveredDevices, getDiscoveredDevices(), getLocalSubnets(), http, os, scanSubnet(), startMdnsListener() (+4 more)

### Community 28 - "whisperAligner.js"
Cohesion: 0.35
Nodes (12): alignWhisperToSlides(), EN_LANG_MARKERS, findBestSlideAnchor(), ID_LANG_MARKERS, isCommonWlWord(), levenshtein(), normalizeSingingToken(), normalizeToken() (+4 more)

### Community 29 - "motionProjectStore.cjs"
Cohesion: 0.25
Nodes (7): fs, normalizeMatchKey(), normalizeSlideSpec(), path, { pathToFileURL }, writeJsonAtomic(), ref_url

### Community 30 - "registerMotionStudioIpc"
Cohesion: 0.38
Nodes (5): registerMotionStudioIpc(), broadcastLiveIndexUpdated(), importPackFromJsonText(), sanitizeSongForPackExport(), resolveWritableLaguRoot()

### Community 31 - "windowsDisplays.cjs"
Cohesion: 0.57
Nodes (6): forceWindowTopMost(), getKoffi(), getUser32(), getWindowsDisplays(), makeEmptyDisplayDevice(), u16ToStr()

## Knowledge Gaps
- **222 isolated node(s):** `rawQuery`, `query`, `terms`, `catalog`, `visibleOrder` (+217 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 276 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **2 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `SettingsView.jsx` to `propresenterThemeParser.cjs`, `ProPresenterLiveApp.jsx`, `package.json`, `ThemedLyricStage.jsx`, `motionStudio.test.js`?**
  _High betweenness centrality (0.173) - this node is a cross-community bridge._
- **Why does `react` connect `ProPresenterLiveApp.jsx` to `package.json`, `SettingsView.jsx`, `ThemedLyricStage.jsx`, `MotionStudioView.jsx`, `motionCanvasEngine.js`?**
  _High betweenness centrality (0.100) - this node is a cross-community bridge._
- **Why does `MotionStudioView()` connect `MotionStudioView` to `MotionStudioView.jsx`, `motionCanvasEngine.js`, `whisperAligner.js`, `autoChoreographer.js`?**
  _High betweenness centrality (0.092) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `ProPresenterLiveApp()` (e.g. with `.clearSlideLayer()` and `.connect()`) actually correct?**
  _`ProPresenterLiveApp()` has 3 INFERRED edges - model-reasoned connections that need verification._
- **What connects `rawQuery`, `query`, `terms` to the rest of the system?**
  _222 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `propresenterThemeParser.cjs` be split into smaller, more focused modules?**
  _Cohesion score 0.05235103750237959 - nodes in this community are weakly interconnected._
- **Should `ProPresenterLiveApp.jsx` be split into smaller, more focused modules?**
  _Cohesion score 0.06447368421052632 - nodes in this community are weakly interconnected._