import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import * as modEntry from "./mod.js";
import setupTrafficLightsMod, {
    PHASE_GROUP_GREEN_PALETTE,
    TURN_GROUP_COLORS,
    buildCenteredSyncTimelineLayout,
    buildSyncTimelineSvg,
    classifyTurnDirection,
    createSyncScheduler,
    findNearestOutgoingLane,
    formatCompassDirection,
    getPhaseTurnGreenColor,
    getTurnVisualStyle,
    isGroupGreenInPhase,
    isTurnGreenInPhase,
    normalizeAngle,
    remapSyncLinksPhaseId,
    resolvePhaseTurnColor,
    toggleGroupInPhase,
    toggleSingleTurn,
    toggleTurnInPhase,
    trimPolylineEnd,
} from "./mod.js";
import { replaceIntersectionPhase } from "./toolbar.js";
import { renderTurnArrow } from "./turns.js";
import { renderDelayRow, renderPhasePillRow } from "./ui-helpers.js";
import { walkModFiles } from "../../src/registry.mjs";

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
            "show_debug_info",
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

test("toggleTurnInPhase and getPhaseTurnGreenColor support individual per-turn phases with distinct green shades", () => {
    assert.equal(getPhaseTurnGreenColor(0), "#4ade80"); // default green
    assert.equal(getPhaseTurnGreenColor(1), "#2dd4bf"); // bluish-green / teal

    // Start with vanilla phase where lane 10 is green for all turns [20, 21]
    const phase = { laneEndsWithGreenLight: [10] };
    assert.equal(isTurnGreenInPhase(phase, 10, 20), true);
    assert.equal(isTurnGreenInPhase(phase, 10, 21), true);

    // Disable only turn 10->21 -> lane 10 stays in laneEndsWithGreenLight, allowedTurns["10"] = [20]
    const p1 = toggleTurnInPhase(phase, 10, 21, [20, 21]);
    assert.deepEqual(p1.laneEndsWithGreenLight, [10]);
    assert.deepEqual(p1.allowedTurns, { 10: [20] });
    assert.equal(isTurnGreenInPhase(p1, 10, 20), true);
    assert.equal(isTurnGreenInPhase(p1, 10, 21), false);

    // Disable remaining turn 10->20 -> lane 10 removed from laneEndsWithGreenLight and allowedTurns cleaned up
    const p2 = toggleTurnInPhase(p1, 10, 20, [20, 21]);
    assert.deepEqual(p2.laneEndsWithGreenLight, []);
    assert.equal(p2.allowedTurns, undefined);

    // Enable only turn 10->21 from red -> allowedTurns["10"] = [21]
    const p3 = toggleTurnInPhase(p2, 10, 21, [20, 21]);
    assert.deepEqual(p3.laneEndsWithGreenLight, [10]);
    assert.deepEqual(p3.allowedTurns, { 10: [21] });
    assert.equal(isTurnGreenInPhase(p3, 10, 20), false);
    assert.equal(isTurnGreenInPhase(p3, 10, 21), true);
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

test("turn groups toggle all assigned turns green/red together and hit-test / remap sync links", () => {
    const allTargets = new Map([
        [10, [20, 21]],
        [11, [20]],
    ]);
    const groupTurns = ["10->20", "11->20"];
    const phase = { laneEndsWithGreenLight: [] };
    assert.equal(isGroupGreenInPhase(phase, groupTurns), "none");

    const allOn = toggleGroupInPhase(phase, groupTurns, allTargets);
    assert.equal(isGroupGreenInPhase(allOn, groupTurns), "all");
    assert.equal(isTurnGreenInPhase(allOn, 10, 20), true);
    assert.equal(isTurnGreenInPhase(allOn, 10, 21), false);
    assert.equal(isTurnGreenInPhase(allOn, 11, 20), true);

    const allOff = toggleGroupInPhase(allOn, groupTurns, allTargets);
    assert.equal(isGroupGreenInPhase(allOff, groupTurns), "none");

    // Partial state turns all green on toggle
    const partial = { laneEndsWithGreenLight: [11] };
    assert.equal(isGroupGreenInPhase(partial, groupTurns), "some");
    const completed = toggleGroupInPhase(partial, groupTurns, allTargets);
    assert.equal(isGroupGreenInPhase(completed, groupTurns), "all");

    // Drag-and-connect hit test excludes same arm and respects radius
    const outs = [
        { laneId: 1, x: 10, y: 10, armIndex: 0 },
        { laneId: 2, x: 14, y: 12, armIndex: 1 },
        { laneId: 3, x: 100, y: 100, armIndex: 2 },
    ];
    assert.equal(findNearestOutgoingLane(outs, 11, 11, 20, 0)?.laneId, 2);
    assert.equal(findNearestOutgoingLane(outs, 60, 60, 15, -1), null);

    // Phase ID reallocation remaps sync links without dropping them
    const links = [
        { id: "l1", sourceIntersectionId: 5, sourcePhaseId: 100, targetIntersectionId: 6, targetPhaseId: 200, offsetSeconds: 3, enabled: true },
        { id: "l2", sourceIntersectionId: 7, sourcePhaseId: 100, targetIntersectionId: 5, targetPhaseId: 100, offsetSeconds: 2, enabled: true },
    ];
    assert.equal(remapSyncLinksPhaseId(links, 5, 100, 105), true);
    assert.equal(links[0].sourcePhaseId, 105);
    assert.equal(links[1].sourcePhaseId, 100);
    assert.equal(links[1].targetPhaseId, 105);
});

test("trimPolylineEnd shortens arrow shafts cleanly inside the arrowhead and resolvePhaseTurnColor unifies group shades", () => {
    // Polyline along X from 0 -> 20 -> 40, trimmed by 8 units should end at x = 32
    const pts = [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 40, y: 0 }];
    const trimmed = trimPolylineEnd(pts, 8);
    assert.equal(pts[pts.length - 1].x, 40, "does not mutate input polyline");
    assert.equal(trimmed.length, 3);
    assert.ok(Math.abs(trimmed[trimmed.length - 1].x - 32) < 1e-6);
    assert.equal(trimmed[trimmed.length - 1].y, 0);

    // Multi-segment trim spanning past the penultimate vertex (trim 25u from 40u -> ends at x = 15)
    const trimmedFar = trimPolylineEnd(pts, 25);
    assert.equal(trimmedFar.length, 2);
    assert.ok(Math.abs(trimmedFar[1].x - 15) < 1e-6);

    // All turns belonging to the same Turn Group get the exact same green shade regardless of idxInOrigin
    const groups = [
        { id: "g1", turnKeys: ["10->20", "11->21"] },
        { id: "g2", turnKeys: ["10->21", "12->22"] },
    ];
    assert.equal(resolvePhaseTurnColor("10->20", 0, groups, true), "#4ade80");
    assert.equal(resolvePhaseTurnColor("11->21", 2, groups, true), "#4ade80");
    assert.equal(resolvePhaseTurnColor("10->21", 0, groups, true), "#2dd4bf");
    assert.equal(resolvePhaseTurnColor("12->22", 3, groups, true), "#2dd4bf");
    assert.equal(resolvePhaseTurnColor("10->20", 0, groups, false), "#8a4242");
});

test("createSyncScheduler supports armLink, live updateLinkOffset, cancelLink, and getPendingForLink", () => {
    const scheduler = createSyncScheduler({ gracefulAmber: true, amberLeadSeconds: 1.5 });
    const link = {
        id: "live-1",
        sourceIntersectionId: 10,
        sourcePhaseId: 101,
        targetIntersectionId: 20,
        targetPhaseId: 202,
        offsetSeconds: 4,
        enabled: true,
    };
    scheduler.armLink(link, 4);
    assert.equal(scheduler.getPendingForLink("live-1")?.remainingSec, 4);

    // Updating delay from 4s -> 6s adjusts pending countdown live to 6s
    scheduler.updateLinkOffset("live-1", 6);
    assert.equal(scheduler.getPendingForLink("live-1")?.remainingSec, 6);

    // Pausing / canceling clears the pending trigger immediately
    scheduler.cancelLink("live-1");
    assert.equal(scheduler.getPendingForLink("live-1"), null);
    assert.equal(scheduler.getPendingCount(), 0);
});

test("formatCompassDirection maps all 8 Y-down directions and buildCenteredSyncTimelineLayout aligns 4p vs 5p cycles on shared seconds", () => {
    assert.equal(formatCompassDirection(10, 0), "E");
    assert.equal(formatCompassDirection(10, 10), "SE");
    assert.equal(formatCompassDirection(0, 10), "S");
    assert.equal(formatCompassDirection(-10, 10), "SW");
    assert.equal(formatCompassDirection(-10, 0), "W");
    assert.equal(formatCompassDirection(-10, -10), "NW");
    assert.equal(formatCompassDirection(0, -10), "N");
    assert.equal(formatCompassDirection(10, -10), "NE");

    // 4-phase (40s) syncing P2 -> 5-phase (48s) P3 with +6s delay
    const srcInter = {
        phaseIds: [1, 2, 3, 4],
        phases: {
            1: { durationSeconds: 12 },
            2: { durationSeconds: 8 },
            3: { durationSeconds: 15 },
            4: { durationSeconds: 5 },
        },
    };
    const tgtInter = {
        phaseIds: [11, 12, 13, 14, 15],
        phases: {
            11: { durationSeconds: 6 },
            12: { durationSeconds: 10 },
            13: { durationSeconds: 14 },
            14: { durationSeconds: 7 },
            15: { durationSeconds: 11 },
        },
    };
    const layout = buildCenteredSyncTimelineLayout(
        srcInter,
        tgtInter,
        { sourcePhaseId: 2, targetPhaseId: 13, offsetSeconds: 6 },
        {
            gracefulAmber: true,
            amberLeadSeconds: 1.5,
            srcStatus: { intersectionId: 1, currentPhaseId: 2, nextPhaseId: 3, timeRemainingSeconds: 5, areAmberLightsShowing: false, laneStates: {}, carsPassedThrough: 0 },
            tgtStatus: { intersectionId: 2, currentPhaseId: 13, nextPhaseId: 14, timeRemainingSeconds: 10, areAmberLightsShowing: false, laneStates: {}, carsPassedThrough: 0 },
        },
    );

    assert.equal(layout.srcRow.total, 40);
    assert.equal(layout.tgtRow.total, 48);
    assert.equal(layout.tMin, -5);
    assert.equal(layout.tMax, 25); // max(8, 6 + 14) + 5
    assert.equal(layout.amberStartT, 4.5);
    assert.equal(layout.amberEndT, 6);

    const srcSynced = layout.srcRow.boxes.find((b) => b.isSynced);
    const tgtSynced = layout.tgtRow.boxes.find((b) => b.isSynced);
    assert.ok(srcSynced && tgtSynced);
    // Source synced phase starts right at t = 0s; Target synced phase starts right at t = +6s
    assert.equal(srcSynced.startT, 0);
    assert.equal(srcSynced.endT, 8);
    assert.equal(tgtSynced.startT, 6);
    assert.equal(tgtSynced.endT, 20);
    // Live playheads reflect actual elapsed time (3s into P2 = +3s; 4s into P3 = 6+4 = +10s -> desynced!)
    assert.equal(layout.srcRow.playheadT, 3);
    assert.equal(layout.tgtRow.playheadT, 10);
    assert.equal(layout.tgtRow.playheadSynced, false);

    // When Source wraps to 0s on a 20s/20s +8s synced pair, Target aligns to 0s and pushes +20s to ghostPlayheads
    const twoPhase = { phaseIds: [1, 2], phases: { 1: { durationSeconds: 10 }, 2: { durationSeconds: 10 } } };
    const wrapped = buildCenteredSyncTimelineLayout(
        twoPhase,
        twoPhase,
        { sourcePhaseId: 1, targetPhaseId: 1, offsetSeconds: 8 },
        {
            srcStatus: { intersectionId: 1, currentPhaseId: 1, nextPhaseId: 2, timeRemainingSeconds: 10, areAmberLightsShowing: false, laneStates: {}, carsPassedThrough: 0 },
            tgtStatus: { intersectionId: 2, currentPhaseId: 2, nextPhaseId: 1, timeRemainingSeconds: 8, areAmberLightsShowing: false, laneStates: {}, carsPassedThrough: 0 },
        },
    );
    assert.equal(wrapped.tMin, -5);
    assert.equal(wrapped.tMax, 23); // max(10, 8 + 10) + 5
    assert.equal(wrapped.srcRow.playheadT, 0);
    assert.equal(wrapped.tgtRow.playheadT, 0);
    assert.equal(wrapped.tgtRow.playheadSynced, true);
    assert.deepEqual(wrapped.tgtRow.ghostPlayheads, [20]);
});

test("buildSyncTimelineSvg emits zero duplicate React keys across rows and separates src/tgt in keyed <g> groups", () => {
    const h = (type, props, ...children) => ({
        type,
        props: props || {},
        children: children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false),
    });

    // Deliberately share identical phase IDs [1, 2] on both intersections and trigger ghost playheads on BOTH rows
    const shared = { phaseIds: [1, 2], phases: { 1: { durationSeconds: 10 }, 2: { durationSeconds: 10 } } };
    const layout = buildCenteredSyncTimelineLayout(
        shared,
        shared,
        { sourcePhaseId: 1, targetPhaseId: 1, offsetSeconds: 8 },
        {
            gracefulAmber: true,
            amberLeadSeconds: 1.5,
            srcStatus: { intersectionId: 1, currentPhaseId: 1, nextPhaseId: 2, timeRemainingSeconds: 10, areAmberLightsShowing: false, laneStates: {}, carsPassedThrough: 0 },
            tgtStatus: { intersectionId: 2, currentPhaseId: 2, nextPhaseId: 1, timeRemainingSeconds: 5, areAmberLightsShowing: false, laneStates: {}, carsPassedThrough: 0 },
        },
    );

    const svg = buildSyncTimelineSvg(h, { layout, linkId: "sync-dup-test", linkEnabled: true });

    // Walk every sibling list in the entire SVG tree and assert 100% unique React keys
    /** @param {any} node @param {string} trail */
    const assertUniqueKeys = (node, trail) => {
        if (!node || typeof node !== "object" || !Array.isArray(node.children)) return;
        const seen = new Set();
        for (const child of node.children) {
            if (!child || typeof child !== "object") continue;
            const k = child.props?.key;
            if (k !== undefined) {
                assert.equal(seen.has(k), false, `Duplicate React key "${k}" under ${trail}`);
                seen.add(k);
            }
            assertUniqueKeys(child, `${trail}>${child.type}${k !== undefined ? `[key=${k}]` : ""}`);
        }
    };
    assertUniqueKeys(svg, "svg");

    const plotContent = svg.children.find((c) => c.props?.key === "plot-content");
    assert.ok(plotContent);
    const srcGroup = plotContent.children.find((c) => c.props?.key === "src-row");
    const tgtGroup = plotContent.children.find((c) => c.props?.key === "tgt-row");
    const connGroup = plotContent.children.find((c) => c.props?.key === "delay-connector");
    assert.ok(srcGroup && tgtGroup && connGroup);
    assert.equal(srcGroup.type, "g");
    assert.equal(tgtGroup.type, "g");
    assert.equal(connGroup.type, "g");

    // Source and Target each have exactly one primary playhead line + triangle inside their own row <g>
    assert.equal(srcGroup.children.filter((c) => c.props?.key === "src-ph-line").length, 1);
    assert.equal(srcGroup.children.filter((c) => c.props?.key === "src-ph-tri").length, 1);
    assert.equal(tgtGroup.children.filter((c) => c.props?.key === "tgt-ph-line").length, 1);
    assert.equal(tgtGroup.children.filter((c) => c.props?.key === "tgt-ph-tri").length, 1);
    // Active unsynced link renders cyan reference ghost line on Target row
    assert.equal(tgtGroup.children.filter((c) => c.props?.key === "tgt-ph-ref-ghost").length, 1);

    // Paused link hides the cyan reference ghost line on Target row
    const pausedSvg = buildSyncTimelineSvg(h, { layout, linkId: "sync-paused-test", linkEnabled: false });
    const pausedTgt = pausedSvg.children
        .find((c) => c.props?.key === "plot-content")
        .children.find((c) => c.props?.key === "tgt-row");
    assert.equal(pausedTgt.children.filter((c) => c.props?.key === "tgt-ph-ref-ghost").length, 0);
    const pausedLine = pausedTgt.children.find((c) => c.props?.key === "tgt-ph-line");
    assert.equal(pausedLine.props.strokeDasharray, "4,3");
});

