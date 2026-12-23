# AGENTS.md — Trafficity Reverse Engineering Findings & Repo Guide

This file documents the observed architecture of **Trafficity** (Steam App ID `5185750`, Build `26770952`, release `trafficity@1.0.0+5a84bc8003`), all findings discovered while developing mods, what can be built with the exposed systems, and repository conventions for `trafficity-mod-manager`.

---

## Target Game Findings (`Trafficity`)

- **Install Directory:** `~/.local/share/Steam/steamapps/common/Trafficity`
- **Packaging:** Windows x64 Electron PE (`Trafficity.exe`), application bundle in `resources/app.asar`, and unpacked native addon in `resources/app.asar.unpacked/node_modules/steamworks.js` (`steam_api64.dll`, `steamworksjs.win32-x64-msvc.node`).

### Electron Fuses (`Trafficity.exe`)
- `EnableEmbeddedAsarIntegrityValidation`: **disabled** (`not_enforced`) — `app.asar` can be modified and repacked without hash mismatches.
- `OnlyLoadAppFromAsar`: **disabled** (`not_restricted_to_app_asar`).
- `RunAsNode`: **enabled**
- `EnableNodeOptionsEnvironmentVariable`: **enabled**
- `EnableNodeCliInspectArguments`: **enabled**
- `GrantFileProtocolExtraPrivileges`: **enabled**
- `WasmTrapHandlers`: **enabled**

### Tech Stack (`package.json` & `app.asar`)
- **Bundler:** Parcel (`@parcel/bundler-default`, `sourceMap: false` for `default` target; hashed assets under `dist/`).
- **UI:** React 19 (`^19.1.0`), `chart.js` (`^4.5.1`), `react-chartjs-2` (`^5.3.1`).
- **Renderer & Audio:** PixiJS v8 (`^8.9.1`, separate `WebGLRenderer` and `WebGPURenderer` bundles), `@pixi/sound` (`^6.0.1`).
- **Simulation & Geometry:** `clipper2-ts` (`^2.0.1-18`), `polygon-clipping` (`^0.15.7`), `delaunator` (`^5.0.1`), `simplex-noise` (`^4.0.3`), `seedrandom` (`^3.0.5`), plus Web Workers (`car-worker`, `happiness-worker`, `pathfinding-worker`, `webworkerAll`).
- **Desktop / Steam / Telemetry:** `steamworks.js` (`^0.4.0`), `@sentry/browser` (`^10.78.0`).

### Electron Runtime & Server Details
- **`electron/main.js`:**
  - `BrowserWindow` uses `contextIsolation: true` and `nodeIntegration: false`.
  - `getDevUrl()` checks `--url=<url>` or `ELECTRON_START_URL` to load an external frontend URL (also skips `app.requestSingleInstanceLock()`).
  - Built-in DevTools shortcut: `Ctrl+Shift+J` pressed **5 times** consecutively within 1500 ms per press (`DEVTOOLS_PRESS_COUNT = 5`, `DEVTOOLS_PRESS_WINDOW_MS = 1500`).
  - Detects Proton/Wine via `process.platform === "win32" && Boolean(process.env.WINEPREFIX || process.env.STEAM_COMPAT_DATA_PATH)`.
  - **Proton/Wine `shell.openPath` Gotcha:** Calling `shell.openPath(dir)` under Proton/Wine triggers Wine's *"There is no Windows program configured to open this type of file"* dialog. Always guard `shell.openPath` behind `!isWine`, focus native folder opening on real Windows, and return `{ ok: false, wine: true, modsDir, hostPath }` (mapping `C:\` via `WINEPREFIX` or `Z:\` to the Linux host path) so the UI displays a copyable path banner instead.
- **`electron/preload.js`:** Exposes `window.trafficityDesktop` via `contextBridge` (including `setCrashAnnotation` added in Build `26765575` using `crashReporter.addExtraParameter("trafficity-mem", ...)`).
- **`electron/static-server.js`:** Serves `dist/` and `src/dev-saves/` on `http://127.0.0.1:<freePort>` with strict isolation headers:
  - `Cross-Origin-Opener-Policy: same-origin`
  - `Cross-Origin-Embedder-Policy: require-corp`
  - `Cross-Origin-Resource-Policy: same-origin`
  - Existing APIs: `/api/dev-saves`, `/api/player-settings`, `/api/autosave-registry`, `/api/player-saves`, `/dev-saves/<id>.json`.
