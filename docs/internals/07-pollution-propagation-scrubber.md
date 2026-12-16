# 07 — Pollution Propagation & Eco-Scrubber Containment Behavior

## Question Confirmed
**Yes — polluting buildings propagate pollution concentrically outward from their center cell.**

## Verified Game Mechanics (`Router.dda19bdb.js`)
- **Grid & Constants (`d9GJQ`, `7VBKL`)**:
  - `POLLUTION_CELL_SIZE = 80` world units (`ParallelPollutionGrid` backed by a `SharedArrayBuffer` `Float32Array` shared with `happiness-worker`).
  - `dropOffRate = 0.0325 / 1.2 ≈ 0.02708` per cell.
  - Overlay & happiness cutoffs: `derivedStartCutoff = 0.20` (0% red / 0% penalty), `derivedFullCutoff = 0.40` (100% red / max penalty), linear ramp in between.
  - Equilibrium visible radii (`(E - 0.20) / dropOffRate * 80`): `low` (`0.55`) ≈ **1034u**, `medium` (`0.65`) ≈ **1329u**, `high` (`0.75`) ≈ **1625u**.
  - Polluting buildings (`4nkf2`): `small-industrial` (`low`), `medium-industrial` / `food-factory` / `copper-mine` / `iron-mine` / `copper-product-factory` (`medium`), `steel-mill` (`high`).
- **Tick Loop Order**:
  1. Every 30 simulation ticks (unpaused): `gs8fX.updatePollutionDiffusion(saveState.pollutionGrid)` and `updatePollutionDiffusion(saveState.carNoiseGrid)`.
     - Propagates to neighbors within `dx, dy ∈ [-2..2]` (excluding corners `|dx|===2 && |dy|===2`), i.e., **at most 2 cells (`160u`) per diffusion step**:
       ```js
       u = c - cellDistance * dropOffRate
       o[h] = Math.max(o[h], u - r[h])
       ```
     - Decays each cell by `Math.min(c, 0.01)` per step.
     - Uses `Math.max`, so stacking multiple polluters does **not** sum above `0.75`.
  2. **Every simulation tick (immediately after diffusion)**: `5x7Vi.updatePollutionFromBuildings(saveState)` raises each polluter's **single center cell** `(centerX, centerY)` to `MINIMUM_POLLUTION_BY_OUTPUT[output]` (`0.55 / 0.65 / 0.75`) via `Math.max`.
     - Because `5x7Vi` runs *after* `gs8fX` and on all 29 ticks in between, a polluter's center cell always displays `0.55 / 0.65 / 0.75` even inside a scrubber, while surrounding cells hold the mitigated values.
  3. `5JbRC.updateBuildingHappinessValues(saveState, dt)` reads `pollutionValues` directly.
- **Map View Modes (`saveState.viewMode`, exposed as `game.VIEWS` / `game.getViewMode()` / `game.on("viewChange")`)**:
  - `"normal"`, `"pollution"`, `"car-noise"`, `"street-noise"`, `"highway-noise"`, `"traffic-jam-noise"`, `"traffic-flow"`, `"happiness"`, `"awaiting-first-trip"`.
  - Visibility toggled on `layers.pollutionViz`, `layers.carNoiseViz`, `layers.streetNoiseViz`, `layers.highwayNoiseViz`, `layers.trafficJamNoiseViz`.

## Why Eco-Scrubber Stops Outward Propagation Completely
In [`examples/eco-scrubber-mod/mod.js`](../../examples/eco-scrubber-mod/mod.js):
1. `scrubPollutionAroundBuildings` runs immediately after `updatePollutionDiffusion`.
2. It protects only the polluter's single center cell `(px, py)` and scrubs all surrounding cells within `450u` (`~5.6` cells) in-place.
3. Because `gs8fX` only diffuses `<= 2` cells (`160u`) per step, any pollution diffusing out of `(px, py)` into adjacent cells is absorbed/clamped before the next diffusion step can carry it past the `450u` radius.
4. This happens even with **`high` polluters (`0.75`)**: because emissions originate from a single center cell and step outward cell-by-cell, in-place scrubbing acts as a **hard sink ("sumidero")** that swallows the cloud before it can escape.
5. When the scrubber is removed, pollution resumes diffusing concentrically outward from `(px, py)` step by step.

## Intended Design Goal (Mitigation, Not a Sink)
The goal of `eco-scrubber` is to **mitigate** pollution, **not** act as a hard sink that traps all emissions at the source.

### Target Propagation Model
> For every point where pollution propagates, if it falls inside an Eco-Scrubber's area, reduce its pollution level by the scrubber's configured strength (`effective = Math.max(0, rawPollution - totalScrubStrength)`).

Expected behavior with a default `medium` scrubber (`strength = 0.65` or tuned relative to `derivedStartCutoff = 0.2` / `derivedFullCutoff = 0.4`):
- **`low` (`0.55`) & `medium` (`0.65`) polluters**: `raw - strength <= 0`, so 1 scrubber fully neutralizes their pollution (same as before).
- **`high` (`0.75`) polluters**: 1 scrubber should **not** completely block propagation — the excess (`high - ecoscrub`) should pass through and propagate outward as a **reduced / low-pollution cloud** instead of being swallowed at the center. Overlapping 2+ scrubbers reduces the remaining cloud further to `0`.

### Implemented Solution (`runtime/loader.js`, `examples/eco-scrubber-mod/mod.js`)
- `runtime/loader.js` maintains a per-`pollutionGrid` `WeakMap` (`rawPollutionBuffers`): before `origDiffuse`, it restores `values[i] = Math.max(values[i], prevRaw[i])`; after `origDiffuse`, it snapshots `raw.set(values)` and invokes `onPollutionDiffusion` handlers with `{ saveState, cellSize, getBuildingDefinition, rawValues }`. Also exposes `game.reapplyPollutionMitigation()` for instant recalculation on scrubber place/delete.
- `eco-scrubber` uses linear subtraction `Math.max(0, rawVal - totalMitigation)` calibrated against `derivedStartCutoff = 0.20` (`low: 0.36`, `medium: 0.46`, `high: 0.56`), `900u` default radius, `inner_radius_fraction = 0.5` (`450u` full-strength core), and `cosine` outer-half falloff (`scrub_falloff = 1.0`).
- Cyan aura overlay renders at `4×` sub-cell resolution (`20u`/px) with bilinear pollution sampling (`sampleBilinearPollution`) and smooth circular edge anti-aliasing for a diverging `red → light red → transparent (0.20) → light cyan → cyan` ramp.
- `examples/dev-telemetry-mod` draws live cell numbers in `POLLUTION` view (toggled via `Alt+P`) for visual verification.