test("buildCenteredSyncTimelineLayout tracks wrapped active box (k=-1/+1), amber tail strip, and edge ruler anchors", () => {
    const h = (type, props, ...children) => ({
        type,
        props: props || {},
        children: children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false),
    });

    const twoPhase = { phaseIds: [1, 2], phases: { 1: { durationSeconds: 10 }, 2: { durationSeconds: 10 } } };
    // Wrapped scenario: Source at 0s (P1), Target at 2s into P2 which appears at k=-1 ([-2, 8], holding playheadT=0)
    // and k=0 ([18, 28], holding ghostPlayhead=20). Active highlight MUST follow the k=-1 box!
    const wrapped = buildCenteredSyncTimelineLayout(
        twoPhase,
        twoPhase,
        { sourcePhaseId: 1, targetPhaseId: 1, offsetSeconds: 8 },
        {
            srcStatus: { intersectionId: 1, currentPhaseId: 1, nextPhaseId: 2, timeRemainingSeconds: 10, areAmberLightsShowing: false, laneStates: {}, carsPassedThrough: 0 },
            tgtStatus: { intersectionId: 2, currentPhaseId: 2, nextPhaseId: 1, timeRemainingSeconds: 8, areAmberLightsShowing: false, laneStates: {}, carsPassedThrough: 0 },
        },
    );
    assert.equal(wrapped.tgtRow.playheadK, -1);
    assert.equal(wrapped.tgtRow.playheadT, 0);
    const activeTgtBoxes = wrapped.tgtRow.boxes.filter((b) => b.isActive);
    assert.equal(activeTgtBoxes.length, 1);
    assert.equal(activeTgtBoxes[0].key, "-1:2");
    assert.equal(activeTgtBoxes[0].isGhost, true);
    assert.ok(activeTgtBoxes[0].startT <= wrapped.tgtRow.playheadT && wrapped.tgtRow.playheadT <= activeTgtBoxes[0].endT);
    const primaryP2 = wrapped.tgtRow.boxes.find((b) => b.key === "0:2");
    assert.equal(primaryP2?.isActive, false);

    // SVG highlights the wrapped active box with white stroke even though isGhost is true
    const wrappedSvg = buildSyncTimelineSvg(h, { layout: wrapped, linkId: "wrap-test", linkEnabled: true });
    const tgtGroup = wrappedSvg.children
        .find((c) => c.props?.key === "plot-content")
        .children.find((c) => c.props?.key === "tgt-row");
    const wrappedActiveRect = tgtGroup.children.find((c) => c.props?.key === "tgt-r--1:2");
    const wrappedInactiveRect = tgtGroup.children.find((c) => c.props?.key === "tgt-r-0:2");
    assert.equal(wrappedActiveRect.props.stroke, "#ffffff");
    assert.equal(wrappedInactiveRect.props.stroke, "#5a5e68");

    // Amber state during last 1.5s of a 10s synced green phase keeps the full box green and adds only a 1.5s amber tail strip
    const amberLayout = buildCenteredSyncTimelineLayout(
        twoPhase,
        twoPhase,
        { sourcePhaseId: 1, targetPhaseId: 1, offsetSeconds: 5 },
        {
            gracefulAmber: true,
            amberLeadSeconds: 1.5,
            srcStatus: { intersectionId: 1, currentPhaseId: 1, nextPhaseId: 2, timeRemainingSeconds: 1, areAmberLightsShowing: true, laneStates: {}, carsPassedThrough: 0 },
            tgtStatus: { intersectionId: 2, currentPhaseId: 1, nextPhaseId: 2, timeRemainingSeconds: 1, areAmberLightsShowing: true, laneStates: {}, carsPassedThrough: 0 },
        },
    );
    const amberSvg = buildSyncTimelineSvg(h, { layout: amberLayout, linkId: "amber-test", linkEnabled: true, amberLeadSeconds: 1.5 });
    const amberSrcGroup = amberSvg.children
        .find((c) => c.props?.key === "plot-content")
        .children.find((c) => c.props?.key === "src-row");
    const syncedBoxRect = amberSrcGroup.children.find((c) => c.props?.key === "src-r-0:1");
    const amberTailRect = amberSrcGroup.children.find((c) => c.props?.key === "src-amber-tail-0:1");
    assert.equal(syncedBoxRect.props.fill, "#6ac932", "synced green block stays green during amber tail");
    assert.ok(amberTailRect, "renders dedicated amber tail strip");
    assert.equal(amberTailRect.props.fill, "#e5a00d");
    assert.ok(Number(amberTailRect.props.width) < Number(syncedBoxRect.props.width) * 0.25, "amber tail covers only the final ~1.5s, not the whole 10s block");

    // Edge ruler tick labels anchor start/end so -5s and rightmost tick never clip against viewBox
    const ticksGroup = amberSvg.children.find((c) => c.props?.key === "ticks");
    const tickTexts = ticksGroup.children.filter((c) => c.type === "text");
    assert.equal(tickTexts[0].props.textAnchor, "start");
    assert.equal(tickTexts[tickTexts.length - 1].props.textAnchor, "end");
    const zeroTick = tickTexts.find((c) => c.children[0] === "0s");
    assert.equal(zeroTick.props.textAnchor, "middle");
});