- **`player-saves/store.js`:** `getPlayerSavesDir()` resolves `AppData/Roaming/Trafficity/saves` (overrideable via `TRAFFICITY_SAVES_DIR`).
- **`dist/index.html`:** Uses `<script type="importmap">` (`"a1e1R"` points to the hashed `Router.*.js`, lazy-imported by `transit-city-game.*.js` via module `brWFf`).

---

## Deep Engine & DOM Findings (Discovered While Building Mods)

### 1. Toolbar & UI DOM Structure (`RoadsToolbar` / `GameMultiButton`)
- `GameButton` wraps `GameMultiButton` (`cyWuI`), rendering:
  ```html
  <div class="game-multi-button game-multi-button-size-large ..." data-tutorial-target="...">
    <button type="button" class="game-multi-button-option [game-multi-button-option-selected]">
      <div class="game-button-icon-square">...</div>
      <div class="game-button-badge">...</div>
    </button>
  </div>
  ```
- **Critical DOM Gotcha:** `data-tutorial-target` lives on the outer `.game-multi-button` `<div>` (which only has hover tooltip handlers), while the React `onClick` handler lives on the inner `<button class="game-multi-button-option">`. Clicking the wrapper does nothing; always resolve the inner `<button>`.
- Toolbelt slots live in `.road-toolbar-buttons-row`, separated by `.road-toolbar-buttons-divider`, with compact tools (`rectangle-delete`, `traffic-eraser`, undo) inside `.road-toolbar-compact-tools`.
- Exhausted/0-count building slots carry class `building-toolbar-button--exhausted` on their `.game-multi-button` wrapper (and `disabled` when `isDisabled` is true).
- Secondary tool property panels (Curve Mode, Elevation, Angle Snapping, Grid Density, Roundabout Size, Delete Shape) toggle visibility via `.road-toolbar-controls-panel--visible`.
- **Map vs. UI Layering:** `#pixi` (`position: absolute; inset: 0`) holds the PixiJS map canvas and sits beneath all React toolbars, tooltips, and dialogs. Appending a `<canvas>` (`pointer-events: none`) inside `#pixi` renders strictly above the map and strictly below all game UI.

### 2. World Constants, Coordinates & Camera (`bTgKI`, `7EBLK`)
- **Road & World Scale (`bTgKI`):**
  - `LANE_POINT_SPACING = 3` world units (smallest road sampling/stretch step).
  - `LANE_WIDTH = 20` world units.
  - `SIDEWALK_WIDTH = 3`, `MIN_JUNCTION_CHOP_DISTANCE = 20`, `MINIMUM_TURN_RADIUS = 30`.
  - Screen ↔ World transform: `screenX = worldX * cameraZoom + mapContainer.position.x`, `screenY = worldY * cameraZoom + mapContainer.position.y`.
- **Pointer & Camera Handlers (`7EBLK`):**
  - `e1(ev, gameState)` runs at the start of every mouse/wheel event (`mousemove`, `mousedown`, `mouseup`, `click`, `contextmenu`, `wheel`).
  - `e5` (`mousedown`) starts native camera panning when `ev.button === 1` (`t.isCameraPanning = true`, `t.cameraPanLastScreen = { x, y }`), and `e8` (`mouseup`) stops it on `ev.button === 1`. Dispatching synthetic middle-mouse events lets mods reuse native panning smoothly.
  - `e9` (`handleWheel`) zooms on every `wheel` event not inside `.ui-wheel-scroll`, ignoring `ev.ctrlKey`. Intercepting `wheel` with `{ passive: false, capture: true }` allows separating scroll-wheel tool cycling from `Ctrl+Wheel` zoom.
  - `e4` (`handleClick`) confirms 2-point road placement (`startPoint` → confirm) using `t.highlightedPoint` (updated by `mousemove`) and 3-point grid placement (`firstPoint` → `secondPoint` → confirm).
  - `eX` (`toggleCurveMode`) natively cycles `areaDeleteShape` in `rectangle delete` and `roundaboutSize` in `place roundabout`, but otherwise unconditionally toggles `roadPlacementMode` even when no road tool is selected (and does not handle `grid` density).

