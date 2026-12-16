import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test("snap-perf-fix manifest is valid", () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, "mod.json"), "utf-8"));
    assert.equal(manifest.id, "snap-perf-fix");
    assert.equal(manifest.entry, "mod.js");
});

test("snap-perf-fix sets tighter search bounds, zoom-aware LRU caches snap, roundabout & road-placement, and invalidates on revision", async () => {
    let origSnapCalls = 0;
    let origRoundaboutCalls = 0;
    let origPlacementCalls = 0;
    let getNearestPointFn = (gs, x, y) => {
        origSnapCalls += 1;
        gs.draftMidpointToMidpointNinetySnapActive = x > 50;
        return { type: "midpoint", x, y };
    };
    let getRoundaboutFn = (_gs, center, size) => {
        origRoundaboutCalls += 1;
        return { result: { center, size }, radius: 40 };
    };
    let getPlacementFn = (_gs, startPt, endPt) => {
        origPlacementCalls += 1;
        return { constructionAction: { exists: true, startPt, endPt }, draftRoadPlacement: { isPlacementBlocked: false } };
    };

    let snapConfig = null;
    const mockGame = {
        hookRoadSnap: (factory) => { getNearestPointFn = factory(getNearestPointFn); return () => {}; },
        hookRoundaboutPlacement: (factory) => { getRoundaboutFn = factory(getRoundaboutFn); return () => {}; },
        hookRoadPlacement: (factory) => { getPlacementFn = factory(getPlacementFn); return () => {}; },
        configureSnapSearch: (opts) => {
            snapConfig = { ...opts };
            return snapConfig;
        },
    };

    const { default: setupSnapPerfFix } = await import(`./mod.js?t=${Date.now()}`);
    setupSnapPerfFix({ game: mockGame }, mockGame);
    assert.deepEqual(snapConfig, { maxSteps: 3, stride: 4, suppressLog: true });

    const gs = {
        saveState: {
            worldRevision: 1,
            cameraZoom: 0.5, // step = 4u
            roadPlacementElevation: 0,
            roadPlacementMode: "straight",
            angleSnappingEnabled: true,
        },
        keysPressed: new Set(),
        draftMidpointToMidpointNinetySnapActive: false,
    };
    const road = { name: "Two lane" };

    const r1 = getNearestPointFn(gs, 60.1, 20.1, road, null);
    assert.equal(origSnapCalls, 1);
    assert.equal(gs.draftMidpointToMidpointNinetySnapActive, true);

    // Jitter within 4u zoom-aware bucket -> cache hit!
    gs.draftMidpointToMidpointNinetySnapActive = false;
    const r2 = getNearestPointFn(gs, 61.2, 21.2, road, null);
    assert.equal(origSnapCalls, 1);
    assert.equal(r2, r1);
    assert.equal(gs.draftMidpointToMidpointNinetySnapActive, true);

    // Move mouse -> cache miss; move back -> LRU hit!
    getNearestPointFn(gs, 80, 20, road, null);
    assert.equal(origSnapCalls, 2);
    getNearestPointFn(gs, 60.1, 20.1, road, null);
    assert.equal(origSnapCalls, 2);

    // Roundabout placement memoization
    const rb1 = getRoundaboutFn(gs, { x: 100, y: 100 }, "small");
    const rb2 = getRoundaboutFn(gs, { x: 101, y: 100.5 }, "small");
    assert.equal(origRoundaboutCalls, 1);
    assert.equal(rb2, rb1);

    // Road placement memoization ignores money ticks and quantizes absolute endPoints
    const sPt = { type: "absolute", x: 0, y: 0, elevation: 0, lanesWide: 4 };
    const ePt = { type: "absolute", x: 100.1, y: 200.1, elevation: 0, lanesWide: 4 };
    const ePtJitter = { type: "absolute", x: 101.2, y: 201.0, elevation: 0, lanesWide: 4 };
    gs.saveState.money = 500;
    const p1 = getPlacementFn(gs, sPt, ePt);
    gs.saveState.money = 750;
    const p2 = getPlacementFn(gs, sPt, ePtJitter);
    assert.equal(origPlacementCalls, 1);
    assert.equal(p2, p1);

    // World revision change -> invalidates all caches
    gs.saveState.worldRevision = 2;
    getNearestPointFn(gs, 80, 20, road, null);
    getRoundaboutFn(gs, { x: 100, y: 100 }, "small");
    getPlacementFn(gs, sPt, ePt);
    assert.equal(origSnapCalls, 3);
    assert.equal(origRoundaboutCalls, 2);
    assert.equal(origPlacementCalls, 2);
});

