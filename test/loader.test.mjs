import assert from "node:assert/strict";
import test from "node:test";

test("loader traffic-light domain helpers (refreshTrafficLightCircles, allocateIntersectionPhaseId, syncIntersectionWorld)", async () => {
    const prevWindow = globalThis.window;
    const prevDocument = globalThis.document;
    const prevXhr = globalThis.XMLHttpRequest;
    const prevRaf = globalThis.requestAnimationFrame;
    const prevCancelRaf = globalThis.cancelAnimationFrame;
    const prevGameState = globalThis.__trafficityGameState;
    const prevRouterRequire = globalThis.__trafficityRouterRequire;

    const makeEl = () => ({
        children: [],
        style: {},
        classList: { contains: () => false, add: () => {}, remove: () => {} },
        appendChild(child) {
            this.children.push(child);
            return child;
        },
        querySelector: () => null,
        querySelectorAll: () => [],
        addEventListener() {},
        removeEventListener() {},
        setAttribute() {},
        remove() {},
    });

    globalThis.requestAnimationFrame = () => 1;
    globalThis.cancelAnimationFrame = () => {};
    globalThis.window = {
        addEventListener() {},
        removeEventListener() {},
    };
    globalThis.document = {
        readyState: "loading",
        head: makeEl(),
        body: makeEl(),
        getElementById: () => null,
        querySelector: () => null,
        querySelectorAll: () => [],
        addEventListener() {},
        createElement: () => makeEl(),
    };
    globalThis.XMLHttpRequest = class {
        open() {}
        send() {
            this.status = 200;
            this.responseText = JSON.stringify({ mods: [], modsDir: "/tmp/mods" });
        }
    };

    const calls = [];
    let nextPhaseId = 500;
    const intersection = {
        id: 42,
        phaseIds: [1],
        phases: { 1: { id: 1, durationSeconds: 10, laneEndsWithGreenLight: [] } },
        roadEnds: [],
    };
    const laneSections = { 10: { id: 10 } };
    const junctions = { 20: { id: 20 } };
    const intersections = { 42: intersection };

    /** @type {Record<string, unknown>} */
    let activeModules = {};
    globalThis.__trafficityRouterRequire = (id) => activeModules[id] ?? null;
    globalThis.__trafficityGameState = {
        saveState: {
            laneSections,
            junctions,
            intersections,
            allocateIntersectionPhaseId: () => nextPhaseId++,
            updateWorldState: (ls, j, inters) => {
                calls.push(["updateWorldState", ls, j, inters]);
            },
        },
    };

    try {
        await import(`../runtime/loader.js?tl-helpers=${Date.now()}-${Math.random()}`);
        const { game } = globalThis.window.TrafficityMods;

        const gfxId = game.MODULES.INTERSECTION_GRAPHICS;
        const pathsId = game.MODULES.INTERSECTION_PATHS;

        activeModules = {
            [gfxId]: {
                updateIntersectionTrafficLightCircles: (gs, inter) => {
                    calls.push(["updateCircles", gs, inter]);
                },
            },
            [pathsId]: {
                updateIntersectionConnectionPaths: (ls, inter, gs) => {
                    calls.push(["updatePaths", ls, inter, gs]);
                },
            },
        };

        // Happy path: allocateIntersectionPhaseId
        assert.equal(game.allocateIntersectionPhaseId(), 500);
        assert.equal(game.allocateIntersectionPhaseId(), 501);

        // Happy path: refreshTrafficLightCircles
        assert.equal(game.refreshTrafficLightCircles(42), true);
        assert.equal(calls.length, 1);
        assert.equal(calls[0][0], "updateCircles");
        assert.equal(calls[0][1], globalThis.__trafficityGameState);
        assert.equal(calls[0][2], intersection);

        // Happy path: syncIntersectionWorld calls paths, circles, and updateWorldState
        calls.length = 0;
        assert.equal(game.syncIntersectionWorld(42), true);
        assert.deepEqual(
            calls.map((c) => c[0]),
            ["updatePaths", "updateCircles", "updateWorldState"],
        );
        assert.equal(calls[0][1], laneSections);
        assert.equal(calls[0][2], intersection);
        assert.equal(calls[0][3], globalThis.__trafficityGameState);
        assert.equal(calls[2][1], laneSections);
        assert.equal(calls[2][2], junctions);
        assert.equal(calls[2][3], intersections);

        // Missing intersection returns false safely without throwing
        calls.length = 0;
        assert.equal(game.refreshTrafficLightCircles(999), false);
        assert.equal(game.syncIntersectionWorld(999), false);
        assert.equal(calls.length, 0);

        // Missing modules / saveState methods are safe no-ops and never throw
        activeModules = {};
        globalThis.__trafficityGameState = {
            saveState: {
                laneSections,
                junctions,
                intersections,
            },
        };
        assert.equal(game.allocateIntersectionPhaseId(), null);
        assert.equal(game.refreshTrafficLightCircles(42), false);
        assert.equal(game.syncIntersectionWorld(42), true);

        // Missing gameState completely returns null/false safely
        globalThis.__trafficityGameState = null;
        assert.equal(game.allocateIntersectionPhaseId(), null);
        assert.equal(game.refreshTrafficLightCircles(42), false);
        assert.equal(game.syncIntersectionWorld(42), false);
    } finally {
        globalThis.window = prevWindow;
        globalThis.document = prevDocument;
        globalThis.XMLHttpRequest = prevXhr;
        globalThis.requestAnimationFrame = prevRaf;
        globalThis.cancelAnimationFrame = prevCancelRaf;
        globalThis.__trafficityGameState = prevGameState;
        globalThis.__trafficityRouterRequire = prevRouterRequire;
    }
});
