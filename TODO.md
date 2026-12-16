# Trafficity Mod Manager — TODO

Separated into **User Requirements** (gameplay, mods, UX, and player-facing bugfixes) and **Technical Requirements** (modloader APIs, engine/worker plumbing, and engineering audits from [`ROADMAP.md`](ROADMAP.md)).

---

# Part A — User Requirements (Gameplay, Mods & UX)

## 1. Player-Facing Bugfixes

- [x] **Reload Game — Binary / Symbol Screen** ([`05-reload-binary-screen.md`](docs/internals/05-reload-binary-screen.md))
  - Relaunch Electron cleanly via `original-fs` `mtimeMs`/`size` detection (`releaseSingleInstanceLock` + `app.relaunch(); app.exit(0);`) when `resources/app.asar` changed on disk while the game was open.
- [x] **Redo Mod — Building Support** ([`06-redo-buildings.md`](docs/internals/06-redo-buildings.md))
  - Make Redo work for building placement and deletion (`"buildings placed"` / `"buildings deleted"`), not just roads.
- [x] **Eco-Scrubber — Mitigation Model & Smooth Overlay** ([`07-pollution-propagation-scrubber.md`](docs/internals/07-pollution-propagation-scrubber.md))
  - Mitigate pollution (`effective = Math.max(0, raw - scrubStrength)`) instead of acting as a hard sink ("sumidero"), so `low`/`medium` polluters are fully cleared while `high` polluters propagate excess `(high - ecoscrub)` outward as a low-pollution cloud.
  - Confirm adjacent building air-quality satisfaction improves as expected.
  - Replace blocky `80x80` cyan squares in the Pollution map view with a smooth circular/diverging mask (`red → light red → no color → light cyan → cyan`), `900u` default radius, and cosine outer-half falloff.
- [x] **Snap Perf Fix — Multilane-to-Multilane Road Lag** ([`08-multilane-road-lag.md`](docs/internals/08-multilane-road-lag.md))
  - Eliminated frame drops when connecting multilane roads by optimizing `5sqN2.assignCrossableLockIndices` (AABB + spatial hash grid), deferring preview lock assignment until commit (`6l6Hv`), memoizing `WppSZ.getConstructionOverlaps`, and fixing `placementCache` keys.

## 2. Planned Gameplay Features & Mods

### Traffic & Roads
- [ ] **Traffic Light Surgical Expansion** ([`09-traffic-lights-internals.md`](docs/internals/09-traffic-lights-internals.md), [`10-road-placement-constraints.md`](docs/internals/10-road-placement-constraints.md))
  - Create manual, more complex signalized intersection layouts and custom phases beyond default placement constraints.
- [ ] **Lane Typing**
  - Restrict allowed turn directions per lane (left / straight / right / highway), especially for unsignalized junctions that currently lack turn-direction controls.
- [x] **Traffic Light Syncing** *(Implemented in `examples/traffic-lights-mod` alongside Single-Turn Coloring & expanded turn HUD, both toggleable via `settings.toml`)*
  - Synchronize phase offsets (green waves) with graceful `1.5s` amber lead-in across linked intersections.
- [ ] **Real Highway Speeds**
  - Distinct, realistic highway speeds integrated with lane typing.

### Economy & Routing Tools
- [x] **Round-Trip Taxes (Income)** *(Implemented in `examples/trip-taxes-mod` + `game.onJourneyComplete` / `game.getAllJourneys` / `game.getJourneyCarType` / `game.addMoney`)*
  - Earn money when vehicles complete round trips.
- [ ] **Round-Trip Visualization & Trip Simulator**
  - Fix round-trip visualization so it displays **both** outbound and return legs (not only one way).
  - Add an optional simulation mode to trigger a single round trip and focus/follow only that trip.
- [ ] **Full Area Round-Trip Mapping & Diagnostics**
  - Select an area of roads and map every valid/invalid way a car can traverse it.
  - Flag invalid junctions, roundabout vs. sidelane preferences, and other routing behaviors.

## 3. UX & Companion App Parity
- [x] **Modloader Auto-Updater (In-Game Passive Notice)**:
  - *(Phase 1 & 2 done: `checksums.txt` in release CI, `src/updater.mjs --check`/`--apply`, and 1-click **Update Now** in Qt6 UI with `git pull` fallback.)*
  - Added passive update notice (`GET /api/update-status` with 6h cache, `#tmod-update-banner` in `F9`, emerald pulsating marquee pill in shared `#tmod-pill-dock`, and `#tmod-vmn-update-hint` on the mismatch screen).
