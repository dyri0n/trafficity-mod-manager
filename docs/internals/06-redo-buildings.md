# 06 — Redo Only Works on Roads, Not on Buildings

## Symptom
Pressing Redo (`Ctrl+Y` / Mouse Forward) restores undone road edits, junctions, and intersections, but does nothing after undoing building placement or building deletion.

## Root Cause
In `Router.8fc9524d.js`, the undo module (`f5Ojv`) supports **three** `subRecord.kind` types in `applyUndoSubRecord` (`L`) and `validateUndoSubRecord` (`I`):

| `subRecord.kind` | Undo Behavior in `f5Ojv` |
| --- | --- |
| `"confirm"` | Reverts road/junction/intersection construction or deletion (`b(e, t, n.record, i)`). |
| `"buildings placed"` | Deletes `n.buildings` via `gh1Od.deleteBuildingsFromGameState(...)` using `history.renames.building`. |
| `"buildings deleted"` | Restores `n.buildings` via `v(e, t, n.buildings, i)`. |

In [`examples/redo-mod/mod.js`](../../examples/redo-mod/mod.js), `buildRedoSubRecord` explicitly rejects everything except `"confirm"`:

```js
if (!subRecord || subRecord.kind !== "confirm" || !subRecord.record) {
    return null;
}
```

Because building placement/deletion entries contain `"buildings placed"` or `"buildings deleted"` sub-records, `buildRedoSubRecord` returns `null` and the entry is never pushed to `redoStack`.

## Fix Implemented (`examples/redo-mod/mod.js`)
1. Extended `buildRedoSubRecord` in `examples/redo-mod/mod.js`:
   - `subRecord.kind === "buildings placed"` → returns `{ kind: "buildings deleted", buildings: subRecord.buildings }`.
   - `subRecord.kind === "buildings deleted"` → returns `{ kind: "buildings placed", buildings: subRecord.buildings }`.
2. **Critical `renames.laneSection` Gotcha (Road + Building Interleaved Undo/Redo):**
   - When a road is undone and redone repeatedly, Trafficity allocates a new `laneSectionId` each time (`8690 → 8693 → 8696`), and `history.renames.laneSection` is **always keyed by the original ID** (`8690 → latest`).
   - `f5Ojv`'s `v` (`restoreBuildingsAtFootprints`) and `S` (`validateUndoSubRecord`) remap `footprint.leftTargetPoint` / `rightTargetPoint` through `history.renames.laneSection`.
   - Therefore, `"buildings placed"` redo sub-records **must preserve the original `subRecord.buildings` footprints** (with `8690`), NOT overwrite them from `saveState.buildings[liveId].footprint` (which holds an intermediate ID like `8693` that disappears on the next road undo/redo cycle and throws `Undo: building <id> target lane <intermediate>:idx missing`).
3. Verified in-game across repeated `road → building → building` undo/redo loops and covered by unit tests in `examples/redo-mod/mod.test.mjs`.
