const CACHE_LIMIT = 32;

/**
 * @param {TrafficityRoadPointRef | null | undefined} startPoint
 * @param {number} [quantizeStep]
 */
export const fingerprintStartPoint = (startPoint, quantizeStep = 0) => {
    if (!startPoint) return "none";
    if (startPoint.type === "absolute") {
        const x = quantizeStep > 0 ? Math.round((Number(startPoint.x) || 0) / quantizeStep) : startPoint.x;
        const y = quantizeStep > 0 ? Math.round((Number(startPoint.y) || 0) / quantizeStep) : startPoint.y;
        return `abs:${x},${y},${startPoint.elevation},${startPoint.lanesWide}`;
    }
    if (startPoint.locator) {
        return `${startPoint.type}:${startPoint.locator.laneSectionId}:${startPoint.locator.pointIndex}:${startPoint._gluedToLocatorOn || ""}`;
    }
    if (Array.isArray(startPoint.spanEndLocators) && startPoint.spanEndLocators.length >= 2) {
        return `mid:${startPoint.spanEndLocators[0].laneSectionId}:${startPoint.spanEndLocators[0].pointIndex}:${startPoint.spanEndLocators[1].laneSectionId}:${startPoint.spanEndLocators[1].pointIndex}`;
    }
    return String(startPoint.type || "unknown");
};

/** @param {number | undefined} cameraZoom */
const quantizeStepForZoom = (cameraZoom) => {
    const z = Math.max(0.25, Number(cameraZoom) || 1);
    return Math.max(2, Math.min(8, 2 / z));
};

/**
 * Spatial-hashed + AABB-culled replacement for Trafficity's O((P*M)^2) `assignCrossableLockIndices`.
 * Produces identical `crossableLockIndex`, `touchesKeepClearHalves`, `lockCount`, and debug output.
 * @param {Array<{ sourceLaneSectionId: number, targetLaneSectionId: number, pathType?: string, pointLocators?: unknown[], sourceLanePointLocator?: unknown, points: Array<{ x: number, y: number, crossableLockIndex?: number | null, touchesKeepClearHalves?: { left: boolean, right: boolean }, overlapSetStr?: string, overlapSourceIds?: Set<number> }> }>} allPaths
 * @param {unknown} laneSections
 * @param {unknown[] | undefined} debugOut
 * @param {((a: unknown, b: unknown) => boolean) | undefined} allowMerge
 * @param {number} lockRadius
 * @param {((locator: unknown, laneSections: unknown) => "left" | "right" | null) | null} [classifyKeepClearHalf]
 * @returns {number}
 */