- [ ] **In-Game `F9` Drawer & Qt6 UI Parity**
  - Add inline `settings.toml` editing in the `F9` drawer, clearer error feedback, keyboard accessibility, and responsive layout fixes across `ui/Main.qml` and the `F9` drawer.
- [ ] **Accessibility & Visual Customization**
  - UI zoom/scale control, font-weight/high-contrast options, and dark-mode theme support for mod overlays/menus.

## 4. Big Plans (Long-Term Gameplay Systems)
- [ ] **Recreation Metric**
  - Parks, stadiums, and landmarks as a city happiness/satisfaction dimension, including parking lot and pathway integration.
- [ ] **Pathways & Life on Foot**
  - Dedicated pedestrian pathways and on-foot travel/commuting simulation.

---

# Part B — Technical Requirements (Modloader APIs, Plumbing & Audits)

## 1. Bugfix Implementation Plumbing
- [x] **Reload / ASAR Change Detection (`src/patch.mjs`, `electron/main.js`)**
  - Record `app.asar` `mtimeMs` & `size` at startup via `original-fs`; on `reload-game` IPC, release single-instance lock and call `app.relaunch(); app.exit(0);` if changed.
- [x] **Undo/Redo Building Sub-Records (`examples/redo-mod/mod.js`)**
  - Invert `"buildings placed"` ↔ `"buildings deleted"` in `buildRedoSubRecord`, preserving original building/laneSection IDs for `history.renames` remapping; added unit tests.
- [x] **Raw vs. Mitigated Pollution Buffer (`examples/eco-scrubber-mod/mod.js`, `runtime/loader.js`)**
  - Separated raw `gs8fX` diffusion from mitigated output written to `pollutionGrid.pollutionValues`, calibrated against `derivedStartCutoff: 0.2` / `derivedFullCutoff: 0.4` (`0.36 / 0.46 / 0.56`), with `game.reapplyPollutionMitigation()` and cosine outer-half falloff.
- [x] **Road Placement Cache & Lock/Overlap Optimization (`examples/snap-perf-fix-mod/mod.js`, `runtime/loader.js`)**
  - Dropped `saveState.money` from `placementCache`, quantized `"absolute"` `endPoint` coordinates by zoom step, replaced `5sqN2.assignCrossableLockIndices` with spatial-hashed + AABB-culled lock assignment, deferred preview locks until `6l6Hv.confirmDraftConstruction`, and memoized `WppSZ.getConstructionOverlaps`.

## 2. Modloader API Roadmap (`ROADMAP.md`)

### Phase 1 — Asset, Image & Audio Injection (`v1.5.x`)
- [ ] **HTTP Asset Overrides & MIME Completeness (`src/mod-api.cjs`)**: Add `.mp4`, `.webm`, `.woff`, `.woff2`, `.jpg`, `.jpeg`, `.gif`, `.wasm` to `MIME_TYPES`; support declarative `"assetOverrides"` in `mod.json` (music, SFX, logos, fonts, videos, dev-saves).
- [ ] **Loader Asset & Sprite Helpers (`runtime/loader.js`)**: Add `mods.getAssetUrl(modId, relativePath)`, optional `"preload"` scripts, and promote `spriteUrl` / `spritePadding` / `spriteFlipY` from [`docs/internals/02-custom-building-prototype.mjs`](docs/internals/02-custom-building-prototype.mjs) into `mods.buildings`.
- [ ] **Audio Facade (`mods.audio`)**: Expose `registerSfx`, `replaceUiSfx`, `replaceAmbient`, and `playCustomSfx` over `8thuK` + `fifBi`.

### Phase 2 — UI, Theme, Menus & i18n APIs (`v1.6.x`)
- [ ] **Internals Research**: Document `dD8nW`, `h6eat`, `30GNH` (`GameMenuOverlay`), `cnx0j` (`GameDialog`), and game CSS custom properties in `docs/internals/`.
- [x] **Dark-Mode Theme Hooks (`runtime/loader.js`)**: Implemented `game.isDarkMode()` and `game.onThemeChange(handler)` (`THEME: "dD8nW"` + `html.dark-mode` observer).
- [x] **Game-Update Mismatch Notice & Auto-Updater (`runtime/loader.js`, `src/updater.mjs`, `ui/`)**: Added fullscreen `Modloader Version Mismatch` notice (`TESTED_GAME_RELEASE`), `checksums.txt` in release CI, opt-in auto-update check, and 1-click **Update Now** (`--apply --pid`) with `git pull` fallback.
- [x] **Readable Game Module Catalog & Update Diff (`src/module-catalog.mjs`)**: Added `npm run catalog-modules` (`docs/internals/module-catalog.md`) and `npm run diff-update`.
- [ ] **UI Zoom, Menus & i18n (`mods.ui` / `mods.i18n`)**: Expose `setUiScale(factor)`, `registerMenuEntry`, `openModal`, and `mods.i18n.addStrings(lang, map)`.