test("fastAssignCrossableLockIndices matches vanilla semantics and defers preview locks until confirm", async () => {
    const { fastAssignCrossableLockIndices, createSnapPerfController } = await import(`./mod.js?t=${Date.now()}-locks`);

    const makePaths = () => [
        {
            sourceLaneSectionId: 1,
            targetLaneSectionId: 2,
            pathType: "turn",
            points: [
                { x: 0, y: 0 },     // leading single-source -> null
                { x: 50, y: 50 },   // overlaps path 2
                { x: 100, y: 100 }, // after multi-source -> gets own lock
            ],
        },
        {
            sourceLaneSectionId: 3,
            targetLaneSectionId: 4,
            pathType: "passing",
            pointLocators: [{ laneSectionId: 3, pointIndex: 0 }],
            points: [
                { x: 55, y: 50 },   // within 20u of (50, 50)
                { x: 200, y: 200 }, // far away
            ],
        },
        {
            sourceLaneSectionId: 5,
            targetLaneSectionId: 6,
            pathType: "turn",
            points: [{ x: 500, y: 500 }], // completely disjoint AABB -> leading single-source -> null
        },
    ];

    const paths = makePaths();
    const debugOut = [];
    const lockCount = fastAssignCrossableLockIndices(paths, {}, debugOut, undefined, 20, () => "left");
    assert.equal(lockCount, 3); // "1-2 3-4", "1-2", "3-4"
    assert.equal(paths[0].points[0].crossableLockIndex, null);
    assert.equal(paths[0].points[1].crossableLockIndex, paths[1].points[0].crossableLockIndex);
    assert.notEqual(paths[0].points[1].crossableLockIndex, null);
    assert.equal(paths[0].points[1].touchesKeepClearHalves.left, true);
    assert.equal(paths[2].points[0].crossableLockIndex, null);
    assert.equal(debugOut.length, 1);

    // Test deferred preview locks + confirm + overlap memoization
    let overlapCalls = 0;
    let confirmedAction = null;
    const lockMod = { assignCrossableLockIndices: () => 99 };
    const crossablePathSet = {};
    const draftPaths = makePaths();
    const junctionMod = {
        computeJunctionPathSetFromConstruction: () => {
            const lc = lockMod.assignCrossableLockIndices(draftPaths, {});
            return { crossablePathSet, lockCount: lc };
        },
    };
    const confirmMod = {
        confirmDraftConstruction: (_gs, action) => {
            confirmedAction = action;
            return true;
        },
    };
    const overlapMod = {
        getConstructionOverlaps: () => {
            overlapCalls++;
            return { existing: {}, draft: {} };
        },
    };
    const modules = {
        CROSSABLE_LOCKS: lockMod,
        JUNCTION_PATHS: junctionMod,
        ROAD_CONFIRM: confirmMod,
        CONSTRUCTION_OVERLAPS: overlapMod,
        CAR_CONSTANTS: { LOCK_RADIUS: 20 },
        KEEP_CLEAR_CLASSIFY: { classifyKeepClearHalfAtLocator: () => "left" },
    };

    const controller = createSnapPerfController({
        requireModule: (name) => modules[name] || null,
        configureSnapSearch: () => {},
    });
    controller.installHook();

    // Preview call defers locks
    const previewRes = junctionMod.computeJunctionPathSetFromConstruction({}, {}, [], [], "right");
    assert.equal(previewRes.lockCount, 0);
    assert.equal(controller.getStats().locksDeferred, 1);

    // Overlap memoization on same action object
    const action = { steps: [{ type: "create junction", junction: { crossablePathSet: previewRes.crossablePathSet, lockCount: previewRes.lockCount } }] };
    const gs = { saveState: { worldRevision: 1 } };
    overlapMod.getConstructionOverlaps(gs, action);
    overlapMod.getConstructionOverlaps(gs, action);
    assert.equal(overlapCalls, 1);
    assert.equal(controller.getStats().overlapHits, 1);

    // Commit computes exact locks once
    confirmMod.confirmDraftConstruction(gs, action, {});
    assert.equal(confirmedAction.steps[0].junction.lockCount, 3);
    assert.equal(controller.getStats().locksComputedOnCommit, 1);
});
