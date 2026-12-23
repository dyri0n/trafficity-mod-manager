# Writing Mods for Trafficity

Mods are folders inside Trafficity's `mods/` directory containing a `mod.json` manifest, an ES-module JavaScript entry (`mod.js`), optional CSS (`styles`), and optional TypeScript declarations (`types.d.ts`) for IDE autocomplete.

## 1. Anatomy of a Mod

```text
my-mod/
  mod.json       # Required manifest (id, name, version, entry, forkedFrom, ...)
  mod.js         # Entry ES module (export default function(modApi, game))
  style.css      # Optional stylesheet injected into <head>
  settings.toml  # Optional user-editable settings (editable in the Mod Manager desktop UI or on disk)
  types.d.ts     # Optional LSP type extensions (never name this mod.d.ts)
```

### `mod.json`

```json
{
  "id": "my-mod",
  "name": "My Mod",
  "version": "1.0.0",
  "modloaderVersion": "1.4.4",
  "author": "You",
  "description": "What the mod does.",
  "dependencies": [],
  "optionalDependencies": ["redo-mod"],
  "entry": "mod.js",
  "styles": ["style.css"]
}
```

- `dependencies` / `optionalDependencies`: Loaded before your mod in topological order so `mods.use("<service>")` is ready when your `mod.js` runs.

---

## 2. How to Use the Public API

Write your mod entry as an `export default` function (or read `window.TrafficityMods` directly):

```js
/**
 * @param {TrafficityModsApi} modApi
 * @param {TrafficityGameFacade} game
 */
export default function initializeMod(modApi, game) {
  const modConfig = modApi.getConfig("my-mod", { showBanner: true });
  game.on("ready", () => {
    if (modConfig.showBanner) {
      modApi.addOverlay("my-mod", `<div>Ready!</div>`);
    }
  });
}
```

### Core Mod Loader API (`modApi`)

- **`modApi.bindKey(combo, handler)`**
  - *What it represents:* A capture-phase keyboard shortcut registry attached to `window`.
  - *What it does:* Intercepts key presses before Trafficity's own handlers run, ignoring editable inputs (`<input>`, `<textarea>`) and synthetic keys. Returning anything other than `false` consumes the key so the base game won't also react; returning `false` lets Trafficity handle it natively. Returns an unsubscribe function `() => void`.
  - *How to use it:*
    ```js
    modApi.bindKey("Alt+1", () => game.setSpeed("pause"));
    modApi.bindKey("e", () => (game.isIdle() ? true : false)); // block when idle, pass through otherwise
    ```

- **`modApi.onMouse(type, handler, options)`**
  - *What it represents:* A capture-phase pointer/mouse/wheel listener (`"mousedown"`, `"mousemove"`, `"mouseup"`, `"wheel"`, `"contextmenu"`).
  - *What it does:* Fires before Trafficity's canvas listeners and automatically skips synthetic events dispatched by `game.sendSyntheticMouse` / `game.sendSyntheticWheel` so mods never trigger their own remaps in a loop. Returns an unsubscribe function `() => void`.
  - *How to use it:*
    ```js
    modApi.onMouse("wheel", (wheelEvent) => {
      if (wheelEvent.ctrlKey) return; // let zoom work
      wheelEvent.preventDefault();
      game.cycleToolbeltSlot(wheelEvent.deltaY > 0 ? 1 : -1);
    }, { passive: false });
    ```

- **`modApi.addOverlay(id, content, options?)`** / **`game.getUiContainer(slot)`**
  - *What it represents:* A managed DOM container (`<div id="tmod-overlay-<id>">`) mounted either in `document.body` or inside one of Trafficity's native HUD containers (`game.UI_CONTAINERS`: `"top-right"`, `"top-left"`, `"top-center"`, `"toolbar"`, `"pill-dock"`, `"map"`).
  - *What it does:* Mounts or updates your custom HUD HTML or `Node` and automatically stops `mousedown`, `mouseup`, `pointerdown`, `pointerup`, `click`, `dblclick`, `contextmenu`, and `wheel` propagation so clicking or scrolling your overlay **won't interact with things behind the UI**. Passing `{ slot: "top-right" }` stacks your card cleanly inside Trafficity's top-right column (below Next Level Requirements with the native 8px gap) and automatically re-attaches it if the game UI remounts across saves. Passing `{ dock: true }` is shorthand for `{ slot: "pill-dock" }`.
  - *How to use it:*
    ```js
    const panel = document.createElement("div");
    panel.innerHTML = `<button id="my-btn">Toggle</button>`;
    panel.querySelector("#my-btn").addEventListener("click", () => game.cancel());
    modApi.addOverlay("my-hud", panel, { slot: "top-right" });
    ```