test("playhead sweep simulation stays monotonic without mid-window teleports across all opening times and offsets", () => {
    const h = (type, props, ...children) => ({
        type,
        props: props || {},
        children: children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false),
    });

    const getStatus = (inter, id, t) => {
        const durs = inter.phaseIds.map((pid) => inter.phases[pid].durationSeconds);
        const total = durs.reduce((a, b) => a + b, 0);
        let mod = ((t % total) + total) % total;
        for (let i = 0; i < durs.length; i++) {
            if (mod < durs[i]) {
                const rem = durs[i] - mod;
                return {
                    intersectionId: id,
                    currentPhaseId: inter.phaseIds[i],
                    nextPhaseId: inter.phaseIds[(i + 1) % durs.length],
                    timeRemainingSeconds: rem,
                    areAmberLightsShowing: rem <= 1.5,
                };
            }
            mod -= durs[i];
        }
        throw new Error("unreachable");
    };

    const twoPhaseA = { phaseIds: [309, 310], phases: { 309: { durationSeconds: 10 }, 310: { durationSeconds: 10 } } };
    const twoPhaseB = { phaseIds: [307, 308], phases: { 307: { durationSeconds: 10 }, 308: { durationSeconds: 10 } } };
    const shortTwo = { phaseIds: [1, 2], phases: { 1: { durationSeconds: 5 }, 2: { durationSeconds: 5 } } };
    const fourPhase = { phaseIds: [1, 2, 3, 4], phases: { 1: { durationSeconds: 12 }, 2: { durationSeconds: 8 }, 3: { durationSeconds: 15 }, 4: { durationSeconds: 5 } } };
    const fivePhase = { phaseIds: [11, 12, 13, 14, 15], phases: { 11: { durationSeconds: 6 }, 12: { durationSeconds: 10 }, 13: { durationSeconds: 14 }, 14: { durationSeconds: 7 }, 15: { durationSeconds: 11 } } };

    const scenarios = [
        { src: twoPhaseA, tgt: twoPhaseB, link: { sourcePhaseId: 310, targetPhaseId: 307, offsetSeconds: 0 } },
        { src: twoPhaseA, tgt: twoPhaseB, link: { sourcePhaseId: 310, targetPhaseId: 307, offsetSeconds: 4 } },
        { src: twoPhaseA, tgt: twoPhaseB, link: { sourcePhaseId: 310, targetPhaseId: 307, offsetSeconds: 8 } },
        // Previously picked +20s ghost over the real 0s trigger when opening at t=0s!
        { src: twoPhaseA, tgt: twoPhaseB, link: { sourcePhaseId: 310, targetPhaseId: 307, offsetSeconds: 12 } },
        { src: shortTwo, tgt: shortTwo, link: { sourcePhaseId: 1, targetPhaseId: 1, offsetSeconds: 4 } },
        { src: fourPhase, tgt: fivePhase, link: { sourcePhaseId: 2, targetPhaseId: 13, offsetSeconds: 6 } },
    ];

    for (const sc of scenarios) {
        const srcStart = sc.src.phaseIds.slice(0, sc.src.phaseIds.indexOf(sc.link.sourcePhaseId))
            .reduce((s, pid) => s + sc.src.phases[pid].durationSeconds, 0);
        const tgtStart = sc.tgt.phaseIds.slice(0, sc.tgt.phaseIds.indexOf(sc.link.targetPhaseId))
            .reduce((s, pid) => s + sc.tgt.phases[pid].durationSeconds, 0);
        const srcTotal = sc.src.phaseIds.reduce((s, pid) => s + sc.src.phases[pid].durationSeconds, 0);

        let prevSrcT = null;
        let sawOffWindowBadge = false;
        for (let i = 0; i <= 40 * 4; i++) {
            const t = i * 0.25;
            const srcSt = getStatus(sc.src, 1, t);
            const tgtSt = getStatus(sc.tgt, 2, (t - (srcStart + sc.link.offsetSeconds)) + tgtStart);
            const layout = buildCenteredSyncTimelineLayout(sc.src, sc.tgt, sc.link, { srcStatus: srcSt, tgtStatus: tgtSt });

            // Trigger moment (0s) MUST place source playhead at 0s, never on a +cycle ghost
            if (Math.abs((((t - srcStart) % srcTotal) + srcTotal) % srcTotal) < 1e-6) {
                assert.equal(layout.srcRow.playheadT, 0);
            }

            if (layout.srcRow.playheadT !== null && layout.tgtRow.playheadT !== null) {
                assert.equal(layout.tgtRow.playheadSynced, true);
            }

            for (const row of [layout.srcRow, layout.tgtRow]) {
                if (row.playheadT !== null) {
                    const active = row.boxes.filter((b) => b.isActive);
                    assert.equal(active.length, 1);
                    assert.ok(row.playheadT >= active[0].startT - 1e-6 && row.playheadT <= active[0].endT + 1e-6);
                } else {
                    assert.ok(typeof row.offWindowSeconds === "number" && row.offWindowSeconds >= 0);
                    const svg = buildSyncTimelineSvg(h, { layout, linkId: "offwin-test", linkEnabled: true });
                    const plot = svg.children.find((c) => c.props?.key === "plot-content");
                    const hasBadge = plot.children.some((g) => Array.isArray(g.children) && g.children.some((c) => String(c.props?.key || "").endsWith("-off-window")));
                    assert.ok(hasBadge, "off-window rows show left-edge countdown badge");
                    sawOffWindowBadge = true;
                }
            }

            if (prevSrcT !== null && layout.srcRow.playheadT !== null && layout.srcRow.playheadT < prevSrcT - 0.5) {
                const wrapEnd = Math.min(layout.tMax, layout.tMin + layout.srcRow.total);
                assert.ok(prevSrcT >= wrapEnd - 0.5, `unexpected mid-window wrap from ${prevSrcT} to ${layout.srcRow.playheadT}`);
                assert.ok(layout.srcRow.playheadT <= layout.tMin + 0.5, `wrap did not land at tMin (${layout.tMin}), got ${layout.srcRow.playheadT}`);
            }
            prevSrcT = layout.srcRow.playheadT;
        }
        if (sc.src === fourPhase) {
            assert.equal(sawOffWindowBadge, true);
        }
    }

    // Sweep unsynced opening combinations: always one active box containing the live playhead
    for (const offset of [0, 4, 8, 12, 16]) {
        const link = { sourcePhaseId: 310, targetPhaseId: 307, offsetSeconds: offset };
        for (let s0 = 0; s0 < 20; s0 += 2) {
            for (let t0 = 0; t0 < 20; t0 += 2) {
                const layout = buildCenteredSyncTimelineLayout(twoPhaseA, twoPhaseB, link, {
                    srcStatus: getStatus(twoPhaseA, 1, s0),
                    tgtStatus: getStatus(twoPhaseB, 2, t0),
                });
                assert.ok(layout.srcRow.playheadT !== null && layout.tgtRow.playheadT !== null);
                if (s0 === 10) assert.equal(layout.srcRow.playheadT, 0);
                for (const row of [layout.srcRow, layout.tgtRow]) {
                    const active = row.boxes.filter((b) => b.isActive);
                    assert.equal(active.length, 1);
                    assert.ok(row.playheadT >= active[0].startT - 1e-6 && row.playheadT <= active[0].endT + 1e-6);
                }
            }
        }
    }
});