### 3. Input Matching & Keybindings (`a8scP`, `GAME_BINDINGS.md`)
- Trafficity matches keys via `e.key.toLowerCase() === token` (plus `e.code === "Digit" + token` for `0–9`), blocks actions when `ctrlKey` / `metaKey` / `altKey` is held (`hasBlockingModifier`), and tracks held keys in `gameState.keysPressed`.
- OS/driver-level remappers (e.g., Kanata) rewrite keystrokes before Electron sees them.
- Full keybinding list is documented in [`GAME_BINDINGS.md`](GAME_BINDINGS.md).

### 4. Undo Journal Architecture & TDZ Gotcha (`f5Ojv`, `duUfw`, `6l6Hv`)
- Player actions wrapped in `runRecordedPlayerAction` (`duUfw`) record `{ subRecords, moneyDelta }` entries into a per-`SaveState` `WeakMap` history (`getUndoHistory(saveState)`), capped at 20 entries.
- `confirm` sub-records store `createdLaneSections` (`{ id, links, coords }`, **without** `points`), `removedLaneSections` (with `points.withoutLocks()`), junctions, intersections, and `before`/`after` link diffs.
- Replaying Redo via `applyUndoSubRecord` requires snapshotting live `laneSections` (`live.points.withoutLocks()`), `junctions`, and `intersections` from `gameState.saveState` **before** `undoLastAction` deletes them.
- `undoLastPlayerAction` (`eQ`) plays `"placeRoad"` SFX (`lVhdV.playUiSfx`) **outside** `undoLastAction`; direct calls to `applyUndoSubRecord` must call `playSfx("placeRoad")` explicitly.
- **Parcel TDZ Gotcha:** Parcel hoists `Object.defineProperty(exports, "undoLastAction", { get: () => fn })` at the top of `f5Ojv` before `let fn = ...` at the bottom. Any event dispatched synchronously at the top of `f5Ojv` will throw `ReferenceError` if listeners read `exports.undoLastAction`. Always defer with `queueMicrotask(...)`.

### 5. Roundabout / Autoconnect Snap Lag Root Cause (`aYVZj`, `hkRbw`, `cbJhu`)
- `getNearestLaneCreationPoint` (`aYVZj`) runs every Pixi ticker frame with no memoization across unchanged frames.
- Inside `aYVZj`, when hovering a `"midpoint"` fails `ef` (`!action.exists || draftJunctionsOverlapAdjacentOnSameLane`), helper `em` searches **30 points backward and 30 points forward**, invoking full `getRoadConstructionAction` (arc generation + junction geometry + `getConstructionOverlaps` + glue recovery) **up to 61 times in a single animation frame**, plus per-frame `console.log("junction midpoint snap", ...)` in `ea`.
- Bounding/striding `em` (e.g., `maxSteps = 5, stride = 3`) + memoizing `getNearestLaneCreationPoint` by quantized world coords, `worldRevision`, road def, elevation, placement mode, angle snap, shift state, and `startPoint` eliminates the frame drops.

