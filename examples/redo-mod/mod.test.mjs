import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test("redo-mod manifest is valid", () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, "mod.json"), "utf-8"));
    assert.equal(manifest.id, "redo-mod");
    assert.equal(manifest.entry, "mod.js");
});

test("redo-mod snapshots live laneSections, plays placeRoad sfx via game facade, and provides redo service", async () => {
    const services = new Map();
    const bindings = new Map();
    const applied = [];
    const sfxPlayed = [];

    const history = {
        openGroup: null,
        renames: { laneSection: new Map(), crossable: new Map(), building: new Map() },
        entries: [
            {
                moneyDelta: -100,
                subRecords: [
                    {
                        kind: "confirm",
                        record: {
                            createdLaneSections: [{ id: "ls1", links: { a: 1 } }],
                            removedLaneSections: [],
                            createdJunctions: [],
                            removedJunctions: [{ id: "j1" }],
                            createdIntersections: [],
                            removedIntersections: [],
                            changedLaneSections: [{ id: "ls2", before: { a: 1 }, after: { a: 2 } }],
                            changedJunctions: [],
                            changedIntersections: [],
                            changedBuildingTargets: [],
                        },
                    },
                ],
            },
        ],
    };

    const livePoints = { coords: [0, 0, 10, 10], withoutLocks: () => ({ coords: [0, 0, 10, 10], unlocked: true }) };
    const gameState = {
        mouseIsDown: false,
        isModalDialogOpen: false,
        saveState: {
            money: 900,
            laneSections: {
                ls1: { id: "ls1", points: livePoints },
            },
            junctions: {},
            intersections: {},
        },
        requestUiRefresh() {},
    };

    const undoHistory = {
        getUndoHistory: () => history,
    };

    const undoMod = {};
    Object.defineProperty(undoMod, "undoLastAction", {
        configurable: true,
        enumerable: true,
        get: () => () => {
            history.entries.pop();
            delete gameState.saveState.laneSections.ls1;
            gameState.saveState.money += 100;
            return "undone";
        },
    });
    undoMod.applyUndoSubRecord = (_gs, _hist, sub) => {
        applied.push(sub);
    };

    const mockGame = {
        on: () => () => {},
        getUndoApi: () => ({
            undoModule: undoMod,
            undoHistory,
            gameState,
            undoDeps: { dep: true },
        }),
        playSfx: (name) => sfxPlayed.push(name),
    };
    const mockMods = {
        provide: (name, api) => services.set(name, api),
        bindKey: (combo, handler) => bindings.set(combo, handler),
        game: mockGame,
    };

    const { default: setupRedoMod, buildRedoSubRecord } = await import(`./mod.js?t=${Date.now()}`);
    setupRedoMod(mockMods, mockGame);
    const redoSvc = services.get("redo");
    assert.ok(redoSvc);
    assert.equal(redoSvc.canRedo(), false);
    assert.equal(bindings.has("Ctrl+y"), true);

    // Perform undo via hooked module
    assert.equal(undoMod.undoLastAction(gameState, { dep: true }), "undone");
    assert.equal(history.entries.length, 0);
    assert.equal(redoSvc.canRedo(), true);

    // Perform redo
    assert.equal(redoSvc.redo(), "redone");
    assert.equal(redoSvc.canRedo(), false);
    assert.equal(history.entries.length, 1);
    assert.equal(gameState.saveState.money, 900);
    assert.deepEqual(sfxPlayed, ["placeRoad"]);
    assert.equal(applied.length, 1);
    assert.equal(applied[0].record.removedLaneSections[0].points.unlocked, true);
    assert.deepEqual(applied[0].record.createdJunctions, [{ id: "j1" }]);
    assert.deepEqual(applied[0].record.changedLaneSections, [{ id: "ls2", before: { a: 2 }, after: { a: 1 } }]);

    assert.equal(buildRedoSubRecord({ kind: "unknown" }, gameState, history), null);
    assert.equal(buildRedoSubRecord({ kind: "buildings placed" }, gameState, history), null);
});