test("mod.js preserves all 19 named exports plus default setupTrafficLightsMod", () => {
    const expectedNamed = [
        "normalizeAngle",
        "classifyTurnDirection",
        "getTurnVisualStyle",
        "PHASE_GROUP_GREEN_PALETTE",
        "getPhaseTurnGreenColor",
        "isTurnGreenInPhase",
        "toggleTurnInPhase",
        "TURN_GROUP_COLORS",
        "resolvePhaseTurnColor",
        "isGroupGreenInPhase",
        "toggleGroupInPhase",
        "findNearestOutgoingLane",
        "remapSyncLinksPhaseId",
        "toggleSingleTurn",
        "createSyncScheduler",
        "formatCompassDirection",
        "buildCenteredSyncTimelineLayout",
        "buildSyncTimelineSvg",
        "trimPolylineEnd",
    ].sort();
    const actualNamed = Object.keys(modEntry).filter((k) => k !== "default").sort();
    assert.deepEqual(actualNamed, expectedNamed);
    assert.equal(typeof setupTrafficLightsMod, "function");
    assert.equal(normalizeAngle(Math.PI * 3), Math.PI);
    assert.ok(PHASE_GROUP_GREEN_PALETTE.length >= 4);
    assert.ok(TURN_GROUP_COLORS.length >= 4);
});