- **`modApi.getConfig(id, defaults)` / `await modApi.setConfig(id, config)`**
  - *What it represents:* Your mod's persisted configuration store.
  - *What it does:* `getConfig` returns saved values from your mod's `settings.toml` (or `mods-config.json` if there is no `settings.toml`) merged over `defaults`. `setConfig` persists updated values via `POST /api/mods/config`.
  - *How to use it:*
    ```js
    const modConfig = modApi.getConfig("my-mod", { speed: 2, showHud: true });
    await modApi.setConfig("my-mod", { ...modConfig, speed: 4 });
    ```

- **`modApi.provide(name, api)` / `modApi.use(name)`**
  - *What it represents:* A lightweight inter-mod service locator.
  - *What it does:* Lets a library mod register a named API (`provide`) so other mods that declare it in `dependencies` / `optionalDependencies` can look it up (`use`, returning `null` if not installed or disabled).
  - *How to use it:*
    ```js
    // In provider mod:
    modApi.provide("redo", { redo: () => true, canRedo: () => false });
    // In consumer mod:
    const redoService = modApi.use("redo");
    redoService?.redo();
    ```

### Game Facade (`game`)

- **`game.on(event, handler)`**
  - *What it represents:* High-level game lifecycle and state-change event emitter (`"ready"`, `"worldLoad"`, `"cursorModeChange"`, `"viewChange"`, `"worldChange"`, `"roadPlaced"`).
  - *What it does:* Emits `"ready"` once `gameState` / `undoModule` are initialized (or via microtask if already ready), emits `"worldLoad"` whenever a city `saveState` is loaded or switched, and lazily watches cursor mode, view mode, `worldRevision`, and undo entries only while listeners are subscribed. Returns an unsubscribe function `() => void`.
  - *How to use it:*
    ```js
    const stopWatching = game.on("cursorModeChange", (mode, previousMode) => {
      console.log("Tool changed:", previousMode, "->", mode);
    });
    ```

