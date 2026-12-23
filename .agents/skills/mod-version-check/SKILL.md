---
name: mod-version-check
description: Step-by-step workflow for reviewing mod changes, bugfixes, and new features under `examples/*`: decides whether to bump `mod.json` `version`, checks `modloaderVersion` compatibility statically via `git show v<ver>:types/trafficity-mods.d.ts` + `tsc --noEmit`, flags runtime-only dependencies, and verifies tests before publishing via `mods-channel`.
---

# Mod Change, Version & Compatibility Check Workflow

Run this workflow whenever modifying a mod under `examples/*` (bugfixes, UI/CSS tweaks, new features, or new API usage).

## 1. Decide `mod.json` `version` Bump (Semver)

Always bump the mod's own `version` when releasing a change to users (the Registry tab and in-game `F9` `/api/mod-updates` detect updates strictly by semver):

- **Patch (`x.y.Z`):** bugfixes, rounding/formatting fixes, CSS tweaks, wording changes, internal refactors with no breaking changes.
- **Minor (`x.Y.0`):** new user-facing features, new optional `settings.toml` keys, new provided service methods.
- **Major (`X.0.0`):** breaking config/service changes or incompatible behavior changes.
- **Never** bump the modloader `package.json` `version` for a mod-only change.

## 2. Check `modloaderVersion` Statically (`git show` + `tsc`)

Test the mod's entry/source files against the `types/trafficity-mods.d.ts` from the **declared** `modloaderVersion` git tag (or the previous stable tag, e.g. `v1.4.6`, when checking if a bump is needed). Use `skipLibCheck: true` so pre-existing duplicate declarations in older `.d.ts` snapshots do not cause noise:

```bash
MOD_DIR="examples/trip-taxes-mod"   # change to target mod folder
TARGET_TAG="v1.4.6"                 # tag matching mod.json modloaderVersion (or older baseline)
SCRATCH="/tmp/tmod-compat-check"

rm -rf "$SCRATCH" && mkdir -p "$SCRATCH"
git show "${TARGET_TAG}:types/trafficity-mods.d.ts" > "$SCRATCH/old.d.ts"

# Collect all non-test JS/MJS files in the mod
MOD_FILES=$(find "$MOD_DIR" -maxdepth 3 -type f \( -name "*.js" -o -name "*.mjs" \) ! -name "*.test.mjs" | sort | sed 's/^/"/;s/$/",/' | sed '$s/,$//')

cat > "$SCRATCH/tsconfig.json" <<EOF
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "allowJs": true,
    "checkJs": true,
    "strict": false,
    "skipLibCheck": true,
    "noEmit": true
  },
  "files": [
    "$SCRATCH/old.d.ts",
    $(echo "$MOD_FILES" | sed "s|^\"|\"$PWD/|")
  ]
}
EOF

npx tsc -p "$SCRATCH/tsconfig.json"
STATUS=$?
rm -rf "$SCRATCH"
echo "Exit status: $STATUS"
```

### How to interpret the result
- **0 errors on `TARGET_TAG`:** the mod uses no newer public `TrafficityMods.*` / `game.*` APIs than `TARGET_TAG`. Do **not** bump `modloaderVersion` unless Step 3 applies.
- **Type errors on `TARGET_TAG`** (e.g., missing method like `game.isPaused`, missing event like `"worldLoad"`, or unknown option like `slot`): the mod **requires** a newer modloader. Re-run against the next tag/HEAD to confirm **0 errors** there, and set `modloaderVersion` to that minimum required base version (e.g., `"1.4.7"`).
- **If `TARGET_TAG` does not exist yet** (e.g. a brand-new unreleased `1.4.x` loader API): check against `types/trafficity-mods.d.ts` at `HEAD` and confirm `modloaderVersion` matches the upcoming base version in `package.json`.

## 3. Check What `tsc` Cannot See (Manual Gate)

Always scan `git diff -- "$MOD_DIR"` for dependencies invisible to `.d.ts` type signatures:

- **Runtime loader bugfixes:** does the fix rely on a behavior change in `runtime/loader.js` or `src/mod-api.cjs` whose TypeScript signature did not change? If yes, bump `modloaderVersion` to the base version containing that fix.
- **Direct game internals (`game.requireModule(...)`):** confirm any module keys/shapes used still match the tested game build (`trafficity.testedGameRelease` in `package.json`).
- **New `settings.toml` keys or CSS variables:** confirm defaults are safe when upgrading an existing user's `settings.toml` (remember `installModDirectory` / `syncExampleMods` preserves existing values).

## 4. Verify Tests & Report Decision

1. Run the mod's unit tests: `node --test "$MOD_DIR"/*.test.mjs`.
2. Run full repo checks when changing shared code or manifests: `npm test`.
3. End with a short 3-line summary:
   - **`version`:** old → new (patch/minor/major + reason)
   - **`modloaderVersion`:** kept at `X.Y.Z` or bumped to `A.B.C` (backed by `tsc` output + runtime check)
   - **Notes:** any compatibility caveat, `skipLibCheck` finding, or whether the mod is ready for `mods-channel` / `registry.json`.