test("replaceIntersectionPhase replaces phaseId, updates currentPhaseId, remaps syncLinks, saves, and syncs world", () => {
    const intersection = {
        id: 7,
        phaseIds: [10, 20],
        phases: {
            10: { id: 10, durationSeconds: 12, laneEndsWithGreenLight: [1] },
            20: { id: 20, durationSeconds: 8, laneEndsWithGreenLight: [2] },
        },
        roadEnds: [],
    };
    let currentPhaseId = 10;
    const meta = {
        getCurrentPhaseId: () => currentPhaseId,
        setCurrentPhaseId: (_id, pid) => { currentPhaseId = pid; },
    };
    const syncLinks = [
        { id: "s1", sourceIntersectionId: 7, sourcePhaseId: 10, targetIntersectionId: 9, targetPhaseId: 30, offsetSeconds: 3, enabled: true },
        { id: "s2", sourceIntersectionId: 9, sourcePhaseId: 30, targetIntersectionId: 7, targetPhaseId: 10, offsetSeconds: 2, enabled: true },
    ];
    let savedCount = 0;
    let syncedCount = 0;
    const sfx = [];

    const ok = replaceIntersectionPhase(
        intersection,
        meta,
        10,
        (phase) => ({
            laneEndsWithGreenLight: [...phase.laneEndsWithGreenLight, 3],
            allowedTurns: { 1: [100] },
        }),
        {
            allocatePhaseId: () => 42,
            syncLinks,
            saveLinks: () => { savedCount++; },
            syncWorld: () => { syncedCount++; },
            playSfx: (name) => sfx.push(name),
        },
    );

    assert.equal(ok, true);
    assert.deepEqual(intersection.phaseIds, [42, 20]);
    assert.equal(intersection.phases[10], undefined);
    assert.deepEqual(intersection.phases[42], {
        id: 42,
        durationSeconds: 12,
        laneEndsWithGreenLight: [1, 3],
        allowedTurns: { 1: [100] },
    });
    assert.equal(currentPhaseId, 42);
    assert.equal(syncLinks[0].sourcePhaseId, 42);
    assert.equal(syncLinks[1].targetPhaseId, 42);
    assert.equal(savedCount, 1);
    assert.equal(syncedCount, 1);
    assert.deepEqual(sfx, ["click"]);

    // Non-current phase replacement does not clobber currentPhaseId and skips saveLinks if no links changed
    const ok2 = replaceIntersectionPhase(
        intersection,
        meta,
        20,
        () => ({ laneEndsWithGreenLight: [], allowedTurns: undefined }),
        {
            allocatePhaseId: () => 43,
            syncLinks,
            saveLinks: () => { savedCount++; },
            syncWorld: () => { syncedCount++; },
        },
    );
    assert.equal(ok2, true);
    assert.deepEqual(intersection.phaseIds, [42, 43]);
    assert.equal(currentPhaseId, 42);
    assert.equal(savedCount, 1);
    assert.equal(syncedCount, 2);

    // Missing phase returns false without mutating
    assert.equal(replaceIntersectionPhase(intersection, meta, 999, () => ({ laneEndsWithGreenLight: [] }), {}), false);
});