### 6. Parcel Update History & Resilience
- **Build `26757030` (`a7671b7e7a`):** Added `computeAreaDeletionCrossableRefund` (`bTgKI`), junction passing-path loop checks (`8Wq5B`), lane token frontage/congestion split (`5pxKp`, `aFL2A`), and renamed `f5Ojv`'s `undoLastAction` alias `k` → `T`.
- **Build `26765575` (`b15972261c`):** Added buildings facing/interacting with junction mouths (`5Maft`, `Ql8Cr`, `803W5`, `d1gNk`, `ipWDw`, `hBiFw`, `6l6Hv`), `placement.road.trafficLightsInFrontOfBuilding` (`1gskn` / `4aR6e`), and renderer Crashpad memory annotations (`preload.js` `setCrashAnnotation`, `lDHat`).
- **Build `26770952` (`5a84bc8003`):** Added `electron/renderer-freeze-watch.js` (unresponsive/GPU frame-stall watch with synchronous Steam overlay fallback via `store.js` `disableSteamOverlaySettingSync` and a 2 s rAF probe in `preload.js`) and glue-along/road-split module `aebgq` (`Router.cd259386.js`). All 9/9 hardened regex hooks passed with zero code changes.
- **Build `34b3cf6d3f` (`trafficity@1.0.0+34b3cf6d3f`, `Router.89d029ab.js`):** Added `electron/steam-overlay-gpu-fallback.js` (Steam overlay `--in-process-gpu` WARP fallback when ANGLE/D3D11 init fails, preventing loading-screen WebGL hangs). All 9/9 hardened regex hooks passed with zero code changes.
- **Build `6969441617` (`trafficity@1.0.0+6969441617`, `Router.8fc9524d.js`):** Updated simulation/pathfinding/keep-clear modules (`23yKB`, `3ma0f`, `ipWDw`, `jr3rt`, `32ZRr`, `fldJX`, `3rH81`, `1Lwfl`, `kPe38`, `4rdeQ`, workers `car-worker.28a3b082.js`, `happiness-worker.c64b5b7b.js`, `pathfinding-worker.b3556765.js`) and added `8Cnjy` (`createResidentCar`) + `j3N6S` (`logTrafficEraserSend`, `getRecentTrafficEraserSends`). All 9/9 hardened regex hooks and all loader/worker Parcel module IDs passed with zero code changes.
- **Build `fac0c09939` (`trafficity@1.0.0+fac0c09939`, `Router.0a35584b.js`):** Added `98TgQ` (`IS_BETA_BUILD`, `isSaveIncompatibleWithThisBuild`) and updated 16 modules (save/menu `8GfQx`, `2yd5D`, `30GNH`, parking garage keep-clear `2R9yh`, `d1gNk`, workers/pathing `kPe38`, `ipWDw`, placement/undo `6l6Hv`, `6whda`, `gh1Od`, `f5Ojv`; workers `car-worker.5c5d810f.js`, `happiness-worker.174021de.js`, `pathfinding-worker.9d1ecf8b.js`; `electron/*.js` unchanged). All 9/9 hardened regex hooks and all loader/worker Parcel module IDs passed with zero code changes.
- **Build `9b9bf105a8` (`trafficity@1.0.0+9b9bf105a8`, `Router.1d8f90ea.js`):** Updated 17 modules (0 new, 0 removed; traffic/lane-switching `ipWDw`, `ctjqx`, `32ZRr`, `23yKB`, `1Lwfl`, `8Cnjy`, `9ppyn`, `8Cwgl`, error diagnostics `kSknl`, `k6ahc`, `4vUOS`, `g91Tp`, `kPe38`, UI `6zlnf`, `4j4D5`, `gCciw`, `gNrZw`; workers `car-worker.7d5ddfaf.js`, `happiness-worker.b25951a8.js`, `pathfinding-worker.bd748de6.js`; `electron/*.js` unchanged). All 9/9 hardened regex hooks and all loader/worker Parcel module IDs passed with zero code changes.
- **Build `1c19679d1d` (`trafficity@1.0.0+1c19679d1d`, `Router.91b56336.js`):** Updated 7 modules (0 new, 0 removed; routing/pathing `cTLaq`, lock sets `jOOvi`, save/autosave `8GfQx`, workers `kPe38`, error reporting `kSknl`, menu `gCciw`, `gNrZw`; workers `car-worker.0e55b45c.js`, `happiness-worker.db171322.js`, `pathfinding-worker.c2d4b659.js`; `electron/*.js` unchanged). All 9/9 hardened regex hooks and all loader/worker Parcel module IDs passed with zero code changes.
- **Build `77f3b25c56` (`trafficity@1.0.0+77f3b25c56`, `Router.76b8397e.js`):** Updated 3 release/Sentry metadata modules (`kSknl`, `gCciw`, `gNrZw`), `electron/main.js` (`16314->14719`), and workers (`car-worker.25398697.js`, `happiness-worker.da50c961.js`, `pathfinding-worker.1f7feb1b.js`; 0 new/removed modules). All 9/9 hardened regex hooks and all loader/worker Parcel module IDs passed with zero code changes.
- **Build `69b06d11dd` (`trafficity@1.0.0+69b06d11dd`, `Router.c478bb1f.js`):** Shipped multi-lane spiral roundabouts on main (23 new modules incl. `bmPnh`, `j3khD`, `2K2g6`, `8hD7M`, `fa9ZT`, `kYLtD`, `3cout`, `bdPU4`, `dOmrx`, `9iowL`, `lBT7r`, `5ZcMV`, `jPlMh`, plus 3 roundabout dev-saves), made single-lane delete the default delete mode (`9Y361`, `Gdjf7`, `kNkm4`, `AD9ap`, `1Pv9c`, `9GSC6`), and updated 55 modules across pathfinding/lane merging/rendering/performance (`23yKB`, `idH0H`, `j5TIF`, `aYVZj`, `6l6Hv`, `7EBLK`, `f5Ojv`, workers `car-worker.83f4349b.js`, `happiness-worker.c89f7c37.js`, `pathfinding-worker.3ec46691.js`; 0 removed modules; `electron/*.js` unchanged). All 9/9 hardened regex hooks and all loader/worker Parcel module IDs passed with zero code changes.
- **Build `e21286ff41` (`trafficity@1.0.0+e21286ff41`, `Router.dda19bdb.js`):** Added resident ID range/overflow guards (`d5YNy` `dropResidentsWithOutOfRangeIds`, `av77f` `allocateResidentIdOrWarn`) and updated 13 modules (roundabout surface/graphics `dOmrx`, `lBT7r`; resident buffers/spawning `1Lwfl`, `6whda`, `9JYQM`; building footprint `d3foG`; router/save/input `4ZnLW`, `4j4D5`, `8GfQx`, `7EBLK`; Sentry/menu `kSknl`, `gCciw`, `gNrZw`; workers `car-worker.ed325fce.js`, `happiness-worker.8ce24ace.js`, `pathfinding-worker.b599807f.js`; 0 removed modules; `electron/*.js` unchanged). All 9/9 hardened regex hooks and all loader/worker Parcel module IDs passed with zero code changes.
- **Build `07f3ce4a8f` (`trafficity@1.0.0+07f3ce4a8f`, `Router.2fbef894.js`):** Added `15KFz` (`ExitGameDialog`, `GraphicsLostDialog`) and updated `6l6Hv` (`confirmDraftConstruction`), `4j4D5`, `4aR6e` (`LOCALISATION_STRINGS`), boot bundle `transit-city-game.c7b2407b.js`, and workers (`car-worker.bc2585ab.js`, `happiness-worker.9776af5d.js`, `pathfinding-worker.5992fecf.js`; 0 removed modules; `electron/*.js` unchanged). All 9/9 hardened regex hooks and all loader/worker Parcel module IDs passed with zero code changes.
- **Rule:** Never hardcode single-letter minified variable names in `patchRouterSource`. Use regex captures (`$1`, `$2`, ...) and run `verifyRouterHooks` after patching so missing hooks fail fast on future game updates.