export const fastAssignCrossableLockIndices = (
    allPaths,
    laneSections,
    debugOut,
    allowMerge,
    lockRadius,
    classifyKeepClearHalf = null,
) => {
    const pathCount = allPaths.length;
    if (pathCount === 0) return 0;

    const r = lockRadius;
    const r2 = r * r;
    const invCell = r > 0 ? 1 / r : 0.05;
    const pathNames = new Array(pathCount);
    const keepClearHalves = new Array(pathCount);
    const minX = new Float64Array(pathCount);
    const maxX = new Float64Array(pathCount);
    const minY = new Float64Array(pathCount);
    const maxY = new Float64Array(pathCount);
    /** @type {Array<Map<number, number[]>>} */
    const pathGrids = new Array(pathCount);

    /** @param {number} bx @param {number} by */
    const bucketKey = (bx, by) => ((bx + 32768) * 65536) + (by + 32768);

    for (let i = 0; i < pathCount; i++) {
        const path = allPaths[i];
        pathNames[i] = `${path.sourceLaneSectionId}-${path.targetLaneSectionId}`;
        if (path.pathType === "passing" && typeof classifyKeepClearHalf === "function") {
            const locs = path.pointLocators;
            const loc = locs && locs.length > 0 ? locs[Math.floor(locs.length / 2)] : path.sourceLanePointLocator;
            keepClearHalves[i] = classifyKeepClearHalf(loc, laneSections);
        } else {
            keepClearHalves[i] = null;
        }

        const pts = path.points;
        let x0 = Infinity;
        let y0 = Infinity;
        let x1 = -Infinity;
        let y1 = -Infinity;
        /** @type {Map<number, number[]>} */
        const grid = new Map();
        for (let j = 0; j < pts.length; j++) {
            const pt = pts[j];
            if (pt.x < x0) x0 = pt.x;
            if (pt.x > x1) x1 = pt.x;
            if (pt.y < y0) y0 = pt.y;
            if (pt.y > y1) y1 = pt.y;
            const key = bucketKey(Math.floor(pt.x * invCell), Math.floor(pt.y * invCell));
            let bucket = grid.get(key);
            if (!bucket) {
                bucket = [];
                grid.set(key, bucket);
            }
            bucket.push(j);
        }
        minX[i] = x0;
        maxX[i] = x1;
        minY[i] = y0;
        maxY[i] = y1;
        pathGrids[i] = grid;
    }

    for (let t = 0; t < pathCount; t++) {
        const pathA = allPaths[t];
        const ptsA = pathA.points;
        const nameA = pathNames[t];
        const halfA = keepClearHalves[t];
        const srcA = pathA.sourceLaneSectionId;

        for (let a = 0; a < ptsA.length; a++) {
            const s = ptsA[a];
            const sx = s.x;
            const sy = s.y;
            const bx = Math.floor(sx * invCell);
            const by = Math.floor(sy * invCell);

            /** @type {Set<string>} */
            const overlapNames = new Set([nameA]);
            let allAllowedMerge = true;
            /** @type {Set<number>} */
            const overlapSources = new Set([srcA]);
            const touches = { left: halfA === "left", right: halfA === "right" };

            for (let n = 0; n < pathCount; n++) {
                if (n === t) continue;
                if (sx < minX[n] - r || sx > maxX[n] + r || sy < minY[n] - r || sy > maxY[n] + r) {
                    continue;
                }
                const pathB = allPaths[n];
                const ptsB = pathB.points;
                const gridB = pathGrids[n];
                let hit = false;
                let merged = false;

                for (let dxCell = -1; dxCell <= 1; dxCell++) {
                    for (let dyCell = -1; dyCell <= 1; dyCell++) {
                        const bucket = gridB.get(bucketKey(bx + dxCell, by + dyCell));
                        if (!bucket) continue;
                        for (let k = 0; k < bucket.length; k++) {
                            const ptB = ptsB[bucket[k]];
                            const dx = sx - ptB.x;
                            const dy = sy - ptB.y;
                            if (dx * dx + dy * dy > r2) continue;
                            hit = true;
                            if (allowMerge === undefined) {
                                break;
                            }
                            if (allowMerge(s, ptB)) {
                                merged = true;
                                break;
                            }
                        }
                        if (hit && (allowMerge === undefined || merged)) break;
                    }
                    if (hit && (allowMerge === undefined || merged)) break;
                }

                if (hit) {
                    if (!merged) allAllowedMerge = false;
                    overlapNames.add(pathNames[n]);
                    overlapSources.add(pathB.sourceLaneSectionId);
                    const halfB = keepClearHalves[n];
                    if (halfB === "left") touches.left = true;
                    else if (halfB === "right") touches.right = true;
                }
            }

            if (allowMerge !== undefined && allAllowedMerge && overlapNames.size > 1) {
                overlapNames.clear();
                overlapNames.add(nameA);
                overlapSources.clear();
                overlapSources.add(srcA);
            }

            s.overlapSetStr = overlapNames.size === 1 ? nameA : [...overlapNames].sort().join(" ");
            s.overlapSourceIds = overlapSources;
            s.touchesKeepClearHalves = touches;
        }
    }

    for (let t = 0; t < pathCount; t++) {
        const pts = allPaths[t].points;
        let enteredMultiSource = false;
        for (let a = 0; a < pts.length; a++) {
            const pt = pts[a];
            const isSingleSource = pt.overlapSourceIds !== undefined && pt.overlapSourceIds.size === 1;
            if (!enteredMultiSource && isSingleSource) {
                pt.overlapSetStr = "";
            } else {
                enteredMultiSource = true;
            }
            delete pt.overlapSourceIds;
        }
    }

    /** @type {Set<string>} */
    const uniqueSets = new Set();
    for (let t = 0; t < pathCount; t++) {
        const pts = allPaths[t].points;
        for (let a = 0; a < pts.length; a++) {
            const str = pts[a].overlapSetStr;
            if (str) uniqueSets.add(str);
        }
    }

    /** @type {Record<string, number>} */
    const setToIndex = {};
    let lockCount = 0;
    for (const str of uniqueSets) {
        setToIndex[str] = lockCount++;
    }

    const summaries = [];
    for (let t = 0; t < pathCount; t++) {
        const path = allPaths[t];
        const pts = path.points;
        let nullCount = 0;
        let indexedCount = 0;
        let leftCount = 0;
        let rightCount = 0;
        for (let a = 0; a < pts.length; a++) {
            const pt = pts[a];
            const str = pt.overlapSetStr;
            if (str) {
                pt.crossableLockIndex = setToIndex[str];
                indexedCount++;
            } else {
                pt.crossableLockIndex = null;
                nullCount++;
            }
            if (pt.touchesKeepClearHalves?.left) leftCount++;
            if (pt.touchesKeepClearHalves?.right) rightCount++;
            delete pt.overlapSetStr;
        }
        if (debugOut) {
            summaries.push({
                pathName: pathNames[t],
                pathType: path.pathType,
                nullCount,
                indexedCount,
                pointCount: pts.length,
                touchesKeepClearLeftCount: leftCount,
                touchesKeepClearRightCount: rightCount,
            });
        }
    }

    if (debugOut) {
        debugOut.push({ lockCount, pathLockSummaries: summaries, overlapSetStrToIndex: setToIndex });
    }
    return lockCount;
};

