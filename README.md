<p align="center">
  <img src="assets/logo512.png" alt="Trafficity Mod Manager" width="128" />
</p>

<h1 align="center">Trafficity Mod Manager</h1>

<p align="center">
  <a href="https://github.com/dyri0n/trafficity-mod-manager/actions/workflows/ci.yml"><img src="https://github.com/dyri0n/trafficity-mod-manager/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="https://github.com/dyri0n/trafficity-mod-manager/releases/latest"><img src="https://img.shields.io/github/v/release/dyri0n/trafficity-mod-manager" alt="Release" /></a>
  <a href="https://github.com/dyri0n/trafficity-mod-manager/releases"><img src="https://img.shields.io/github/downloads/dyri0n/trafficity-mod-manager/total?color=brightgreen" alt="Downloads" /></a>
</p>

<p align="center">
  A lightweight Mod Manager, in-game Mod Loader (<code>F9</code>), and desktop companion app for <strong>Trafficity</strong> (Steam App ID <code>5185750</code>). Works on <strong>Windows</strong> and <strong>Linux (Steam Proton / Wine)</strong>.
</p>

---

## Table of Contents

- [Showcase](#showcase)
- [Requirements](#requirements)
- [Quick Start (Players)](#quick-start-players)
- [Installing & Managing Mods](#installing--managing-mods)
- [Where Are My Mods & Saves Stored?](#where-are-my-mods--saves-stored)
- [After a Steam Game Update](#after-a-steam-game-update)
- [Uninstalling (Return to Vanilla)](#uninstalling-return-to-vanilla)
- [Troubleshooting & Reporting Bugs](#troubleshooting--reporting-bugs)
- [Included Example Mods](#included-example-mods)
- [For Modders & Developers](#for-modders--developers)

---

## Showcase

### Desktop App

#### Health Check & 1-Click Patch
<p align="center">
  <img src="assets/gifs/6-health-and-patch.gif" alt="Health Check and 1-Click Patch" width="760" />
</p>

#### Enabling Mods & Visual Settings (`settings.toml`)
<p align="center">
  <img src="assets/gifs/7-mods-and-settings.gif" alt="Enabling Mods and Editing Settings" width="760" />
</p>

#### Community Registry (1-Click Install)
<p align="center">
  <img src="assets/gifs/8-community-registry.gif" alt="Community Registry 1-Click Install" width="760" />
</p>

#### Mod Studio (Create, Configure & Package Mods)
<p align="center">
  <img src="assets/gifs/9-mod-studio.gif" alt="Mod Studio Create and Package Mods" width="760" />
</p>
<p align="center">
  <img src="assets/gifs/mod-studio-demo.gif" alt="Mod Studio Demo Workflow" width="760" />
</p>

### In-Game (`F9` Menu & Included Mods)

#### In-Game Mod Menu (`F9`)
<p align="center">
  <img src="assets/gifs/4-menu.gif" alt="In-Game F9 Mod Menu" width="420" />
</p>

#### Eco-Scrubber Air Purifier (Custom Building)
<p align="center">
  <img src="assets/gifs/3-scrubber.gif" alt="Eco-Scrubber Air Purifier Cleaning Pollution" width="760" />
</p>

#### Toolbelt Hotkeys & Controls (`1–0`, `Q`, `E`)
<p align="center">
  <img src="assets/gifs/5-bindings.gif" alt="Toolbelt Hotkeys and Bindings" width="760" />
</p>

#### Undo & Click-and-Drag Placement
<p align="center">
  <img src="assets/gifs/1-undo.gif" alt="Undo and Click-and-Drag Placement" width="760" />
</p>

#### Full Redo Support
<p align="center">
  <img src="assets/gifs/2-redo.gif" alt="Redo Support" width="760" />
</p>

---

## Requirements

- **Trafficity** installed via Steam (`App ID 5185750`).
- **Node.js 18+** installed and available on your system `PATH` ([nodejs.org](https://nodejs.org/)).
- **Windows:** Windows 10/11 (64-bit) — portable release includes the compiled Qt6 desktop app (`trafficity-mod-manager.exe`).
- **Linux:** 64-bit Linux running Trafficity via Steam Proton — portable release includes the desktop app (`trafficity-mod-manager`). *(If building from source instead of using a portable release, Qt6 + CMake are also required; see [`DEVELOPMENT.md`](DEVELOPMENT.md).)*

---

## Quick Start (Players)

### 1. Download & Install
1. **Close Trafficity** if it is currently running.
2. Download the latest portable release from **GitHub Releases**:
   - **Windows:** `trafficity-mod-manager-windows-x64.zip`
   - **Linux:** `trafficity-mod-manager-linux-x64.tar.gz`
3. Extract the archive to any folder you like (for example `C:\Tools\TrafficityModManager` or `~/Applications/trafficity-mod-manager`).
4. Launch the Mod Manager:
   - **Windows:** Double-click `trafficity-mod-manager.exe`.
   - **Linux:** Run `./trafficity-mod-manager` (or double-click it in your file manager).

### 2. Patch the Game (First-Time Setup)
1. Confirm your Trafficity installation is detected at the top of the window (and **Health Check** is green).
2. Click **Patch Game**.
   - This backs up the original game archive to `resources/app.asar.bak`, injects the mod loader, and installs the bundled example mods.
3. *(Optional)* Click **Add Desktop Shortcut** to create a desktop launcher with the app icon (and app-menu entry on Linux).
4. Click **Open Game** (or launch Trafficity from Steam).
5. Once in-game, press **`F9`** to open the in-game Mod Manager drawer.

> **Important:** Always **close Trafficity** before clicking **Patch Game**. Patching `app.asar` while the game is still running can cause corrupted characters if you reload in-game.

---

## Installing & Managing Mods

### Install Community Mods
1. Open the **Community Registry** tab in the Mod Manager desktop app.
2. Browse verified community mods and click **Install**, or paste a direct `.zip` release URL.
   > **Security note:** Mods execute JavaScript inside Trafficity. Only install mods from the verified Community Registry or from authors you trust.

### Enable, Disable & Reload In-Game (`F9`)
- Press **`F9`** while playing to open the in-game Mod Manager drawer.
- Toggle mods on or off and check for any missing dependencies (highlighted in red).
- Click **Reload Game** in the `F9` drawer to apply changes without restarting Steam.

### Configure Mod Settings (`settings.toml`)
- Mod settings are configured **inside the Mod Manager desktop app** (click **Settings** next to any mod that has a `settings.toml`), or by editing `settings.toml` directly inside that mod's folder.
- *(Note: `settings.toml` is not edited inside the `F9` in-game drawer.)*
- **After saving settings**, reload or restart the game to apply them.

### Updating Trafficity Mod Manager (Opt-In)
- Inside the desktop app, click **Check Updates** (or check **Auto-check updates** to check automatically on startup).
- On portable Windows/Linux releases, clicking **Update Now** downloads the verified release archive, checks its SHA-256, updates the app files without touching your `mods/` folder, and relaunches.
- If a Steam game update ships before the Mod Manager is updated, Trafficity displays a fullscreen **Modloader Version Mismatch** notice with **Close Game** and **Continue Anyway**.

---

## Where Are My Mods & Saves Stored?

Mods and `mods-config.json` live next to your Trafficity saves so Steam updates never wipe them:

- **Windows:** `%APPDATA%\Trafficity\mods\` (usually `C:\Users\<You>\AppData\Roaming\Trafficity\mods\`)
- **Linux (Steam Proton):** `~/.local/share/Steam/steamapps/compatdata/5185750/pfx/drive_c/users/steamuser/AppData/Roaming/Trafficity/mods/`

You can jump straight to this folder anytime using the **Open Mods Folder** button in the desktop app or inside the `F9` drawer.

---

## After a Steam Game Update

Steam updates replace Trafficity's `resources/app.asar`, which temporarily disables the mod loader while **keeping all of your mods and `settings.toml` configs intact**.

To re-enable mods after an update:
1. Close Trafficity.
2. Open **Trafficity Mod Manager**.
3. Click **Patch Game** (this refreshes `app.asar.bak` with the new game version and re-applies the mod loader).
4. Launch Trafficity.

---

## Uninstalling (Return to Vanilla)

1. Close Trafficity.
2. Open **Trafficity Mod Manager** and click **Restore** (reverts `resources/app.asar` from `app.asar.bak`).
   - *Alternative:* In Steam, right-click **Trafficity → Properties → Installed Files → Verify integrity of game files**.
3. *(Optional)* To remove all mods and mod configs, delete the `mods/` folder and `mods-config.json` from the Trafficity AppData directory above, then delete the extracted Mod Manager folder.

---

## Troubleshooting & Reporting Bugs

- **Game installed in a custom Steam library:** Set the `TRAFFICITY_GAME_DIR` environment variable to your Trafficity folder (or pass `--game-dir <path>` via CLI).
- **Garbled / binary symbols after clicking Reload Game:** This happens if `Patch Game` was run while Trafficity was still open. Close Trafficity completely and launch it again.
- **Game won't start or a mod crashes:**
  1. Run **Health Check** in the desktop app to verify hooks, manifests, and dependencies.
  2. Disable recently added mods in the desktop app (or delete their folder from `mods/`).
  3. To restore vanilla immediately, click **Restore** or verify game files in Steam.
- **Reporting a bug:** Attach your session log (`mods/logs/latest.log`) and, if the game crashed, the newest `mods/logs/crash-*.log` file.

---

## Included Example Mods

Bundled in `examples/` and synced automatically when patching (user `settings.toml` edits are preserved):

- **`toolbelt-hotkeys-mod`:** Numbered `1`–`9`/`0` toolbelt slot badges and hotkeys, mouse wheel tool cycling + `Ctrl+Scroll` zoom, `Alt+1`/`2`/`3` speed controls, `Q` delete toggle + `Shift+Del` traffic eraser, context-aware `E` property shift, idle right-click pan, `Shift+Right-Click` rectangle delete, drag-and-drop placement, and Mouse Back/Forward Undo & Redo.
- **`redo-mod`:** Standalone Redo stack (`Ctrl+Y` / `Ctrl+Shift+Z`) with SFX and `"redo"` inter-mod service.
- **`snap-perf-fix-mod`:** Caches road-snap and placement queries to reduce roundabout and road-snapping lag.
- **`measuring-grid-mod`:** Togglable world measuring grid (`Alt+G`) calibrated to road spacing (`3u`) and lane width (`20u`), adjustable density (`[` / `]`), and optional grid snapping (`Alt+S`).
- **`eco-scrubber-mod`:** Custom `"eco-scrubber"` air-purifier tower with 2.5D procedural extrusions, `450u` cyan radius ring, pollution map overlay, clicked building efficiency stats, and configurable settings in `settings.toml`.
- **`traffic-lights-mod`:** Single-turn connection coloring and individual turn toggles (solid front, white-striped left, black-striped right) plus phase-offset green-wave traffic light syncing.
- **`trip-taxes-mod`:** Grants city money when vehicles complete round-trip journeys, scaled by trip category (`commercial`, `industrial`, `acrossMap`, `goodsDelivery`) and trip satisfaction, with an optional income HUD.
- **`dev-bridge-mod`** *(opt-in developer mod, disabled by default)*: Live console log streaming, remote JS eval, and stdio MCP server for mod developers.
- **`dev-telemetry-mod`** *(opt-in developer mod, disabled by default)*: Detailed building satisfaction breakdown (`current`, `target`, `velocity`) inside `BuildingViewPanel`.

---

## For Modders & Developers

- **Write & Publish Your Own Mod:** [`MODDING.md`](MODDING.md)
- **Full `TrafficityMods` API Reference:** [`docs/api.html`](docs/api.html) (or click **API Docs** in the desktop app)
- **CLI, Building from Source & Contributing:** [`DEVELOPMENT.md`](DEVELOPMENT.md)
- **Native Game Keybindings:** [`GAME_BINDINGS.md`](GAME_BINDINGS.md)
- **API Roadmap & Internals:** [`ROADMAP.md`](ROADMAP.md) · [`docs/internals/README.md`](docs/internals/README.md)