---

## What Can Be Built With Everything Exposed

1. **Custom Controls, Hotkeys & Pointer Workflows:** Capture-phase keyboard/mouse/wheel hooks (`bindKey`, `onMouse`), toolbelt slot selection & wheel cycling, context-aware property toggles, synthetic pan/drag/click workflows, and mouse side-button actions.
2. **World-Space Visual Overlays & Measuring Tools:** `<canvas>` overlays mounted inside `#pixi` synced 1:1 with `game.getCameraState()` (`mapContainer.position`, `cameraZoom`) and calibrated to `LANE_POINT_SPACING` (`3u`) and `LANE_WIDTH` (`20u`), plus custom HUD widgets via `addOverlay`.
3. **Custom Snapping & Placement Helpers:** Wrapping `game.getSnapApi().snapModule.getNearestLaneCreationPoint` to add grid snapping, custom snap filters, or performance memoization/throttling.
4. **Undo/Redo & State-Mutation Tools:** Wrapping `game.getUndoApi().undoModule` (`undoLastAction` / `applyUndoSubRecord`) and reading `gameState.saveState` (`laneSections`, `junctions`, `intersections`, `buildings`, `money`, `worldRevision`).
5. **Audio & UI Feedback Mods:** Triggering native UI SFX (`"click"`, `"placeRoad"`, `"placeBuilding"`, `"buildingRowCount"`, `"cityLevelUnlockReady"`) via `game.playSfx(name)`, injecting CSS stylesheets (`mod.json` `styles`), and annotating toolbar buttons with badges/hints.
6. **Modular / Shared Library Mods:** Composing multi-mod ecosystems using `dependencies` / `optionalDependencies` topological load ordering, `TrafficityMods.provide(name, api)` / `use(name)`, `TrafficityMods.extendGame(methods)`, and arbitrary Parcel module access via `game.requireRouterModule(id)`.
7. **Save & Scenario Mods:** Leveraging Trafficity's plain-JSON dev-saves and local HTTP APIs (`/api/dev-saves`, `/api/player-saves`, `/api/mods/config`) alongside per-mod persisted configs (`getConfig` / `setConfig`).