/**
 * @template T
 */
const createLruWorldCache = () => {
    /** @type {TrafficitySaveState | null | undefined} */
    let lastSaveState = null;
    /** @type {number | null} */
    let lastRevision = null;
    /** @type {Map<string, T>} */
    const map = new Map();

    /** @param {TrafficitySaveState | null | undefined} saveState */
    const sync = (saveState) => {
        const rev = saveState?.worldRevision ?? -1;
        if (saveState !== lastSaveState || rev !== lastRevision) {
            map.clear();
            lastSaveState = saveState;
            lastRevision = rev;
        }
    };

    return {
        /**
         * @param {TrafficitySaveState | null | undefined} saveState
         * @param {string} key
         * @returns {T | undefined}
         */
        get(saveState, key) {
            sync(saveState);
            if (!map.has(key)) return undefined;
            const val = map.get(key);
            if (val !== undefined) {
                map.delete(key);
                map.set(key, val);
            }
            return val;
        },
        /**
         * @param {TrafficitySaveState | null | undefined} saveState
         * @param {string} key
         * @param {T} val
         */
        set(saveState, key, val) {
            sync(saveState);
            if (map.has(key)) map.delete(key);
            else if (map.size >= CACHE_LIMIT) {
                const oldest = map.keys().next().value;
                if (oldest !== undefined) map.delete(oldest);
            }
            map.set(key, val);
        },
        clear() {
            map.clear();
            lastSaveState = null;
            lastRevision = null;
        },
    };
};

/**
 * @param {TrafficityGameFacade} game
 * @param {{ maxSteps?: number, stride?: number }} [options]
 */
