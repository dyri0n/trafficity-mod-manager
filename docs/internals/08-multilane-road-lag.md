# 08 — Remaining Lag When Connecting Multilane Roads to Multilane Roads

## Symptom
Even with `snap-perf-fix` enabled, dragging to connect a multilane road to another multilane road still causes noticeable frame drops (not exclusive to roundabouts).

## Root Causes Found

### 1. `placementCache` Cache-Key Misses in `examples/snap-perf-fix-mod/mod.js`
In [`examples/snap-perf-fix-mod/mod.js`](../../examples/snap-perf-fix-mod/mod.js#L164-L185):
- `saveState?.money ?? 0` is included in `placementCache`'s key, so every money tick invalidates the entire road-placement cache.
- `fingerprintStartPoint(endPoint)` uses **unquantized** `endPoint.x, endPoint.y` for `"absolute"` points, causing a cache miss on every 1px pointer movement.

### 2. $O((P \cdot M)^2)$ Junction Lock Assignment During Preview (`5XnkY` → `5yd7K` → `5sqN2`)
When connecting multilane roads in `Router.dda19bdb.js`:
1. `hkRbw.getRoadConstructionActionWithPlacement` calls `h0N8S.getRoadConstructionAction` (and retries the entire pipeline a 2nd time if `protectedTurnChopApplied` triggers and blocks placement).
2. `h0N8S` delegates midpoint/end junctions to `8j00L` / `8w78C` / `1Qwza` → `5XnkY.createJunctionAtEndOfRoad`, which calls **`5yd7K.computeJunctionPathSetFromConstruction`** during preview.
3. `5yd7K` generates every turning/merging + passing path ($P \propto L_1 \cdot L_2$, ~20–40+ paths of 30–80 points each at `3u` spacing) and immediately calls **`5sqN2.assignCrossableLockIndices`**:
   - A 4-level nested loop testing every point of every path against every point of every other path (`dx*dx + dy*dy <= LOCK_RADIUS^2`) with **no AABB culling and no spatial grid**, allocating a `Set` and sorting/joining strings (`[...c].sort().join(" ")`) per point.
   - Draft previews **never use `crossableLockIndex` or `lockCount`**; locks are only consumed by `car-worker` after `6l6Hv.confirmDraftConstruction` commits the road.
4. `h0N8S` then runs `WppSZ.getConstructionOverlaps(e, a)`; if overlaps exist, `gSON2` runs `tryEarlyGlueAlongRecovery` + `tryPromoteEndOnlyGlueToGlueAlong` (`E71eU.createRoadGluedAlong`), and `busP5.evaluateDraftRoadPlacement` calls `WppSZ.getConstructionOverlaps(e, t)` a **2nd time** on the same `action`.

### 3. Per-Mousemove Preview Geometry Rebuilds & Spiral Roundabout Replacement (`8lnVn`)
- Whenever `getRoadConstructionAction` returns a new object, the preview renderer rebuilds PixiJS draft graphics synchronously.
- Replacing an existing road with a new multi-lane spiral roundabout (added in Build `69b06d11dd`) runs through `8lnVn.getPlaceRoundaboutResultForSize` (separate from `hkRbw`), which remains a separate future profiling target.

## Implemented Optimizations (`runtime/loader.js`, `examples/snap-perf-fix-mod/mod.js`)
1. **Spatial-hashed + AABB-culled `fastAssignCrossableLockIndices`** replacing `5sqN2.assignCrossableLockIndices` (identical lock indices & keep-clear flags; ~`0.08–0.20 ms`/call in live city benchmarks).
2. **Deferred preview locks**: skips `assignCrossableLockIndices` inside `5yd7K.computeJunctionPathSetFromConstruction` and computes locks once on commit in `6l6Hv.confirmDraftConstruction` (keyed by `crossablePathSet` `WeakMap`).
3. **Overlap memoization**: caches `WppSZ.getConstructionOverlaps` per `action` object (`WeakMap`) keyed by `worldRevision` (~28–35% hit rate).
4. **Fixed `placementCache` key**: dropped `saveState.money` and quantized `"absolute"` `endPoint` coordinates by `quantizeStepForZoom`.
5. **Live telemetry**: exposed `mods.use("snapPerf").getStats()` / `resetStats()` (verified `placementAvgMissMs: 2.0–3.0 ms`, `locksDeferred: 781–1,163` on live multilane road drags).