---

## Repo Architecture & Conventions

- **`src/patch.mjs`:** Idempotent ASAR patcher (`npm run patch` / `npm run restore`). Always calls `asar.uncache(asarPath)` before extracting and after repacking/restoring, writes to `${asarPath}.tmp` before renaming, cleans up `${tempAsar}.unpacked`, refreshes `app.asar.bak` whenever patching an unpatched stock `app.asar`, copies `src/mod-api.cjs`, `src/toml.cjs`, and `runtime/loader.js`, and verifies all `REQUIRED_ROUTER_HOOKS` via `verifyRouterHooks`.
- **`src/mod-api.cjs` & `src/toml.cjs`:** Resolves `mods/` next to `saves/` (`AppData/Roaming/Trafficity/mods` or `TRAFFICITY_MODS_DIR`), reads/writes per-mod `settings.toml` (falling back to `mods-config.json`), exposes `gameRelease`, `forkedFrom`/`lineage`, and sets COOP/COEP/CORP isolation headers on every response.
- **`src/registry.mjs`, `src/mod-tools.mjs`, & `src/health.mjs`:** Pure-Node ZIP installer/packager, `registry.json` fetcher with local fallback, mod scaffolding (`scaffoldMod`), forking (`forkMod` with `forkedFrom`/`lineage`), `.tmod-origin.json` unedited-mod hash tracking, LSP workspace type provisioning (`jsconfig.json` + `.tmod-types/trafficity-mods.d.ts`), and environment/mod health check (`npm run health`).
- **`runtime/loader.js` & `types/trafficity-mods.d.ts`:** Loaded synchronously before `/transit-city-game.*.js`, resolves dependencies topologically, loads mods sequentially via `await import(...)` (invoking `export default` when present), exposes `window.TrafficityMods` (`buildings.register` / `CustomBuilding` for main-thread + worker custom buildings, `game.on(...)`, `worldToScreen` / `screenToWorld` / `configureSnapSearch`), isolates overlay pointer events, and mounts the `F9` Mod Manager UI with inline `settings.toml` controls.
- **`docs/api.html` & `MODDING.md`:** Standalone HTML API reference (no emojis, no external dependencies) and mod-authoring guide.
- **Tests:** Run `npm test` (`tsc -p jsconfig.json --noEmit` + `node --test test/*.test.mjs examples/*/*.test.mjs`) and `npm run test:ui` (`./bin/trafficity-mod-manager --self-test`).
- **Game Keybindings Reference:** See [`GAME_BINDINGS.md`](GAME_BINDINGS.md).