test("renderTurnArrow produces layered <g data-tmod-arrow='1'> with hit path, border, arrowhead, and fill", () => {
    const h = (type, props, ...children) => ({
        type,
        props: props || {},
        children: children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false),
    });

    const node = renderTurnArrow(h, {
        key: "10->20",
        hitPathD: "M 0 0 L 20 0",
        shaftPathD: "M 0 0 L 14 0",
        headPts: "20,0 12,4 12,-4",
        fill: "#4ade80",
        outlineColor: "#222220",
        outlineWidth: "4.2",
        headOutlineWidth: "1.4",
        fillWidth: "2.6",
        opacity: 0.9,
    });

    assert.equal(node.type, "g");
    assert.equal(node.props.key, "10->20");
    assert.equal(node.props["data-tmod-arrow"], "1");
    assert.equal(node.props.opacity, 0.9);
    assert.equal(node.children.length, 5);

    const [hitPath, outlineShaft, outlineHead, fillShaft, fillHead] = node.children;
    assert.equal(hitPath.type, "path");
    assert.equal(hitPath.props.d, "M 0 0 L 20 0");
    assert.equal(hitPath.props.stroke, "transparent");
    assert.equal(hitPath.props.strokeWidth, "14");

    assert.equal(outlineShaft.type, "path");
    assert.equal(outlineShaft.props.d, "M 0 0 L 14 0");
    assert.equal(outlineShaft.props.stroke, "#222220");
    assert.equal(outlineShaft.props.strokeWidth, "4.2");

    assert.equal(outlineHead.type, "polygon");
    assert.equal(outlineHead.props.points, "20,0 12,4 12,-4");
    assert.equal(outlineHead.props.fill, "#222220");
    assert.equal(outlineHead.props.strokeWidth, "1.4");

    assert.equal(fillShaft.type, "path");
    assert.equal(fillShaft.props.d, "M 0 0 L 14 0");
    assert.equal(fillShaft.props.stroke, "#4ade80");
    assert.equal(fillShaft.props.strokeWidth, "2.6");

    assert.equal(fillHead.type, "polygon");
    assert.equal(fillHead.props.points, "20,0 12,4 12,-4");
    assert.equal(fillHead.props.fill, "#4ade80");
    assert.equal(fillHead.props.stroke, "none");
});