test("redo-mod supports buildings placed and buildings deleted with building ID renames", async () => {
    const services = new Map();
    const applied = [];
    const sfxPlayed = [];

    const footprint1 = { leftTargetPoint: { laneSectionId: "ls1", pointIndex: 2 }, rightTargetPoint: { laneSectionId: "ls2", pointIndex: 2 } };
    const footprint2 = { leftTargetPoint: { laneSectionId: "ls3", pointIndex: 4 }, rightTargetPoint: { laneSectionId: "ls4", pointIndex: 4 } };

    const history = {
        openGroup: null,
        renames: { laneSection: new Map(), crossable: new Map(), building: new Map([[10, 11]]) },
        entries: [
            {
                moneyDelta: -50,
                subRecords: [
                    {
                        kind: "buildings placed",
                        buildings: [{ id: 10, type: "house", footprint: footprint1, garageKeepClear: { entrance: 1 } }],
                    },
                ],
            },
        ],
    };

    const gameState = {
        mouseIsDown: false,
        isModalDialogOpen: false,
        saveState: {
            money: 950,
            buildings: {
                11: { id: 11, type: "house", footprint: footprint1 },
            },
            laneSections: {},
            junctions: {},
            intersections: {},
        },
        requestUiRefresh() {},
    };

    const undoMod = {
        undoLastAction() {
            history.entries.pop();
            delete gameState.saveState.buildings[11];
            gameState.saveState.money += 50;
            return "undone";
        },
        applyUndoSubRecord(_gs, hist, sub) {
            applied.push(sub);
            if (sub.kind === "buildings deleted") {
                hist.renames.building.set(10, 12);
                gameState.saveState.buildings[12] = { id: 12, type: "house", footprint: footprint1 };
            }
        },
    };

    const mockGame = {
        on: () => () => {},
        getUndoApi: () => ({
            undoModule: undoMod,
            undoHistory: { getUndoHistory: () => history },
            gameState,
            undoDeps: { dep: true },
        }),
        playSfx: (name) => sfxPlayed.push(name),
    };
    const mockMods = {
        provide: (name, api) => services.set(name, api),
        bindKey: () => {},
        game: mockGame,
    };

    const { default: setupRedoMod, buildRedoSubRecord } = await import(`./mod.js?t=${Date.now()}-b`);
    setupRedoMod(mockMods, mockGame);
    const redoSvc = services.get("redo");

    // 1. Undo + Redo for "buildings placed"
    assert.equal(undoMod.undoLastAction(gameState, { dep: true }), "undone");
    assert.equal(redoSvc.canRedo(), true);
    assert.equal(redoSvc.redo(), "redone");
    assert.equal(applied.length, 1);
    assert.equal(applied[0].kind, "buildings deleted");
    assert.equal(applied[0].buildings[0].id, 10);
    assert.deepEqual(applied[0].buildings[0].garageKeepClear, { entrance: 1 });
    assert.equal(gameState.saveState.money, 950);
    assert.deepEqual(sfxPlayed, ["placeBuilding"]);

    // 2. Undo + Redo for "buildings deleted"
    history.entries.push({
        moneyDelta: 0,
        subRecords: [
            {
                kind: "buildings deleted",
                buildings: [{ id: 20, type: "shop", footprint: footprint2 }],
            },
        ],
    });
    assert.equal(undoMod.undoLastAction(gameState, { dep: true }), "undone");
    assert.equal(redoSvc.redo(), "redone");
    assert.equal(applied.length, 2);
    assert.equal(applied[1].kind, "buildings placed");
    assert.equal(applied[1].buildings[0].id, 20);
    assert.equal(applied[1].buildings[0].type, "shop");

    // 3. Multi-cycle road + building redo preserves original laneSection IDs for renames.laneSection
    const lsFootprint = { leftTargetPoint: { laneSectionId: 8690, pointIndex: 2 }, rightTargetPoint: { laneSectionId: 8690, pointIndex: 2 } };
    history.renames.laneSection.set(8690, 8693);
    gameState.saveState.buildings[12].footprint = {
        leftTargetPoint: { laneSectionId: 8693, pointIndex: 2 },
        rightTargetPoint: { laneSectionId: 8693, pointIndex: 2 },
    };
    const redoPlaced = buildRedoSubRecord(
        { kind: "buildings placed", buildings: [{ id: 10, type: "house", footprint: lsFootprint }] },
        gameState,
        history,
    );
    assert.ok(redoPlaced);
    assert.equal(redoPlaced.kind, "buildings deleted");
    assert.equal(redoPlaced.buildings[0].footprint.leftTargetPoint.laneSectionId, 8690);
});