export const createSnapPerfController = (game, options = {}) => {
    const maxSteps = options.maxSteps ?? 3;
    const stride = options.stride ?? 4;
    let hooked = false;
    let internalHooksInstalled = false;

    /** @type {ReturnType<typeof createLruWorldCache<{ result: TrafficityRoadPointRef | null, ninetySnapActive: boolean }>>} */
    const snapCache = createLruWorldCache();
    /** @type {ReturnType<typeof createLruWorldCache<TrafficityRoundaboutResult>>} */
    const roundaboutCache = createLruWorldCache();
    /** @type {ReturnType<typeof createLruWorldCache<TrafficityRoadConstructionResult>>} */
    const placementCache = createLruWorldCache();
    /** @type {WeakMap<object, { rev: number, result: { existing: Record<string, unknown>, draft: Record<string, unknown> } }>} */
    const overlapCache = new WeakMap();
    /** @type {WeakMap<object, { allPaths: any[], laneSections: unknown }>} */
    const deferredLockInputs = new WeakMap();

    let deferringLocksDepth = 0;
    /** @type {{ allPaths: any[], laneSections: unknown } | null} */
    let lastDeferredCapture = null;

    const stats = {
        placementCalls: 0,
        placementHits: 0,
        placementTotalMs: 0,
        placementMaxMs: 0,
        overlapCalls: 0,
        overlapHits: 0,
        locksDeferred: 0,
        locksComputedOnCommit: 0,
        locksComputedDirect: 0,
        lockTotalMs: 0,
    };

    const nowMs = () => (typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : Date.now());

    const applyTuning = () => {
        if (game && typeof game.configureSnapSearch === "function") {
            game.configureSnapSearch({ maxSteps, stride, suppressLog: true });
        }
    };

    /**
     * @param {Record<string, any>} mod
     * @param {string} prop
     * @param {(...args: any[]) => any} fn
     */
    const overrideExport = (mod, prop, fn) => {
        Object.defineProperty(mod, prop, {
            configurable: true,
            enumerable: true,
            value: fn,
        });
    };

    const installInternalHooks = () => {
        if (internalHooksInstalled || !game || typeof game.requireModule !== "function") {
            return internalHooksInstalled;
        }
        const lockMod = game.requireModule("CROSSABLE_LOCKS");
        const junctionMod = game.requireModule("JUNCTION_PATHS");
        const confirmMod = game.requireModule("ROAD_CONFIRM");
        const overlapMod = game.requireModule("CONSTRUCTION_OVERLAPS");
        const carConstMod = game.requireModule("CAR_CONSTANTS");
        const keepClearMod = game.requireModule("KEEP_CLEAR_CLASSIFY");

        if (!lockMod && !overlapMod) {
            return false;
        }
        internalHooksInstalled = true;

        const lockRadius = typeof carConstMod?.LOCK_RADIUS === "number" ? carConstMod.LOCK_RADIUS : 20;
        const classifyKeepClear = typeof keepClearMod?.classifyKeepClearHalfAtLocator === "function"
            ? keepClearMod.classifyKeepClearHalfAtLocator
            : null;

        if (lockMod && typeof lockMod.assignCrossableLockIndices === "function") {
            overrideExport(lockMod, "assignCrossableLockIndices", (allPaths, laneSections, debugOut, allowMerge) => {
                if (deferringLocksDepth > 0 && !debugOut && allowMerge === undefined) {
                    lastDeferredCapture = { allPaths, laneSections };
                    stats.locksDeferred++;
                    return 0;
                }
                const t0 = nowMs();
                const count = fastAssignCrossableLockIndices(
                    allPaths,
                    laneSections,
                    debugOut,
                    allowMerge,
                    lockRadius,
                    classifyKeepClear,
                );
                stats.locksComputedDirect++;
                stats.lockTotalMs += nowMs() - t0;
                return count;
            });
        }

        if (junctionMod && typeof junctionMod.computeJunctionPathSetFromConstruction === "function") {
            const origCompute = junctionMod.computeJunctionPathSetFromConstruction;
            overrideExport(junctionMod, "computeJunctionPathSetFromConstruction", (draft, laneSections, steps, newIds, drivingSide) => {
                deferringLocksDepth++;
                lastDeferredCapture = null;
                let res;
                try {
                    res = origCompute(draft, laneSections, steps, newIds, drivingSide);
                } finally {
                    deferringLocksDepth--;
                }
                if (res && res.crossablePathSet && lastDeferredCapture) {
                    deferredLockInputs.set(res.crossablePathSet, lastDeferredCapture);
                }
                lastDeferredCapture = null;
                return res;
            });
        }

        if (confirmMod && typeof confirmMod.confirmDraftConstruction === "function") {
            const origConfirm = confirmMod.confirmDraftConstruction;
            overrideExport(confirmMod, "confirmDraftConstruction", (gameState, action, opts) => {
                if (action && Array.isArray(action.steps)) {
                    for (const step of action.steps) {
                        if (step && step.type === "create junction" && step.junction?.crossablePathSet) {
                            const pending = deferredLockInputs.get(step.junction.crossablePathSet);
                            if (pending) {
                                const t0 = nowMs();
                                step.junction.lockCount = fastAssignCrossableLockIndices(
                                    pending.allPaths,
                                    pending.laneSections,
                                    undefined,
                                    undefined,
                                    lockRadius,
                                    classifyKeepClear,
                                );
                                stats.locksComputedOnCommit++;
                                stats.lockTotalMs += nowMs() - t0;
                                deferredLockInputs.delete(step.junction.crossablePathSet);
                            }
                        }
                    }
                }
                return origConfirm(gameState, action, opts);
            });
        }

        if (overlapMod && typeof overlapMod.getConstructionOverlaps === "function") {
            const origGetOverlaps = overlapMod.getConstructionOverlaps;
            overrideExport(overlapMod, "getConstructionOverlaps", (gameState, action) => {
                stats.overlapCalls++;
                if (action && typeof action === "object") {
                    const rev = gameState?.saveState?.worldRevision ?? -1;
                    const cached = overlapCache.get(action);
                    if (cached && cached.rev === rev) {
                        stats.overlapHits++;
                        return cached.result;
                    }
                    const result = origGetOverlaps(gameState, action);
                    overlapCache.set(action, { rev, result });
                    return result;
                }
                return origGetOverlaps(gameState, action);
            });
        }

        return true;
    };

    const installHook = () => {
        applyTuning();
        if (hooked || !game) return hooked;
        hooked = true;

        if (!installInternalHooks() && typeof game.on === "function") {
            game.on("ready", () => {
                installInternalHooks();
            });
        }

        if (typeof game.hookRoadSnap === "function") {
            game.hookRoadSnap((origGetNearestPoint) => (gameState, worldX, worldY, roadDefinition, startPoint) => {
                const saveState = gameState?.saveState;
                const step = quantizeStepForZoom(saveState?.cameraZoom);
                const cacheKey = [
                    Math.round(worldX / step),
                    Math.round(worldY / step),
                    roadDefinition?.name ?? "",
                    saveState?.roadPlacementElevation ?? 0,
                    saveState?.roadPlacementMode ?? "",
                    saveState?.angleSnappingEnabled ? 1 : 0,
                    gameState?.keysPressed?.has?.("shift") ? 1 : 0,
                    fingerprintStartPoint(startPoint, step),
                ].join("|");

                const cached = snapCache.get(saveState, cacheKey);
                if (cached !== undefined) {
                    if (gameState) {
                        gameState.draftMidpointToMidpointNinetySnapActive = cached.ninetySnapActive;
                    }
                    return cached.result;
                }

                const result = origGetNearestPoint(gameState, worldX, worldY, roadDefinition, startPoint);
                snapCache.set(saveState, cacheKey, {
                    result,
                    ninetySnapActive: Boolean(gameState?.draftMidpointToMidpointNinetySnapActive),
                });
                return result;
            });
        }

        if (typeof game.hookRoundaboutPlacement === "function") {
            game.hookRoundaboutPlacement((origGetRoundabout) => (gameState, center, roundaboutSize) => {
                const saveState = gameState?.saveState;
                const step = quantizeStepForZoom(saveState?.cameraZoom);
                const cacheKey = [
                    Math.round((center?.x ?? 0) / step),
                    Math.round((center?.y ?? 0) / step),
                    roundaboutSize ?? "",
                    saveState?.roadPlacementElevation ?? 0,
                    saveState?.drivingSide ?? "",
                    saveState?.difficultyMode ?? "",
                    saveState?.angleSnappingEnabled ? 1 : 0,
                ].join("|");

                const cached = roundaboutCache.get(saveState, cacheKey);
                if (cached !== undefined) return cached;

                const result = origGetRoundabout(gameState, center, roundaboutSize);
                roundaboutCache.set(saveState, cacheKey, result);
                return result;
            });
        }

        if (typeof game.hookRoadPlacement === "function") {
            game.hookRoadPlacement((origGetPlacement) => (gameState, startPoint, endPoint) => {
                stats.placementCalls++;
                const saveState = gameState?.saveState;
                const step = quantizeStepForZoom(saveState?.cameraZoom);
                const cacheKey = [
                    fingerprintStartPoint(startPoint, step),
                    fingerprintStartPoint(endPoint, step),
                    saveState?.roadPlacementMode ?? "",
                    saveState?.roadPlacementElevation ?? 0,
                    saveState?.drivingSide ?? "",
                    saveState?.difficultyMode ?? "",
                    saveState?.angleSnappingEnabled ? 1 : 0,
                ].join("|");

                const cached = placementCache.get(saveState, cacheKey);
                if (cached !== undefined) {
                    stats.placementHits++;
                    return cached;
                }

                const t0 = nowMs();
                const result = origGetPlacement(gameState, startPoint, endPoint);
                const dt = nowMs() - t0;
                stats.placementTotalMs += dt;
                if (dt > stats.placementMaxMs) stats.placementMaxMs = dt;
                placementCache.set(saveState, cacheKey, result);
                return result;
            });
        }

        return true;
    };

    const clearCache = () => {
        snapCache.clear();
        roundaboutCache.clear();
        placementCache.clear();
    };

    const getStats = () => ({
        ...stats,
        placementHitRate: stats.placementCalls > 0 ? Number((stats.placementHits / stats.placementCalls).toFixed(3)) : 0,
        placementAvgMissMs: stats.placementCalls - stats.placementHits > 0
            ? Number((stats.placementTotalMs / (stats.placementCalls - stats.placementHits)).toFixed(3))
            : 0,
        overlapHitRate: stats.overlapCalls > 0 ? Number((stats.overlapHits / stats.overlapCalls).toFixed(3)) : 0,
    });

    const resetStats = () => {
        stats.placementCalls = 0;
        stats.placementHits = 0;
        stats.placementTotalMs = 0;
        stats.placementMaxMs = 0;
        stats.overlapCalls = 0;
        stats.overlapHits = 0;
        stats.locksDeferred = 0;
        stats.locksComputedOnCommit = 0;
        stats.locksComputedDirect = 0;
        stats.lockTotalMs = 0;
    };

    return { applyTuning, installHook, installInternalHooks, clearCache, getStats, resetStats };
};

/**
 * @param {TrafficityModsApi} mods
 * @param {TrafficityGameFacade} game
 */
export default function setupSnapPerfFix(mods, game) {
    const controller = createSnapPerfController(game);
    controller.installHook();
    if (mods && typeof mods.provide === "function") {
        mods.provide("snapPerf", {
            getStats: controller.getStats,
            resetStats: controller.resetStats,
            clearCache: controller.clearCache,
        });
    }
}