test("renderDelayRow and renderPhasePillRow wire range controls, stepping, aria-pressed, data-phase-id, and unique keys", () => {
    const h = (type, props, ...children) => ({
        type,
        props: props || {},
        children: children.flat(Infinity).filter((c) => c !== null && c !== undefined && c !== false),
    });

    const changes = [];
    const steps = [];
    const delayNode = renderDelayRow(h, {
        label: "Delay: 4s",
        value: 4,
        min: 0,
        max: 30,
        step: 0.5,
        onChange: (v) => changes.push(v),
        onStep: (d) => steps.push(d),
    });

    assert.equal(delayNode.props.className, "tmod-tl-delay-row");
    const labelSpan = delayNode.children.find((c) => c.type === "span");
    const buttons = delayNode.children.filter((c) => c.type === "button");
    const rangeInput = delayNode.children.find((c) => c.type === "input");
    assert.equal(labelSpan.children[0], "Delay: 4s");
    assert.equal(buttons[0].children[0], "-1s");
    assert.equal(buttons[1].children[0], "+1s");
    assert.equal(rangeInput.props.min, "0");
    assert.equal(rangeInput.props.max, "30");
    assert.equal(rangeInput.props.step, "0.5");
    assert.equal(rangeInput.props.value, "4");

    buttons[0].props.onClick();
    buttons[1].props.onClick();
    assert.deepEqual(steps, [-1, 1]);
    rangeInput.props.onChange({ target: { value: "7.5" } });
    assert.deepEqual(changes, [7.5]);

    // When onStep is omitted, -1s/+1s fall back to onChange clamped to min
    const fallbackChanges = [];
    const noStepDelay = renderDelayRow(h, {
        value: 0,
        min: 0,
        max: 30,
        step: 1,
        onChange: (v) => fallbackChanges.push(v),
    });
    const noStepButtons = noStepDelay.children.filter((c) => c.type === "button");
    noStepButtons[0].props.onClick();
    noStepButtons[1].props.onClick();
    assert.deepEqual(fallbackChanges, [0, 1]);

    // renderPhasePillRow renders unique src-phase-* / tgt-phase-* keys, aria-pressed, data-phase-id, and active class
    const selectedSrc = [];
    const selectedTgt = [];
    const srcRow = renderPhasePillRow(h, {
        label: "When this phase is on:",
        phaseIds: [101, 102],
        activePhaseId: "102",
        keyPrefix: "src-phase",
        onSelect: (pid) => selectedSrc.push(pid),
    });
    const tgtRow = renderPhasePillRow(h, {
        label: "Trigger target phase:",
        phaseIds: [101, 102],
        activePhaseId: "101",
        keyPrefix: "tgt-phase",
        onSelect: (pid) => selectedTgt.push(pid),
    });

    const srcBtns = srcRow.children[1].children;
    const tgtBtns = tgtRow.children[1].children;
    assert.deepEqual(srcBtns.map((b) => b.props.key), ["src-phase-101", "src-phase-102"]);
    assert.deepEqual(tgtBtns.map((b) => b.props.key), ["tgt-phase-101", "tgt-phase-102"]);
    assert.equal(new Set([...srcBtns, ...tgtBtns].map((b) => b.props.key)).size, 4);

    assert.equal(srcBtns[0].props["aria-pressed"], false);
    assert.equal(srcBtns[1].props["aria-pressed"], true);
    assert.equal(srcBtns[1].props["data-phase-id"], "102");
    assert.match(srcBtns[1].props.className, /\bactive\b/);
    assert.doesNotMatch(srcBtns[0].props.className, /\bactive\b/);

    let stopped = false;
    srcBtns[0].props.onClick({ stopPropagation: () => { stopped = true; } });
    tgtBtns[1].props.onClick({ stopPropagation: () => {} });
    assert.equal(stopped, true);
    assert.deepEqual(selectedSrc, [101]);
    assert.deepEqual(selectedTgt, [102]);
});