test("redo-mod preserves pre-rename crossable snapshots, swaps roundabouts, and re-deletes confirm removedBuildings", async () => {
    const services = new Map();
    const applied = [];

    const origJunction = {
        id: 3340,
        leftTargetLanePoint: { laneSectionId: 14024, pointIndex: 35 },
        rightTargetLanePoint: { laneSectionId: 14023, pointIndex: 0 },
        laneEnds: [],
    };
    const liveJunction = {
        ...origJunction,
        id: 3418,
        leftTargetLanePoint: { laneSectionId: 14032, pointIndex: 35 },
        rightTargetLanePoint: { laneSectionId: 14031, pointIndex: 0 },
        crossablePathSet: new Map(),
        lockCount: 4,
    };
    const removedBuilding = { id: 99, type: "house", footprint: {} };
    const rbBefore = { id: 7, radius: 30 };
    const rbAfter = { id: 7, radius: 45 };

    const history = {
        openGroup: null,
        renames: {
            laneSection: new Map([[14023, 14031], [14024, 14032]]),
            crossable: new Map([[3340, 3418]]),
            building: new Map(),
        },
        entries: [
            {
                moneyDelta: -100,
                subRecords: [
                    {
                        kind: "confirm",
                        record: {
                            createdLaneSections: [{ id: 14024, links: {} }, { id: 14023, links: {} }],
                            removedLaneSections: [],
                            createdJunctions: [origJunction],
                            removedJunctions: [],
                            createdIntersections: [],
                            removedIntersections: [],
                            changedLaneSections: [],
                            changedJunctions: [],
                            changedIntersections: [],
                            changedBuildingTargets: [],
                            roundaboutsBefore: [rbBefore],
                            roundaboutsAfter: [rbAfter],
                            removedBuildings: [removedBuilding],
                        },
                    },
                ],
            },
        ],
    };

    const gameState = {
        mouseIsDown: false,
        isModalDialogOpen: false,
        saveState: {
            money: 900,
            laneSections: {
                14031: { id: 14031, points: { coords: [0, 0], withoutLocks: () => ({ coords: [0, 0] }) } },
                14032: { id: 14032, points: { coords: [1, 1], withoutLocks: () => ({ coords: [1, 1] }) } },
            },
            junctions: { 3418: liveJunction },
            intersections: {},
        },
        requestUiRefresh() {},
    };

    const undoMod = {
        undoLastAction() {
            history.entries.pop();
            delete gameState.saveState.laneSections[14031];
            delete gameState.saveState.laneSections[14032];
            delete gameState.saveState.junctions[3418];
            return "undone";
        },
        applyUndoSubRecord(_gs, _hist, sub) {
            applied.push(sub);
        },
    };

    const mockGame = {
        on: () => () => {},
        getUndoApi: () => ({
            undoModule: undoMod,
            undoHistory: { getUndoHistory: () => history },
            gameState,
            undoDeps: { dep: true },
        }),
    };
    const mockMods = {
        provide: (name, api) => services.set(name, api),
        bindKey: () => {},
        game: mockGame,
    };

    const { default: setupRedoMod } = await import(`./mod.js?t=${Date.now()}-c`);
    setupRedoMod(mockMods, mockGame);
    const redoSvc = services.get("redo");

    assert.equal(undoMod.undoLastAction(gameState, { dep: true }), "undone");
    assert.equal(redoSvc.redo(), "redone");
    assert.equal(applied.length, 2);

    const confirmRedo = applied[0];
    assert.equal(confirmRedo.kind, "confirm");
    assert.deepEqual(confirmRedo.record.removedJunctions, [origJunction]);
    assert.equal(confirmRedo.record.removedJunctions[0].leftTargetLanePoint.laneSectionId, 14024);
    assert.equal("crossablePathSet" in confirmRedo.record.removedJunctions[0], false);
    assert.deepEqual(confirmRedo.record.roundaboutsBefore, [rbAfter]);
    assert.deepEqual(confirmRedo.record.roundaboutsAfter, [rbBefore]);
    assert.deepEqual(confirmRedo.record.removedBuildings, []);

    const bldgRedo = applied[1];
    assert.deepEqual(bldgRedo, { kind: "buildings placed", buildings: [removedBuilding] });
});
