---
trigger: always_on
---

# Mod Versioning & Compatibility Rule

Whenever you modify a mod under `examples/*` (bugfix, UI/CSS tweak, or new feature):

1. Follow the `mod-version-check` skill (`.agents/skills/mod-version-check/SKILL.md`):
   - Decide whether to bump `mod.json`'s `version` (patch for bugfixes/copy/CSS, minor for new features/settings, major for breaking changes). Do **not** bump `package.json` for mod-only changes.
   - Check `modloaderVersion` statically by running `tsc --noEmit` (`skipLibCheck: true`) on the mod against `git show v<modloaderVersion>:types/trafficity-mods.d.ts` (and `HEAD` if it fails), plus inspect the diff for runtime-only `runtime/loader.js` / `src/mod-api.cjs` fixes or `game.requireModule(...)` changes that `.d.ts` cannot detect.
   - Only bump `modloaderVersion` when the mod actually requires a newer modloader API or runtime fix.
2. Run the mod's tests (`node --test examples/<dir>/*.test.mjs`) before finishing and report the `version` / `modloaderVersion` decision concisely.
