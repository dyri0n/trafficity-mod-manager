import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
    classifyTurnDirection,
    createSyncScheduler,
    getTurnVisualStyle,
    toggleSingleTurn,
} from "./mod.js";

const require = createRequire(import.meta.url);
const { extractSettingsSchema, extractConfigValues } = require("../../src/toml.cjs");
const __dirname = path.dirname(fileURLToPath(import.meta.url));

test("traffic-lights manifest and settings.toml schema are valid", () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, "mod.json"), "utf8"));
    assert.equal(manifest.id, "traffic-lights");
    assert.equal(manifest.entry, "mod.js");
    assert.deepEqual(manifest.styles, ["style.css"]);
    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, "../../package.json"), "utf8"));
    assert.equal(manifest.modloaderVersion, pkg.version.replace(/-.*$/, ""));

    const rawToml = fs.readFileSync(path.join(__dirname, "settings.toml"), "utf8");
    const schema = extractSettingsSchema(rawToml);
    assert.deepEqual(
        schema.map((s) => s.key),
        [
            "enable_single_turn_coloring",
            "enable_traffic_light_sync",
            "hud_panel_scale",
            "graceful_amber_on_sync",
            "show_sync_links_on_map",
        ],
    );
    const vals = extractConfigValues(rawToml);
    assert.equal(vals.enable_single_turn_coloring, true);
    assert.equal(vals.enable_traffic_light_sync, true);
    assert.equal(vals.graceful_amber_on_sync, true);
});

test("classifyTurnDirection and getTurnVisualStyle map front/left/right to solid, white-striped, and black-striped", () => {
    // Pixi Y-down: East (0) -> East (0) = straight; North (-PI/2) = left; South (+PI/2) = right
    assert.equal(classifyTurnDirection(0, 0.1), "straight");
    assert.equal(classifyTurnDirection(0, -Math.PI / 2), "left");
    assert.equal(classifyTurnDirection(0, Math.PI / 2), "right");

    const front = getTurnVisualStyle("#38bdf8", "straight");
    assert.equal(front.pattern, "solid");
    assert.equal(front.stripeColor, null);

    const left = getTurnVisualStyle("#38bdf8", "left");
    assert.equal(left.pattern, "white-striped");
    assert.equal(left.stripeColor, "#ffffff");

    const right = getTurnVisualStyle("#38bdf8", "right");
    assert.equal(right.pattern, "black-striped");
    assert.equal(right.stripeColor, "#171717");
});

test("toggleSingleTurn removes or adds only the targeted turn without wiping sibling turns", () => {
    const laneEnd = { lanePointLocator: { laneSectionId: 10, pointIndex: 5 }, targetLaneSectionIds: [20, 21, 22] };
    const gameState = {
        saveState: {
            intersections: {
                1: {
                    id: 1,
                    phaseIds: [100],
                    phases: { 100: { id: 100, durationSeconds: 10, laneEndsWithGreenLight: [10] } },
                    roadEnds: [{ laneEnds: [laneEnd] }],
                },
            },
        },
    };
    const calls = [];
    const connMod = {
        addIntersectionLaneConnection: (_gs, _iid, src, tgt) => {
            calls.push(["add", src, tgt]);
            laneEnd.targetLaneSectionIds.push(tgt);
            return true;
        },
        removeIntersectionLaneConnection: (_gs, _iid, src, tgt) => {
            calls.push(["remove", src, tgt]);
            laneEnd.targetLaneSectionIds = laneEnd.targetLaneSectionIds.filter((id) => id !== tgt);
        },
    };

    // Disable only turn 21 -> 20 and 22 remain untouched
    assert.equal(toggleSingleTurn(gameState, 1, 10, 21, connMod), false);
    assert.deepEqual(laneEnd.targetLaneSectionIds, [20, 22]);

    // Re-enable turn 21
    assert.equal(toggleSingleTurn(gameState, 1, 10, 21, connMod), true);
    assert.deepEqual(laneEnd.targetLaneSectionIds, [20, 22, 21]);
    assert.deepEqual(calls, [["remove", 10, 21], ["add", 10, 21]]);
});

test("createSyncScheduler triggers graceful amber lead-in and switches target phase after exact sim-time offset", () => {
    const scheduler = createSyncScheduler({ gracefulAmber: true, amberLeadSeconds: 1.5 });
    const links = [
        {
            id: "l1",
            sourceIntersectionId: 1,
            sourcePhaseId: 101,
            targetIntersectionId: 2,
            targetPhaseId: 202,
            offsetSeconds: 4.0,
            enabled: true,
        },
    ];

    let srcPhase = 100;
    let srcRem = 5.0;
    let tgtPhase = 201;
    let tgtAmber = false;
    /** @type {Array<{ id: number, phaseId: number, opts: unknown }>} */
    const setPhaseCalls = [];

    const getStatus = (id) => {
        if (id === 1) {
            return {
                intersectionId: 1,
                currentPhaseId: srcPhase,
                nextPhaseId: 101,
                timeRemainingSeconds: srcRem,
                areAmberLightsShowing: false,
                laneStates: {},
                carsPassedThrough: 0,
            };
        }
        return {
            intersectionId: 2,
            currentPhaseId: tgtPhase,
            nextPhaseId: 202,
            timeRemainingSeconds: 8.0,
            areAmberLightsShowing: tgtAmber,
            laneStates: {},
            carsPassedThrough: 0,
        };
    };
    const setPhase = (id, phaseId, opts) => {
        setPhaseCalls.push({ id, phaseId, opts: opts || null });
        if (opts?.amberOnly) {
            tgtAmber = true;
        } else {
            tgtPhase = phaseId;
            tgtAmber = false;
        }
        return true;
    };

    // Initial tick in phase 100 (baseline)
    scheduler.step(getStatus, setPhase, links);
    assert.equal(scheduler.getPendingCount(), 0);

    // Rising edge: Light 1 enters Group A (101)
    srcPhase = 101;
    srcRem = 10.0;
    scheduler.step(getStatus, setPhase, links);
    assert.equal(scheduler.getPendingCount(), 1);
    assert.equal(setPhaseCalls.length, 0);

    // Game paused (srcRem unchanged) -> countdown does not advance
    scheduler.step(getStatus, setPhase, links);
    assert.equal(setPhaseCalls.length, 0);

    // Advance 2.0s (remaining 2.0s > 1.5s amber lead) -> still waiting
    srcRem = 8.0;
    scheduler.step(getStatus, setPhase, links);
    assert.equal(setPhaseCalls.length, 0);

    // Advance 1.0s (remaining 1.0s <= 1.5s) -> triggers graceful amber lead-in!
    srcRem = 7.0;
    scheduler.step(getStatus, setPhase, links);
    assert.equal(setPhaseCalls.length, 1);
    assert.equal(setPhaseCalls[0].id, 2);
    assert.equal(setPhaseCalls[0].opts.amberOnly, true);

    // Advance 1.0s (remaining 0.0s) -> switches Light 2 to Group A' (202)!
    srcRem = 6.0;
    scheduler.step(getStatus, setPhase, links);
    assert.equal(setPhaseCalls.length, 2);
    assert.equal(setPhaseCalls[1].id, 2);
    assert.equal(setPhaseCalls[1].phaseId, 202);
    assert.equal(setPhaseCalls[1].opts, null);
    assert.equal(scheduler.getPendingCount(), 0);
});