test("static hygiene: no raw Parcel IDs, private globals, or any casts; requireModule only in mod.js without duplicates", () => {
    const jsFiles = fs.readdirSync(__dirname).filter((f) => f.endsWith(".js")).sort();
    assert.deepEqual(jsFiles, ["mod.js", "sync-scheduler.js", "sync-timeline.js", "toolbar.js", "turns.js", "ui-helpers.js"]);

    const parcelIdRe = /(["'])(?=[A-Za-z0-9]{5}\1)(?!REACT\1)(?:(?=[A-Za-z0-9]*\d)(?=[A-Za-z0-9]*[A-Za-z])|(?=[A-Za-z0-9]*[a-z][A-Za-z0-9]*[A-Z]))[A-Za-z0-9]{5}\1/g;
    const anyCastRe = /@type\s*\{[^}]*\bany\b[^}]*\}|:\s*any\b/g;
    /** @type {string[]} */
    const modRequireKeys = [];

    for (const file of jsFiles) {
        const src = fs.readFileSync(path.join(__dirname, file), "utf8");
        assert.equal(src.includes("requireRouterModule"), false, `${file} must not reference requireRouterModule`);
        assert.equal(src.includes("__trafficity"), false, `${file} must not reference __trafficity`);
        assert.deepEqual(src.match(parcelIdRe) || [], [], `${file} must not contain 5-char Parcel module IDs`);
        assert.deepEqual(src.match(anyCastRe) || [], [], `${file} must not contain any casts or ': any' annotations`);

        const reqMatches = [...src.matchAll(/game\.requireModule\(\s*["']([^"']+)["']\s*\)/g)];
        if (file !== "mod.js") {
            assert.equal(src.includes("game.requireModule("), false, `${file} must not call game.requireModule directly`);
        } else {
            for (const m of reqMatches) {
                assert.match(m[1], /^[A-Z][A-Z0-9_]+$/, `requireModule key "${m[1]}" must be a symbolic game.MODULES key`);
                modRequireKeys.push(m[1]);
            }
        }
    }

    assert.ok(modRequireKeys.length > 0, "mod.js should resolve game modules");
    assert.equal(
        new Set(modRequireKeys).size,
        modRequireKeys.length,
        `mod.js must not duplicate game.requireModule keys: ${modRequireKeys.join(", ")}`,
    );
});

test("walkModFiles includes all multi-file .js modules and excludes mod.test.mjs", async () => {
    const files = await walkModFiles(__dirname, { excludeNames: ["settings.toml"], excludeExts: [".test.mjs", ".zip"] });
    for (const expected of [
        "mod.js",
        "mod.json",
        "style.css",
        "sync-scheduler.js",
        "sync-timeline.js",
        "toolbar.js",
        "turns.js",
        "ui-helpers.js",
    ]) {
        assert.ok(files.includes(expected), `walkModFiles must include ${expected}`);
    }
    assert.equal(files.includes("mod.test.mjs"), false, "walkModFiles must exclude mod.test.mjs");
});