### Branching & Release Flow (`main` vs `beta`)
- **Two always-live branches:** `main` (stable) and `beta` (rolling beta integration).
- **Rolling beta releases:** Push/merge upcoming features and fixes to `beta` (PRs for beta features should target `beta`). `.github/workflows/release-mods.yml` automatically builds portable Linux/Windows bundles, stamps `<base>-beta.<N>` into the staged `package.json`, and publishes a GitHub Pre-release (`v<base>-beta.<N>`, `prerelease: true`, `make_latest: false`) without affecting `releases/latest` or stable users. Include `[skip release]` in a commit message on `beta` for doc-only updates that should not cut a new pre-release.
- **Opt-in beta auto-updates:** Testers enable **Beta updates** in the Qt6 UI (or run `node src/updater.mjs --check --channel beta`) to get 1-click updates across `-beta.N` builds and seamlessly graduate onto stable `v<base>` once promoted. The Qt6 UI syncs this preference to `mods-config.json` (`betaUpdates`), which in-game `/api/update-status` reads so prereleases are only surfaced when opted in. Both `src/updater.mjs` and `src/mod-api.cjs` filter release tags to semver (`^v?\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$`, `per_page=30`) so mod-only releases (e.g. `mod-<id>-vX.Y.Z`) never affect modloader update checks. In-game `GET /api/mod-updates[?refresh=1]` checks installed mods against remote `main/registry.json` (never local-only, 15 min cache in `mod-registry-cache.json`) and surfaces per-mod update badges in the `F9` drawer.
- **Independent mod-only updates (`mods-channel`):** Pushing changes under `examples/**` to `main` (or dispatching `.github/workflows/release-mod-channel.yml`) runs `src/mod-channel.mjs --plan`, tests/zips only official registered mods whose `mod.json` `version` exceeds `registry.json` as `<dir>-v<ver>.zip`, uploads them to the single rolling non-latest release `mods-channel` (zero new tags), and commits the updated `registry.json` entries back to `main` with `[skip ci] [skip release]`.
- **Promoting `beta` → `main` (stable release):** Merge `beta` into `main` (`git checkout main && git merge --no-ff beta`), tag `v<base>` (`git tag -a v<base> -m "Release v<base>"`), and push `main` + tag (which publishes the stable Latest Release and auto-closes linked `fixes #N` issues). Then bump `package.json` on `beta` to the next target version and continue committing on `beta`.

## Live Inspection Command Map (`dev-bridge`)

When `dev-bridge` is enabled in the running game, prefer `npm run dev-console` / `npm run dev-eval` (or the `npm run mcp` server) instead of asking the user to copy/paste snippets into DevTools:

- **Tail live game/mod console logs:**
  - `npm run dev-console -- --tail 50` (recent lines) or `npm run dev-console -- --follow` (stream)
- **Read passive disk & crash logs (`mods/logs/`, works even after a crash or with `dev-bridge` off):**
  - `npm run logs -- --tail 80` (`latest.log`) or `npm run logs -- --crashes` (latest `crash-*.log` snapshot)
- **Camera & world-space cursor coordinates:**
  - `npm run dev-eval "game.getCameraState()"` (also shows `cursorWorldX` / `cursorWorldY` if present or combine with mouse hit-testing)
- **Building under cursor / selected building & exact satisfaction:**
  - `npm run dev-eval "(() => { const gs = game.getGameState(); const id = gs?.selectedBuildingId ?? Object.values(gs?.saveState?.buildings || {})[0]?.id; return id ? { id, satisfaction: game.getBuildingSatisfaction(id) } : null; })()"`
- **Sample `pollutionGrid` around a building (e.g. `eco-scrubber`):**
  - `npm run dev-eval "(() => { const gs = game.getGameState(); const g = gs.saveState.pollutionGrid; const s = Object.values(gs.saveState.buildings).find(b => b.type === 'eco-scrubber'); if (!s) return null; const cx = Math.floor(s.footprint.centerX / 80), cy = Math.floor(s.footprint.centerY / 80), w = g.getGridWidth(); return { cell: [cx, cy], value: g.pollutionValues[cy * w + cx] }; })()"`
- **Inspect Router modules (`game.MODULES`) without hardcoding hashes:**
  - `npm run dev-eval "Object.fromEntries(Object.entries(game.MODULES).map(([k, v]) => [k, Object.keys(game.requireModule(k) || {})]))"`