### Phase 3 — Progression, Economy & Environment APIs (`v1.7.x`)
- [x] **Money & Journey Tracking Helpers (`runtime/loader.js`)**: Implemented `game.getMoney()`, `game.addMoney()`, `game.getAllJourneys()`, `game.getJourneyCarType()`, and `game.onJourneyComplete()`.
- [ ] **Progression (`mods.progression`)**: Expose `game.on("levelUpReady" | "levelUp")` wrapping `aigC5`, plus helpers for `tileUnlockCount`, `cumulativeBuildingCount`, and `SCENARIOS` pack rewards.
- [ ] **Environment & Simulation Metrics (`mods.environment`)**: Clean read/write helpers for `pollutionGrid` (`d9GJQ`, `5x7Vi`), `carNoiseGrid`, building happiness (`iPSQw`), and live `trafficFlow` / `totalSatisfaction`.

### Phase 4 — Roads, Traffic, Camera & Terrain APIs (`v1.8.x`)
- [ ] **Camera & Undo Gaps**: Add `game.setCameraState(x, y, zoom)` and custom undo sub-record registration helper.
- [ ] **Terrain Queries (`mods.terrain`)**: Expose `getTerrainAt(worldX, worldY)` via `70dcm` and tile-unlock helpers.
- [ ] **Traffic & Simulation Controls (`mods.traffic`)**: Live car counts/congestion (`gy5Fo`, `1Lwfl`), car color/speed hooks (`jwrek`, `84pTe`), vehicle inspect/purge, and custom worker message hooks.
- [x] **Road & Traffic-Light Helpers (`game.MODULES` & `game.getTrafficLightStatus` / `setTrafficLightPhase` / `getEditingIntersection`)**: Exposed `INTERSECTION_METADATA` (`5TAGW`), `TRAFFIC_LIGHT_HELPERS` (`dcoVe`), `INTERSECTION_CONNECTIONS` (`cC9cU`), `INTERSECTION_GRAPHICS` (`gm1Xv`), `INTERSECTION_PATHS` (`hC3Yz`), and live traffic-light status/phase helpers.

## 3. Engineering & Quality Audits (`ROADMAP.md`)
- [ ] **Security & Trust-Boundary Audit**: *(Done: zip-bomb/uncompressed-size/entry-count limits & symlink guards in `extractZipBuffer` (`src/registry.mjs`), `Origin`/`Host` validation on `POST /api/mods/*` & `/api/dev/*` (`src/mod-api.cjs`). Remaining: `sha256` hashes for built-in entries in `registry.json`, `innerHTML`/XSS audit in `F9` drawer (`runtime/loader.js`), and URL/path sanitization in `ui/Backend.cpp`.)*
- [ ] **Steam-Update Resilience Audit**: Audit all 9 regex hooks in `src/patch.mjs`, all `ROUTER_MODULES` + `WORKER_MODULES` IDs, and DOM selectors; extend `verifyRouterHooks` / `npm run health` to verify `ROUTER_MODULES` and `WORKER_MODULES` against live `app.asar`.
- [ ] **Runtime Performance & Memory Leak Audit**: Revoke `URL.createObjectURL` blobs in `PatchedTrafficityWorker`, scope `watchToolbelt`'s `MutationObserver`, skip redundant `measuring-grid` rAF redraws when camera is stationary, profile `eco-scrubber`, and move `computeModCodeHash` off the Qt6 GUI thread in `ui/Backend.cpp`.
- [ ] **Cross-Platform & Failure-Mode Audit (Windows, Linux, Proton/Wine)**: Handle locked `app.asar` while Trafficity is running on Windows, spaces/Unicode in Steam paths, missing/corrupt `app.asar.bak`, offline registry fallback, and mod load-error isolation.
- [ ] **Over-Engineering, Duplication & Dead-Code Audit**: Deduplicate shared logic between C++ and JS (e.g. `computeModCodeHash`), prune unused exports/files, and reconcile doc-vs-feature drift.
