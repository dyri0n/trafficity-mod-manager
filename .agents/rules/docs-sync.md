---
trigger: always_on
---

# Documentation Sync Rule

Whenever you modify a core file (`src/**`, `runtime/**`, `ui/**`, `examples/**`, `package.json`, `.github/**`) or introduce/change an API, CLI command, UI workflow, or game-hook pattern:

1. Check and update all affected documentation files before finishing:
   - `README.md` (features, CLI commands, UI workflows, setup)
   - `MODDING.md` (mod authoring patterns, examples, `settings.toml`, types)
   - `docs/api.html` (public `TrafficityMods` / `game` APIs; keep emoji-free)
   - `types/trafficity-mods.d.ts` (TypeScript/LSP declarations & JSDoc)
   - `AGENTS.md` / `GAME_BINDINGS.md` (repo architecture, game build history, keybindings)
2. `package.json` is the single source of truth for `version` and `trafficity.testedGameRelease`. Whenever either changes, run `npm run sync-version` to propagate updates to `package-lock.json`, `runtime/loader.js`, `examples/*/mod.json`, and official `registry.json` entries (the Qt6 UI and unit tests read `package.json` automatically; rebuild the UI via `npm run build:ui` when `version` changes).
3. Run `npm test` (which includes `tsc -p jsconfig.json --noEmit`) after documentation and type updates.