- **`game.*` helpers**
  - *What they represent:* A stable wrapper over Trafficity's DOM toolbar, camera/world projection, audio, and internal Parcel modules.
  - *What they do:*
    - **Toolbar & actions:** `pressButton`, `isButtonSelected`, `getToolbeltSlots`, `selectToolbeltSlot`, `cycleToolbeltSlot`, `watchToolbelt`, `addSlotBadge`, `addButtonHint`, `setSpeed`, `undo`, `cancel`, `playSfx`.
    - **State, building & environment helpers:** `getGameState`, `isPaused`, `isModalOpen`, `isUiTarget`, `isDarkMode`, `onThemeChange`, `getCursorMode`, `getCursorState`, `isIdle`, `getCameraState`, `worldToScreen`, `screenToWorld`, `getConstants`, `getZoomAwareStrokeWidth`, `createGraphics`, `createDashedCircle`, `getBuildingDefinition`, `getBuildingSatisfaction`, `getPollutionConfig`, `getPollutionGrid`, `refreshPollutionOverlay`, `setSelectionRadiusRing`, `addBuildingTooltipLine`, `addBuildingViewPanelSection`, `onPollutionDiffusion`, `getMoney`, `addMoney`, `getAllJourneys`, `getJourneyCarType`, `onJourneyComplete`, `getEditingIntersection`, `getTrafficLightStatus`, `setTrafficLightPhase`, `refreshTrafficLightCircles`, `allocateIntersectionPhaseId`, `syncIntersectionWorld`, `getGameRelease`.
    - **Synthetic input & advanced internals:** `sendSyntheticMouse`, `sendSyntheticWheel`, `getUndoApi`, `getSnapApi`, `configureSnapSearch`, `hookRoadSnap`, `hookRoundaboutPlacement`, `hookRoadPlacement`, `hookUndo`, `hookModuleExport`, `MODULES`, `requireModule`, `requireRouterModule`.
  - *Typed module lookup (`game.requireModule`):* Prefer the high-level `game.*` helpers above for common tasks. When you do need raw module exports, `game.requireModule("CAMERA")` is fully typed in `types/trafficity-mods.d.ts` (`TrafficityModuleMap`). See [`docs/api.html`](docs/api.html#modules) and [`docs/internals/README.md`](docs/internals/README.md).

- **`modApi.buildings`** (`CustomBuilding`, `register`, `get`, `list`)
  - *What it represents:* A declarative custom-building registry that injects new building types into both Trafficity's main-thread Parcel modules (`4nkf2`, `aUbb1`, `fFJcz`, `jnB0a`, `2cbpn`, `6whda`, `gh1Od`, `XfMqf`) and isolated simulation Web Workers (`car-worker`, `happiness-worker`, `pathfinding-worker`).
  - *How to use it:* Call `modApi.buildings.register(config)` (or `new modApi.buildings.CustomBuilding(config)`) during mod setup, before a map loads so worker hooks apply cleanly:
    ```js
    modApi.buildings.register({
      type: "my-mod:cafe",
      name: "Corner Cafe",
      buildingCategory: "commercial", // "residential" | "commercial" | "office" | "industrial"
      buildingColors: ["#e07a5f", "#f4f1de"],
      width: 100,
      depth: 90,
      parkingSpaces: [20, 50, 80],    // or garage: { entrance, exit, effectiveCapacity }
      vanCapacity: 1,
      pollutionOutput: "none",        // "none" | "low" | "medium" | "high"
      defaultQuota: 2,                // auto-grants toolbar quota on world load
      getExtrusions: (w, d) => [
        {
          points: [
            { x: 6, y: 20, height: 28 },
            { x: 6, y: d - 6, height: 28 },
            { x: w - 6, y: d - 6, height: 28 },
            { x: w - 6, y: 20, height: 28 },
          ],
          roofDarkness: 0,
          colorIndex: 0,
        },
      ],
      onPlace: (gameState, buildingRecord) => { /* custom behavior */ },
    });
    ```
  - *Key attributes & constrained options:*
    - **Categories (`buildingCategory`):** `"residential"` | `"commercial"` | `"office"` | `"industrial"`.
    - **Pollution (`pollutionOutput`):** `"none"` | `"low"` (`0.55`) | `"medium"` (`0.65`) | `"high"` (`0.75`).
    - **Resources (`inputs` / `outputs` / `truckCapacity`):** `"food"` | `"copper"` | `"iron"` | `"steel"` | `"cpg"`.
    - **Terrains (`requiredTerrain` / `forbiddenTerrain`):** `"water"` | `"land"` | `"mountain"` | `"void"` | `"sand"` | `"grass"` | `"wasteland"` | `"deepwasteland"` (`mineTerrain`: `"mountain"` | `"water"`).
    - **Parking vs. Garage:** `parkingSpaces: number[]` (X-offsets along frontage) or `garage: { entrance, exit, effectiveCapacity }` (mutually exclusive).
    - **Vehicles & Simulation:** `vehicles` (`{ cars: N }` | `{ trucks: { [res]: N } }` | `{ vans: { [res]: N } }`), `needsVisited` (`boolean`), `satisfactionWeight` (`number`), `defaultQuota` (`number`).
    - **Lifecycle Hooks:** `onPlace(gameState, building, ctx, self)`, `onDelete(gameState, building, self)`, `onSelect(gameState, building, self)`, `onRenderWorld(parts, building, gameState, pixi, self)`.
    - **Inspection:** `modApi.buildings.get(type)` returns the registered `CustomBuilding` or `null`; `modApi.buildings.list()` returns all registered instances.

### Direct `globalThis.__trafficity*` Access

We recommend starting with `modApi` and `game.*` because they are the simplest, cleanest way to write a mod and stay compatible across game updates. That said, if you know what you're doing and want direct access to the underlying `globalThis.__trafficity*` bridges populated by [src/patch.mjs](src/patch.mjs), they remain available at runtime.

---

## 3. Example Mods Walkthrough

- **[`examples/toolbelt-hotkeys-mod`](examples/toolbelt-hotkeys-mod/mod.js)**:
  - Uses `game.watchToolbelt(...)`, `game.addSlotBadge(...)`, `game.addButtonHint(...)`, and `game.getCursorState()`.
  - Reads configurable keybindings from [`settings.toml`](examples/toolbelt-hotkeys-mod/settings.toml) via `modApi.getConfig("toolbelt-hotkeys")`.
  - Binds `1`–`0`, `Alt+1`/`2`/`3`, `q`, `e` (conditional pass-through), and mouse wheel/drag/side-button shortcuts.
  - Consumes `modApi.use("redo")` when `redo-mod` is enabled.
- **[`examples/redo-mod`](examples/redo-mod/mod.js)**:
  - Waits for `game.on("ready", ...)` and reads `game.getUndoApi()` to wrap `applyUndoSubRecord` / `undoLastAction` and maintain a Redo stack.
  - Plays `"placeRoad"` SFX via `game.playSfx(...)` and exposes `{ redo, canRedo, clear }` via `modApi.provide("redo", ...)`.
  - Declares its service type in [`types.d.ts`](examples/redo-mod/types.d.ts) so dependent mods get autocomplete on `modApi.use("redo")`.
- **[`examples/measuring-grid-mod`](examples/measuring-grid-mod/mod.js)**:
  - Uses `game.hookRoadSnap(...)`, `game.getCameraState()`, and `game.getConstants()` (`laneWidth`, `lanePointSpacing`) to render a world-aligned grid canvas and optional grid snap.
  - Mounts its HUD via `modApi.addOverlay(...)` so clicking HUD buttons never triggers road placement.
- **[`examples/snap-perf-fix-mod`](examples/snap-perf-fix-mod/mod.js)**:
  - Uses `game.configureSnapSearch({ maxSteps, stride, suppressLog })` alongside composable `game.hookRoadSnap(...)`, `game.hookRoundaboutPlacement(...)`, and `game.hookRoadPlacement(...)` LRU memoization.
- **[`examples/eco-scrubber-mod`](examples/eco-scrubber-mod/mod.js)**:
  - Registers a custom `"eco-scrubber"` building via `modApi.buildings.register(...)` with 2.5D cylindrical/terraced extrusions, configurable `[section]` settings in [`settings.toml`](examples/eco-scrubber-mod/settings.toml), area pollution scrubbing (`game.onPollutionDiffusion` + `game.refreshPollutionOverlay`), a cyan dashed preview/selection ring (`game.setSelectionRadiusRing`), a dynamic toolbar tooltip (`game.addBuildingTooltipLine`), and clicked-building efficiency stats (`game.addBuildingViewPanelSection`).
- **[`examples/trip-taxes-mod`](examples/trip-taxes-mod/mod.js)**:
  - Subscribes to `game.onJourneyComplete(...)`, scales payouts by `journeyCategory` and `satisfaction` using `settings.toml`, credits funds via `game.addMoney(...)`, and renders a live session tax counter with `modApi.addOverlay(...)`.
- **[`examples/dev-bridge-mod`](examples/dev-bridge-mod/mod.js)** *(opt-in developer mod, disabled by default)*:
  - Streams live console logs to `/api/dev/console/push` (readable via `npm run dev-console -- --follow`) and polls `/api/dev/eval/poll` so CLI/agents can evaluate JS snippets inside the live renderer (`npm run dev-eval "game.getCameraState()"` or `npm run mcp`).
- **[`examples/dev-telemetry-mod`](examples/dev-telemetry-mod/mod.js)** *(opt-in developer mod, disabled by default)*:
  - Uses `game.addBuildingViewPanelSection(...)` and `game.getBuildingSatisfaction(buildingId)` to render exact overall satisfaction and factor breakdowns (`current`, `target`, `velocity`) when clicking any building, plus a toggleable (`Alt+P`) Pollution-view cell overlay showing resultant pollution values per grid cell.

## 4. `settings.toml`, Scaffolding, Forking & Publishing

- **Settings (`settings.toml`):** Declare `[settingKey]` tables with `label`, `description`, `type` (`"boolean"`, `"number"`, `"string"`, `"select"`), `min` / `max` (for `"number"`), `options` (for `"select"`), and `value` (or flat `key = value`). Editable directly on disk or in the **Mod Manager desktop UI** (**Settings** button next to the mod; changes apply on game reload). *(Not editable inside the `F9` in-game drawer.)*
- **Create, Fork & Zip:** Use the **Mod Studio** tab in the desktop app (or `npm run new-mod <id>`, `npm run fork-mod <mod>`, `npm run pack-mod <dir>`). Forked mods automatically record `forkedFrom` and `lineage` traceback metadata in `mod.json` and `registry.json` exports, and unmodified mods are marked **Unedited** until you customize `mod.js`, `mod.json`, or `style.css`.
- **Publishing to the Community Registry (`registry.json`):**
  1. Reset any personal test/save data in `settings.toml` to clean defaults and verify `mod.json` has `id`, `name`, `version`, `modloaderVersion`, and `entry`.
  2. Run `npm run pack-mod <mod-dir>` (or **Pack & Publish** in Mod Studio) to produce `<id>.zip` and print its `sha256` + `registry.json` snippet.
  3. Upload `<id>.zip` as a public **GitHub Release** asset in your repository (use the direct `releases/download/<tag>/<file>.zip` URL — **never** a `github.com/.../blob/main/...` HTML page link).
  4. Add the JSON entry (including `"sha256"` and `"downloadUrl"`) to `registry.json`, verify `JSON.parse` succeeds, and open a Pull Request.

---

## 5. LSP, Autocomplete & Extending Types

- Repo-wide JS LSP is configured in [`jsconfig.json`](jsconfig.json) with base types in [`types/trafficity-mods.d.ts`](types/trafficity-mods.d.ts).
- When installing mods via `npm run install-mod` (or `src/registry.mjs`), `jsconfig.json` and `.tmod-types/trafficity-mods.d.ts` are also provisioned in your `mods/` folder.
- To add types for a service or `extendGame()` helper in your mod, create `types.d.ts` (never `mod.d.ts`, which shadows `mod.js`):

```ts
export {};

declare global {
  interface TrafficityServices {
    myService: {
      ping(): string;
    };
  }
  interface TrafficityGameFacade {
    myHelper(): void;
  }
}
```

For the full API reference, open [`docs/api.html`](docs/api.html) (or click **API Docs** in `npm run app`).

---

## 6. Debugging Mods

- **Health Check & Manifest Validation:** Run `npm run health` (or click the **Health** badge in the desktop UI) to verify `app.asar` hooks, `mod.json` syntax, `settings.toml`, missing `entry`/`styles` files, and `dependencies`.
- **Passive Session & Crash Logs (Always On):** The loader automatically writes logs to `mods/logs/latest.log` and crash snapshots to `mods/logs/crash-*.log`. Read them anytime from CLI with `npm run logs` or `npm run logs -- --crashes`.
- **Live CLI / Agent Debugging (`dev-bridge-mod`):** Enable `dev-bridge-mod` to stream live logs (`npm run dev-console -- --follow`), evaluate JS directly inside the running game (`npm run dev-eval "game.getCameraState()"`), or connect an MCP client (`npm run mcp`) without opening DevTools.
- **In-Game Console & Live Inspection:** Prefix logs with your mod ID (`console.log("[my-mod]", ...)`). In DevTools / the renderer console, inspect loaded mods and live state directly:
  ```js
  TrafficityMods.getMods();
  TrafficityMods.game.getCursorMode();
  TrafficityMods.game.getCameraState();
  TrafficityMods.game.getUndoApi();
  ```
- **Missing Dependencies or Load Errors:** Press `F9` in-game — mods with invalid manifests or missing required dependencies are highlighted in red with the exact reason.
- **Fast Iteration:** After editing `mod.js` or `style.css` in your `mods/` folder, click **Reload Game** inside the `F9` drawer to reload without restarting Steam.
- **Type & Unit Checks:** Run `npm run typecheck` (`tsc -p jsconfig.json --noEmit`) to catch typos against [`types/trafficity-mods.d.ts`](types/trafficity-mods.d.ts), and `node --test` on your `mod.test.mjs` file with mocked `window`/`document` globals.
