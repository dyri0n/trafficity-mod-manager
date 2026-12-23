import {
    formatCompassDirection,
    getIntersectionCenter,
    remapSyncLinksPhaseId,
} from "./sync-scheduler.js";
import { createSyncTimelineCard } from "./sync-timeline.js";
import {
    TURN_GROUP_COLORS,
    buildArrowheadPoints,
    buildRoadBackdropNode,
    collectIntersectionTurns,
    findNearestOutgoingLane,
    isGroupGreenInPhase,
    isTurnGreenInPhase,
    pointsToSvgPath,
    renderTurnArrow,
    resolvePhaseTurnColor,
    toggleGroupInPhase,
    toggleSingleTurn,
    toggleTurnInPhase,
    trimPolylineEnd,
} from "./turns.js";
import { renderDelayRow, renderPhasePillRow } from "./ui-helpers.js";

/** @typedef {import("./sync-scheduler.js").TrafficLightSyncLink} TrafficLightSyncLink */
/** @typedef {import("./turns.js").DragConnectionState} DragConnectionState */
/** @typedef {import("./turns.js").ModIntersectionRecord} ModIntersectionRecord */
/** @typedef {import("./turns.js").TurnGroup} TurnGroup */

/**
 * Replaces an intersection phase by allocating a new phase ID, applying `mutateFn`,
 * updating `phaseIds`/`phases` and `currentPhaseId`, remapping sync links, and syncing world state.
 * @param {TrafficityIntersectionRecord} intersection
 * @param {TrafficitySaveState["intersectionMetadata"] | null | undefined} meta
 * @param {number} phaseId
 * @param {(phase: TrafficityIntersectionRecord["phases"][number]) => { laneEndsWithGreenLight: number[], allowedTurns?: Record<string, number[]> }} mutateFn
 * @param {{
 *   allocatePhaseId?: () => number | null | undefined,
 *   syncLinks?: TrafficLightSyncLink[],
 *   saveLinks?: () => void,
 *   syncWorld?: () => void,
 *   playSfx?: (name: string) => void,
 * }} ctx
 */
export const replaceIntersectionPhase = (intersection, meta, phaseId, mutateFn, ctx) => {
    ctx.playSfx?.("click");
    const phase = intersection.phases[phaseId];
    if (!phase) return false;
    const allocated = ctx.allocatePhaseId?.();
    const newId = typeof allocated === "number" ? allocated : phaseId;
    const updated = mutateFn(phase);
    const nextPhase = {
        ...phase,
        id: newId,
        laneEndsWithGreenLight: updated.laneEndsWithGreenLight,
        ...(updated.allowedTurns && Object.keys(updated.allowedTurns).length > 0
            ? { allowedTurns: updated.allowedTurns }
            : { allowedTurns: undefined }),
    };
    const idx = intersection.phaseIds.indexOf(phaseId);
    if (idx !== -1) intersection.phaseIds[idx] = newId;
    delete intersection.phases[phaseId];
    intersection.phases[newId] = nextPhase;
    if (meta && meta.getCurrentPhaseId(intersection.id) === phaseId) {
        meta.setCurrentPhaseId(intersection.id, newId);
    }
    if (Array.isArray(ctx.syncLinks) && remapSyncLinksPhaseId(ctx.syncLinks, intersection.id, phaseId, newId)) {
        ctx.saveLinks?.();
    }
    ctx.syncWorld?.();
    return true;
};

/**
 * Deletes an intersection traffic light (preferring native undo when just created, otherwise
 * calling `confirmDraftConstruction` + direct cleanup + best-effort stub reconnection).
 * @param {{
 *   game: TrafficityGameFacade,
 *   gameState: TrafficityGameState,
 *   ss: TrafficitySaveState,
 *   intersection: TrafficityIntersectionRecord,
 *   syncState: {
 *     getLinks: () => TrafficLightSyncLink[],
 *     setLinks: (next: TrafficLightSyncLink[]) => void,
 *     saveLinks: () => void,
 *   },
 *   closeToolbar: () => void,
 *   deps: {
 *     gfxMod: TrafficityModuleMap["INTERSECTION_GRAPHICS"] | null | undefined,
 *     roadConfirmMod: TrafficityModuleMap["ROAD_CONFIRM"] | null | undefined,
 *     roadConstMod: TrafficityModuleMap["ROAD_CONSTRUCTION"] | null | undefined,
 *   },
 * }} ctx
 */
export const deleteTrafficLightAction = ({ game, gameState, ss, intersection, syncState, closeToolbar, deps }) => {
    const { gfxMod, roadConfirmMod, roadConstMod } = deps;
    const targetId = intersection.id;
    const roadEndsSnapshot = (intersection.roadEnds || []).map((re) => ({
        lanes: (re.laneEnds || []).map((le) => {
            const sec = ss?.laneSections?.[le.lanePointLocator.laneSectionId];
            const pt = sec?.points?.pointOrUndefined?.(le.lanePointLocator.pointIndex);
            return {
                laneSectionId: le.lanePointLocator.laneSectionId,
                pointIndex: le.lanePointLocator.pointIndex,
                x: pt?.x ?? 0,
                y: pt?.y ?? 0,
                a: pt?.a ?? 0,
            };
        }),
    }));

    // Remove any sync links referencing this intersection
    const currentLinks = syncState.getLinks();
    const filteredLinks = currentLinks.filter((l) => l.sourceIntersectionId !== targetId && l.targetIntersectionId !== targetId);
    if (filteredLinks.length !== currentLinks.length) {
        syncState.setLinks(filteredLinks);
        syncState.saveLinks();
    }

    // Case A: if just placed (top undo entry created this intersection), undo restores the exact prior road/junction
    try {
        const undoApi = typeof game.getUndoApi === "function" ? game.getUndoApi() : null;
        const hist = undoApi?.undoHistory?.getUndoHistory?.(ss);
        const top = hist?.entries?.[hist.entries.length - 1];
        const justCreatedHere = Boolean(
            top?.subRecords?.some(
                (sr) =>
                    sr.kind === "confirm" &&
                    sr.record?.createdIntersections?.some((ci) => Number(ci.id) === targetId),
            ),
        );
        if (justCreatedHere && typeof game.undo === "function") {
            game.undo();
            return;
        }
    } catch {
        // Fall through to direct deletion
    }

    // Case B: delete intersection via engine confirmDraftConstruction (refunds cost & clears locks)
    const confirmFn = roadConfirmMod?.confirmDraftConstruction;
    if (typeof confirmFn === "function") {
        try {
            confirmFn(gameState, {
                exists: true,
                steps: [{ type: "delete intersection", intersectionId: targetId }],
            });
        } catch {
            // Fall through to direct cleanup below
        }
    }

    if (ss?.intersections?.[targetId]) {
        delete ss.intersections[targetId];
        for (const sec of Object.values(ss.laneSections || {})) {
            if (sec.intersectionIdAtStart === targetId) sec.intersectionIdAtStart = undefined;
            if (sec.intersectionIdAtEnd === targetId) sec.intersectionIdAtEnd = undefined;
        }
        /** @type {any} */ (gfxMod)?.removeIntersectionGraphics?.(gameState, targetId);
        /** @type {any} */ (ss).updateWorldState?.(ss.laneSections, ss.junctions, ss.intersections);
    }

    // Best-effort: reconnect opposing road stubs using native road construction if available
    const buildRoadFn = /** @type {any} */ (roadConstMod)?.getRoadConstructionAction;
    if (typeof buildRoadFn === "function" && typeof confirmFn === "function" && roadEndsSnapshot.length >= 2) {
        try {
            const roadDef = /** @type {any} */ (gameState).selectedRoadDefinition;
            if (roadDef) {
                const used = new Set();
                for (let i = 0; i < roadEndsSnapshot.length; i++) {
                    if (used.has(i)) continue;
                    const a = roadEndsSnapshot[i].lanes[0];
                    if (!a) continue;
                    let bestJ = -1;
                    let bestDot = -0.7;
                    const aDir = a.pointIndex === 0 ? a.a : a.a + Math.PI;
                    for (let j = i + 1; j < roadEndsSnapshot.length; j++) {
                        if (used.has(j)) continue;
                        const b = roadEndsSnapshot[j].lanes[0];
                        if (!b) continue;
                        const bDir = b.pointIndex === 0 ? b.a : b.a + Math.PI;
                        const dot = Math.cos(aDir) * Math.cos(bDir) + Math.sin(aDir) * Math.sin(bDir);
                        if (dot < bestDot) {
                            bestDot = dot;
                            bestJ = j;
                        }
                    }
                    if (bestJ !== -1) {
                        used.add(i);
                        used.add(bestJ);
                        const b = roadEndsSnapshot[bestJ].lanes[0];
                        const action = buildRoadFn(
                            gameState,
                            { type: "absolute", x: a.x, y: a.y },
                            { type: "absolute", x: b.x, y: b.y },
                            roadDef,
                        );
                        if (action?.exists) {
                            confirmFn(gameState, action);
                        }
                    }
                }
            }
        } catch {
            // Leave clean open stubs if auto-bridge cannot match geometry
        }
    }

    closeToolbar();
};

/**
 * Installs the in-place `IntersectionToolbar` replacement with single-turn coloring,
 * turn groups, free-flow toggle, and the Green-Wave sync tab.
 * @param {{
 *   mods: TrafficityModsApi,
 *   game: TrafficityGameFacade,
 *   config: {
 *     enableTurnColoring: boolean,
 *     enableSync: boolean,
 *     panelScale: number,
 *     gracefulAmber: boolean,
 *     showDebugInfo: boolean,
 *   },
 *   syncState: {
 *     getLinks: () => TrafficLightSyncLink[],
 *     setLinks: (next: TrafficLightSyncLink[]) => void,
 *     saveLinks: () => void,
 *     scheduler: ReturnType<typeof import("./sync-scheduler.js").createSyncScheduler>,
 *     setPreviewTargetIntersectionId: (id: number | null) => void,
 *   },
 *   deps: {
 *     toolbarMod: TrafficityModuleMap["INTERSECTION_TOOLBAR"] | null | undefined,
 *     svgMod: TrafficityModuleMap["INTERSECTION_SVG"] | null | undefined,
 *     React: TrafficityModuleMap["REACT"] | null | undefined,
 *     connMod: TrafficityModuleMap["INTERSECTION_CONNECTIONS"] | null | undefined,
 *     gfxMod: TrafficityModuleMap["INTERSECTION_GRAPHICS"] | null | undefined,
 *     pathsMod: TrafficityModuleMap["INTERSECTION_PATHS"] | null | undefined,
 *     shapeMod: TrafficityModuleMap["INTERSECTION_SHAPE_SVG"] | null | undefined,
 *     laneSvgMod: TrafficityModuleMap["LANE_PATH_SVG"] | null | undefined,
 *     renderColors: TrafficityModuleMap["RENDER_COLORS"] | null | undefined,
 *     roadConst: TrafficityModuleMap["ROAD_CONSTANTS"] | null | undefined,
 *     roadConfirmMod: TrafficityModuleMap["ROAD_CONFIRM"] | null | undefined,
 *     roadConstMod: TrafficityModuleMap["ROAD_CONSTRUCTION"] | null | undefined,
 *     connectDirectedMod: TrafficityModuleMap["CONNECT_DIRECTED_POINTS"] | null | undefined,
 *     genPathMod: TrafficityModuleMap["GENERATE_PATH_POINTS"] | null | undefined,
 *   },
 * }} opts
 */
export const installToolbarReplacement = ({ game, config, syncState, deps }) => {
    const { enableTurnColoring, enableSync, panelScale, gracefulAmber, showDebugInfo } = config;
    const {
        toolbarMod,
        svgMod,
        React,
        connMod,
        gfxMod,
        pathsMod,
        shapeMod,
        laneSvgMod,
        renderColors,
        roadConst,
        roadConfirmMod,
        roadConstMod,
        connectDirectedMod,
        genPathMod,
    } = deps;

    if (!toolbarMod || !svgMod?.IntersectionSVG || !React?.createElement) {
        return false;
    }

    const h = React.createElement;
    const NativeIntersectionSVG = svgMod.IntersectionSVG;
    const { scheduler } = syncState;
    const SyncTimelineCard = createSyncTimelineCard(h, React, { game, scheduler, gracefulAmber, showDebugInfo });

    /**
     * Isolated phase header banner so the 200ms progress-bar update only re-renders
     * this tiny bar and never forces SVG re-renders across the toolbar.
     * @param {{
     *   label: string,
     *   isCurrent: boolean,
     *   meta: TrafficitySaveState["intersectionMetadata"] | null | undefined,
     *   intersectionId: number,
     *   durationSeconds: number,
     *   onJump: () => void,
     * }} props
     */
    const PhaseBanner = ({ label, isCurrent, meta, intersectionId, durationSeconds, onJump }) => {
        const computePct = () => {
            if (!isCurrent || !meta) return 0;
            const rem = Number(meta.getTimeRemainingInPhase?.(intersectionId) ?? 0);
            const dur = Math.max(1, Number(durationSeconds) || 10);
            return Math.max(0, Math.min(100, ((dur - rem) / dur) * 100));
        };
        const [pct, setPct] = React.useState(computePct);

        React.useEffect(() => {
            if (!isCurrent || !meta) {
                setPct(0);
                return undefined;
            }
            setPct(computePct());
            const id = window.setInterval(() => {
                setPct(computePct());
            }, 200);
            return () => window.clearInterval(id);
        }, [isCurrent, meta, intersectionId, durationSeconds]);

        const pctStr = `${pct.toFixed(1)}%`;
        return h(
            "div",
            {
                className: `tmod-tl-phase-banner${isCurrent ? " active" : ""}`,
                style: isCurrent
                    ? { background: `linear-gradient(to right, #58a12d 0%, #58a12d ${pctStr}, #6ac932 ${pctStr}, #6ac932 100%)` }
                    : undefined,
                onClick: isCurrent ? undefined : onJump,
                title: isCurrent ? "Currently active phase" : `Click to jump immediately to ${label}`,
            },
            isCurrent ? `${label} (Active)` : label,
        );
    };

    /** @param {{ gameState: TrafficityGameState }} props */
    const ReplacedIntersectionToolbar = ({ gameState }) => {
        const [renderVersion, setRenderVersion] = React.useState(0);
        const [activePhaseId, setActivePhaseId] = React.useState(/** @type {number | null} */ (null));
        const [activeTab, setActiveTab] = React.useState("phases");
        const [editingGroupId, setEditingGroupId] = React.useState(/** @type {string | null} */ (null));
        const [hoveredGroupId, setHoveredGroupId] = React.useState(/** @type {string | null} */ (null));
        const [dragConn, setDragConn] = React.useState(/** @type {DragConnectionState | null} */ (null));
        const dragConnRef = React.useRef(/** @type {DragConnectionState | null} */ (null));
        dragConnRef.current = dragConn;
        const [hoveredTurnKey, setHoveredTurnKey] = React.useState(/** @type {string | null} */ (null));
        const [hoveredPhaseArrowKey, setHoveredPhaseArrowKey] = React.useState(/** @type {string | null} */ (null));
        const [draftSourcePhase, setDraftSourcePhase] = React.useState("");
        const [draftTargetLight, setDraftTargetLight] = React.useState("");
        const [draftTargetPhase, setDraftTargetPhase] = React.useState("");
        const [draftOffset, setDraftOffset] = React.useState(4);
        const [hoveredTargetLightId, setHoveredTargetLightId] = React.useState(/** @type {number | null} */ (null));
        const [lightPickerOpen, setLightPickerOpen] = React.useState(false);

        const forceRefresh = React.useCallback(() => {
            setRenderVersion((v) => v + 1);
        }, []);

        const isEditingThis = gameState?.uiMode?.mode === "intersection editing" && typeof gameState.uiMode.intersectionId === "number";
        const editingIntersectionId = isEditingThis ? /** @type {number} */ (gameState.uiMode?.intersectionId) : null;
        const ss = gameState?.saveState;
        const intersection = editingIntersectionId !== null ? ss?.intersections?.[editingIntersectionId] ?? null : null;

        // Reset per-intersection draft form when switching between traffic lights;
        // seed from the first existing link on this light so Delay & phase pills start in sync.
        React.useEffect(() => {
            const existing = editingIntersectionId !== null
                ? syncState.getLinks().find((l) => l.sourceIntersectionId === editingIntersectionId && ss?.intersections?.[l.targetIntersectionId])
                : null;
            if (existing) {
                setDraftSourcePhase(String(existing.sourcePhaseId));
                setDraftTargetLight(String(existing.targetIntersectionId));
                setDraftTargetPhase(String(existing.targetPhaseId));
                setDraftOffset(Math.max(0, Number(existing.offsetSeconds) || 0));
            } else {
                setDraftSourcePhase("");
                setDraftTargetLight("");
                setDraftTargetPhase("");
            }
            setHoveredTargetLightId(null);
            setLightPickerOpen(false);
            setEditingGroupId(null);
            setHoveredGroupId(null);
        }, [editingIntersectionId]);

        // Clear cyan map preview target whenever leaving Green-Wave tab or closing toolbar,
        // and reset isPointerOverUi on unmount so closing the panel underneath the cursor never locks world input.
        React.useEffect(() => {
            if (!isEditingThis || activeTab !== "sync") {
                syncState.setPreviewTargetIntersectionId(null);
            }
            return () => {
                syncState.setPreviewTargetIntersectionId(null);
            };
        }, [isEditingThis, activeTab]);

        React.useEffect(() => {
            return () => {
                if (gameState) {
                    /** @type {any} */ (gameState).isPointerOverUi = false;
                }
            };
        }, [gameState]);

        // Cheap active-phase watcher: only triggers parent render when active phase actually switches (~every 10s).
        // Sync timeline cards own their own 150ms live timers so form controls never re-render on ticks.
        React.useEffect(() => {
            const metaRef = ss?.intersectionMetadata;
            if (editingIntersectionId === null || !metaRef) return undefined;
            const readCur = () => {
                const cid = metaRef.getCurrentPhaseId?.(editingIntersectionId);
                return typeof cid === "number" ? cid : null;
            };
            setActivePhaseId(readCur());
            const id = window.setInterval(() => {
                const nextId = readCur();
                setActivePhaseId((prev) => (prev === nextId ? prev : nextId));
            }, 250);
            return () => window.clearInterval(id);
        }, [ss, editingIntersectionId]);

        const closeToolbar = React.useCallback(() => {
            if (!gameState) return;
            gameState.setWorldSelectionGraphic?.(null);
            gameState.uiMode = { mode: "roads" };
            if (gameState.worldSelection) {
                gameState.worldSelection = { type: "none" };
            }
            /** @type {any} */ (gameState).isPointerOverUi = false;
            game.playSfx?.("click");
            gameState.requestUiRefresh?.();
        }, [gameState]);

        // Right-click outside the diagram/arrows closes the traffic light editor
        React.useEffect(() => {
            if (!isEditingThis) return undefined;
            /** @param {MouseEvent} ev */
            const onContextMenu = (ev) => {
                if (dragConnRef.current) return;
                const targetEl = /** @type {Element | null} */ (ev.target);
                if (
                    targetEl &&
                    typeof targetEl.closest === "function" &&
                    targetEl.closest("[data-tmod-arrow], .tmod-tl-svg-box, .tmod-tl-phase-graphic")
                ) {
                    return;
                }
                ev.preventDefault();
                ev.stopImmediatePropagation();
                closeToolbar();
            };
            window.addEventListener("contextmenu", onContextMenu, true);
            return () => window.removeEventListener("contextmenu", onContextMenu, true);
        }, [isEditingThis, closeToolbar]);

        // Memoized geometry: only recomputes on intersection change or explicit mutation (never on hover/tick!)
        const turnData = React.useMemo(() => {
            if (!intersection || !ss) return null;
            return collectIntersectionTurns(gameState, intersection, connMod, roadConst);
        }, [gameState, ss, intersection, editingIntersectionId, renderVersion]);

        const viewBox = React.useMemo(() => {
            if (!turnData) return null;
            const allPts = [
                ...turnData.incomingLanes.map((l) => ({ x: l.rawX, y: l.rawY })),
                ...turnData.outgoingLanes.map((l) => ({ x: l.rawX, y: l.rawY })),
            ];
            if (allPts.length < 2) return null;
            let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
            for (const p of allPts) {
                if (p.x < minX) minX = p.x;
                if (p.y < minY) minY = p.y;
                if (p.x > maxX) maxX = p.x;
                if (p.y > maxY) maxY = p.y;
            }
            const laneWidth = roadConst?.LANE_WIDTH ?? 20;
            const sidewalkWidth = roadConst?.SIDEWALK_WIDTH ?? 3;
            const pad = laneWidth / 2 + sidewalkWidth + 4;
            return `${(minX - pad).toFixed(1)} ${(minY - pad).toFixed(1)} ${Math.max(40, maxX - minX + pad * 2).toFixed(1)} ${Math.max(40, maxY - minY + pad * 2).toFixed(1)}`;
        }, [turnData]);

        const roadBackdropNode = React.useMemo(
            () =>
                buildRoadBackdropNode(h, {
                    ss,
                    intersection,
                    modules: { shapeMod, laneSvgMod, renderColors, roadConst, connectDirectedMod, genPathMod },
                }),
            [ss, intersection, editingIntersectionId, renderVersion],
        );

        const curveCache = React.useMemo(() => {
            /** @type {Map<string, { shaftPathD: string, hitPathD: string, headPts: string, headPtsHover: string }>} */
            const cache = new Map();
            if (!turnData) return cache;
            const curveFn = connMod && typeof connMod.createIntersectionConnectionCurvePointsWithConnectDirectedPoints === "function"
                ? connMod.createIntersectionConnectionCurvePointsWithConnectDirectedPoints
                : null;
            for (const lane of turnData.incomingLanes) {
                for (const turn of lane.turns) {
                    const curvePts = curveFn
                        ? curveFn(lane.x, lane.y, lane.a, turn.targetX, turn.targetY, turn.targetA)
                        : [];
                    const pts = curvePts.length >= 2
                        ? curvePts
                        : [{ x: lane.x, y: lane.y, a: lane.a }, { x: turn.targetX, y: turn.targetY, a: turn.targetA }];
                    const trimmed = trimPolylineEnd(pts, 6.2);
                    cache.set(turn.key, {
                        shaftPathD: pointsToSvgPath(trimmed),
                        hitPathD: pointsToSvgPath(pts),
                        headPts: buildArrowheadPoints(pts, 7.4),
                        headPtsHover: buildArrowheadPoints(pts, 8.8),
                    });
                }
            }
            return cache;
        }, [turnData]);

        const patternDefs = React.useMemo(() => {
            if (!turnData) return [];
            const patterns = [];
            for (const lane of turnData.incomingLanes) {
                for (const kind of ["left", "right"]) {
                    patterns.push(
                        h(
                            "pattern",
                            {
                                key: `pat-${kind}-${lane.sourceLaneId}`,
                                id: `tmod-pat-${kind}-${lane.sourceLaneId}`,
                                width: "6",
                                height: "6",
                                patternUnits: "userSpaceOnUse",
                                patternTransform: "rotate(45)",
                            },
                            h("rect", { width: "3", height: "6", fill: lane.colorHex }),
                            h("rect", { x: "3", width: "3", height: "6", fill: kind === "left" ? "#ffffff" : "#171717" }),
                        ),
                    );
                }
            }
            return patterns;
        }, [turnData]);

        if (!intersection || !ss || !turnData) return null;

        const meta = ss.intersectionMetadata;
        const refreshCircles = () => {
            gfxMod?.updateIntersectionTrafficLightCircles?.(gameState, intersection);
        };
        const syncWorld = () => {
            pathsMod?.updateIntersectionConnectionPaths?.(ss.laneSections, intersection, gameState);
            forceRefresh();
            refreshCircles();
            /** @type {any} */ (ss).updateWorldState?.(ss.laneSections, ss.junctions, ss.intersections);
        };

        const phaseCtx = {
            allocatePhaseId: () => /** @type {any} */ (ss).allocateIntersectionPhaseId?.(),
            syncLinks: syncState.getLinks(),
            saveLinks: syncState.saveLinks,
            syncWorld,
            playSfx: (/** @type {string} */ name) => game.playSfx?.(name),
        };

        const onLaneClick = (/** @type {number} */ laneId, /** @type {number} */ phaseId) => {
            replaceIntersectionPhase(
                intersection,
                meta,
                phaseId,
                (phase) => {
                    const nextAllowed = phase.allowedTurns ? { ...phase.allowedTurns } : undefined;
                    if (nextAllowed) delete nextAllowed[String(laneId)];
                    return {
                        laneEndsWithGreenLight: phase.laneEndsWithGreenLight.includes(laneId)
                            ? phase.laneEndsWithGreenLight.filter((id) => id !== laneId)
                            : [...phase.laneEndsWithGreenLight, laneId],
                        allowedTurns: nextAllowed && Object.keys(nextAllowed).length > 0 ? nextAllowed : undefined,
                    };
                },
                phaseCtx,
            );
        };

        const onPhaseTurnClick = (
            /** @type {number} */ laneId,
            /** @type {number} */ targetId,
            /** @type {number[]} */ allTargets,
            /** @type {number} */ phaseId,
        ) => {
            replaceIntersectionPhase(
                intersection,
                meta,
                phaseId,
                (phase) => toggleTurnInPhase(phase, laneId, targetId, allTargets),
                phaseCtx,
            );
        };

        const onToggleGroupInPhase = (
            /** @type {{ turnKeys: string[] }} */ group,
            /** @type {Map<number, number[]>} */ allTargetsByLane,
            /** @type {number} */ phaseId,
        ) => {
            if (!group.turnKeys.length) return;
            replaceIntersectionPhase(
                intersection,
                meta,
                phaseId,
                (phase) => toggleGroupInPhase(phase, group.turnKeys, allTargetsByLane),
                phaseCtx,
            );
        };

        const modIntersection = /** @type {ModIntersectionRecord} */ (intersection);
        const isFreeFlow = Boolean(modIntersection.freeFlow);
        /** @type {TurnGroup[]} */
        const turnGroups = Array.isArray(modIntersection.turnGroups) ? modIntersection.turnGroups : [];

        const ensureFreeFlowGreen = (/** @type {ReturnType<typeof collectIntersectionTurns>} */ td) => {
            if (!modIntersection.freeFlow) return;
            const allIncoming = td.incomingLanes.map((l) => l.sourceLaneId);
            const pid = intersection.phaseIds[0];
            if (pid !== undefined && intersection.phases[pid]) {
                intersection.phases[pid].laneEndsWithGreenLight = allIncoming;
                intersection.phases[pid].allowedTurns = undefined;
                intersection.phases[pid].durationSeconds = 999;
                meta?.setCurrentPhaseId?.(intersection.id, pid);
                meta?.setTimeRemainingInPhase?.(intersection.id, 999);
                meta?.setAreAmberLightsShowing?.(intersection.id, false);
            }
        };

        const toggleFreeFlow = (/** @type {ReturnType<typeof collectIntersectionTurns>} */ td) => {
            game.playSfx?.("click");
            if (!modIntersection.freeFlow) {
                modIntersection.savedPhases = {
                    phaseIds: [...intersection.phaseIds],
                    phases: JSON.parse(JSON.stringify(intersection.phases)),
                };
                modIntersection.freeFlow = true;
                const singleId = intersection.phaseIds[0] ?? /** @type {any} */ (ss).allocateIntersectionPhaseId?.() ?? 1;
                intersection.phaseIds = [singleId];
                intersection.phases = {
                    [singleId]: {
                        id: singleId,
                        durationSeconds: 999,
                        laneEndsWithGreenLight: td.incomingLanes.map((l) => l.sourceLaneId),
                    },
                };
                meta?.setCurrentPhaseId?.(intersection.id, singleId);
                meta?.setTimeRemainingInPhase?.(intersection.id, 999);
                meta?.setAreAmberLightsShowing?.(intersection.id, false);
                setEditingGroupId(null);
            } else {
                modIntersection.freeFlow = false;
                if (modIntersection.savedPhases && Array.isArray(modIntersection.savedPhases.phaseIds) && modIntersection.savedPhases.phaseIds.length > 0) {
                    intersection.phaseIds = [...modIntersection.savedPhases.phaseIds];
                    intersection.phases = JSON.parse(JSON.stringify(modIntersection.savedPhases.phases));
                    delete modIntersection.savedPhases;
                } else {
                    const pid = intersection.phaseIds[0];
                    if (pid !== undefined && intersection.phases[pid]) {
                        intersection.phases[pid].durationSeconds = 10;
                    }
                }
                const firstId = intersection.phaseIds[0];
                const firstPhase = intersection.phases[firstId];
                if (firstId !== undefined && firstPhase) {
                    meta?.setCurrentPhaseId?.(intersection.id, firstId);
                    meta?.setTimeRemainingInPhase?.(intersection.id, firstPhase.durationSeconds || 10);
                    meta?.setAreAmberLightsShowing?.(intersection.id, false);
                }
            }
            syncWorld();
        };

        const addTurnGroup = () => {
            game.playSfx?.("click");
            const next = [...turnGroups];
            const num = next.length + 1;
            const grp = {
                id: `grp-${Date.now()}-${num}`,
                name: `Group ${num}`,
                color: TURN_GROUP_COLORS[(num - 1) % TURN_GROUP_COLORS.length],
                turnKeys: [],
            };
            next.push(grp);
            modIntersection.turnGroups = next;
            setEditingGroupId(grp.id);
            forceRefresh();
        };

        const deleteTurnGroup = (/** @type {string} */ grpId) => {
            game.playSfx?.("click");
            modIntersection.turnGroups = turnGroups.filter((g) => g.id !== grpId);
            if (editingGroupId === grpId) setEditingGroupId(null);
            forceRefresh();
        };

        const toggleTurnInGroup = (/** @type {string} */ grpId, /** @type {string} */ turnKey) => {
            game.playSfx?.("click");
            modIntersection.turnGroups = turnGroups.map((g) => {
                if (g.id !== grpId) return g;
                const exists = g.turnKeys.includes(turnKey);
                return { ...g, turnKeys: exists ? g.turnKeys.filter((k) => k !== turnKey) : [...g.turnKeys, turnKey] };
            });
            forceRefresh();
        };

        const pruneTurnFromGroups = (/** @type {string} */ turnKey) => {
            if (!Array.isArray(modIntersection.turnGroups)) return;
            modIntersection.turnGroups = modIntersection.turnGroups.map((g) => ({
                ...g,
                turnKeys: g.turnKeys.filter((k) => k !== turnKey),
            }));
        };

        const deleteTrafficLight = () => {
            deleteTrafficLightAction({
                game,
                gameState,
                ss,
                intersection,
                syncState,
                closeToolbar,
                deps: { gfxMod, roadConfirmMod, roadConstMod },
            });
        };

        const adjustDuration = (/** @type {number} */ phaseId, /** @type {number} */ delta) => {
            const phase = intersection.phases[phaseId];
            if (!phase) return;
            game.playSfx?.("click");
            phase.durationSeconds = Math.max(5, phase.durationSeconds + delta);
            forceRefresh();
            /** @type {any} */ (ss).syncKeepClearWorldToWorkers?.();
        };

        const addPhase = () => {
            game.playSfx?.("click");
            const newId = /** @type {any} */ (ss).allocateIntersectionPhaseId?.();
            if (typeof newId !== "number") return;
            intersection.phaseIds.push(newId);
            intersection.phases[newId] = { id: newId, durationSeconds: 10, laneEndsWithGreenLight: [] };
            syncWorld();
        };

        const movePhase = (/** @type {number} */ phaseId, /** @type {number} */ dir) => {
            const idx = intersection.phaseIds.indexOf(phaseId);
            const nextIdx = idx + dir;
            if (idx < 0 || nextIdx < 0 || nextIdx >= intersection.phaseIds.length) return;
            game.playSfx?.("click");
            const copy = [...intersection.phaseIds];
            [copy[idx], copy[nextIdx]] = [copy[nextIdx], copy[idx]];
            intersection.phaseIds = copy;
            forceRefresh();
            refreshCircles();
            /** @type {any} */ (ss).syncKeepClearWorldToWorkers?.();
        };

        const deletePhase = (/** @type {number} */ phaseId) => {
            if (intersection.phaseIds.length <= 1) return;
            game.playSfx?.("click");
            const idx = intersection.phaseIds.indexOf(phaseId);
            const wasCurrent = meta && meta.getCurrentPhaseId(intersection.id) === phaseId;
            intersection.phaseIds = intersection.phaseIds.filter((id) => id !== phaseId);
            delete intersection.phases[phaseId];
            if (wasCurrent && meta) {
                const nextId = intersection.phaseIds[idx >= intersection.phaseIds.length ? 0 : idx];
                const nextPhase = intersection.phases[nextId];
                meta.setCurrentPhaseId(intersection.id, nextId);
                if (nextPhase) meta.setTimeRemainingInPhase(intersection.id, nextPhase.durationSeconds);
                meta.setAreAmberLightsShowing(intersection.id, false);
            }
            syncWorld();
        };

        const jumpToPhase = (/** @type {number} */ phaseId) => {
            const phase = intersection.phases[phaseId];
            if (!phase || !meta || meta.getCurrentPhaseId(intersection.id) === phaseId) return;
            game.playSfx?.("click");
            meta.setCurrentPhaseId(intersection.id, phaseId);
            meta.setTimeRemainingInPhase(intersection.id, phase.durationSeconds);
            meta.setAreAmberLightsShowing(intersection.id, false);
            setActivePhaseId(phaseId);
            forceRefresh();
            refreshCircles();
        };

        const syncLinks = syncState.getLinks();
        const relatedSyncLinks = syncLinks.filter((l) => {
            if (l.sourceIntersectionId !== intersection.id && l.targetIntersectionId !== intersection.id) return false;
            const srcInter = ss.intersections?.[l.sourceIntersectionId];
            const tgtInter = ss.intersections?.[l.targetIntersectionId];
            if (!srcInter || !tgtInter) return false;
            return Boolean(srcInter.phases?.[l.sourcePhaseId] && tgtInter.phases?.[l.targetPhaseId]);
        });

        const hoveredGroup = hoveredGroupId ? turnGroups.find((g) => g.id === hoveredGroupId) || null : null;
        const hoveredGroupKeys = hoveredGroup ? new Set(hoveredGroup.turnKeys) : null;

        // Render Patterned Connections SVG (memoized vanilla backdrop + trimmed shafts + right-click delete + group hover preview)
        const renderConnectionsSvg = (/** @type {number} */ svgSize) => {
            if (!viewBox) return null;

            const editingGroup = editingGroupId ? turnGroups.find((g) => g.id === editingGroupId) || null : null;
            /** @type {Array<{ lane: ReturnType<typeof collectIntersectionTurns>["incomingLanes"][number], turn: ReturnType<typeof collectIntersectionTurns>["incomingLanes"][number]["turns"][number], isHovered: boolean, inGroupHighlight: boolean }>} */
            const drawList = [];
            for (const lane of turnData.incomingLanes) {
                for (const turn of lane.turns) {
                    const isHovered = hoveredTurnKey === turn.key;
                    const inGroupHighlight = Boolean(hoveredGroupKeys && hoveredGroupKeys.has(turn.key));
                    if (turn.active || isHovered) {
                        drawList.push({ lane, turn, isHovered, inGroupHighlight });
                    }
                }
            }
            // Paint base turns first, then hovered-group turns, then directly-hovered arrow last (on top)
            drawList.sort((a, b) => (Number(a.isHovered) - Number(b.isHovered)) || (Number(a.inGroupHighlight) - Number(b.inGroupHighlight)));

            const clientToSvg = (/** @type {SVGSVGElement} */ svgEl, /** @type {number} */ cx, /** @type {number} */ cy) => {
                const ctm = typeof svgEl.getScreenCTM === "function" ? svgEl.getScreenCTM() : null;
                if (ctm && typeof ctm.inverse === "function") {
                    const inv = ctm.inverse();
                    return { x: cx * inv.a + cy * inv.c + inv.e, y: cx * inv.b + cy * inv.d + inv.f };
                }
                const rect = svgEl.getBoundingClientRect();
                const [vx, vy, vw, vh] = viewBox.split(" ").map(Number);
                return {
                    x: vx + ((cx - rect.left) / Math.max(1, rect.width)) * vw,
                    y: vy + ((cy - rect.top) / Math.max(1, rect.height)) * vh,
                };
            };

            const arrowNodes = drawList.map(({ lane, turn, isHovered, inGroupHighlight }) => {
                const cached = curveCache.get(turn.key);
                if (!cached) return null;
                const emphasized = isHovered || inGroupHighlight;
                const headPts = emphasized ? cached.headPtsHover : cached.headPts;
                const fill = turn.direction === "straight" ? lane.colorHex : `url(#tmod-pat-${turn.direction}-${lane.sourceLaneId})`;
                const inEditingGroup = editingGroup ? editingGroup.turnKeys.includes(turn.key) : false;
                const outlineColor = inGroupHighlight && hoveredGroup
                    ? hoveredGroup.color
                    : inEditingGroup && editingGroup
                        ? editingGroup.color
                        : isHovered
                            ? "#ffffff"
                            : "#222220";
                const outlineWidth = inGroupHighlight || inEditingGroup ? "5.6" : isHovered ? "5.4" : "4.2";
                const fillWidth = emphasized ? "3.4" : "2.6";
                const opacity = !turn.active
                    ? 0.55
                    : hoveredGroupKeys && !inGroupHighlight
                        ? 0.24
                        : editingGroup && !inEditingGroup && !isHovered
                            ? 0.35
                            : hoveredTurnKey && !isHovered
                                ? 0.38
                                : 1;

                return renderTurnArrow(h, {
                    key: turn.key,
                    hitPathD: cached.hitPathD,
                    shaftPathD: cached.shaftPathD,
                    headPts,
                    fill,
                    outlineColor,
                    outlineWidth,
                    headOutlineWidth: emphasized || inEditingGroup ? "2.0" : "1.4",
                    fillWidth,
                    opacity,
                    onMouseEnter: () => setHoveredTurnKey(turn.key),
                    onMouseLeave: () => setHoveredTurnKey((cur) => (cur === turn.key ? null : cur)),
                    onClick: (ev) => {
                        ev.preventDefault();
                        ev.stopPropagation();
                        if (editingGroup) {
                            toggleTurnInGroup(editingGroup.id, turn.key);
                            return;
                        }
                        const added = toggleSingleTurn(gameState, intersection.id, lane.sourceLaneId, turn.targetLaneId, connMod);
                        if (added === false) pruneTurnFromGroups(turn.key);
                        ensureFreeFlowGreen(turnData);
                        setHoveredTurnKey((cur) => (cur === turn.key ? null : cur));
                        game.playSfx?.("click");
                        syncWorld();
                    },
                    onContextMenu: (ev) => {
                        ev.preventDefault();
                        ev.stopPropagation();
                        connMod?.removeIntersectionLaneConnection?.(gameState, intersection.id, lane.sourceLaneId, turn.targetLaneId);
                        pruneTurnFromGroups(turn.key);
                        ensureFreeFlowGreen(turnData);
                        setHoveredTurnKey((cur) => (cur === turn.key ? null : cur));
                        game.playSfx?.("click");
                        syncWorld();
                    },
                });
            });

            // Live rubber-band preview while dragging from an incoming dot to an outgoing dot
            let dragPreviewNode = null;
            if (dragConn) {
                const snappedOut = dragConn.hoveredTargetId !== null
                    ? turnData.outgoingLanes.find((o) => o.laneId === dragConn.hoveredTargetId) || null
                    : null;
                let dragPathD = `M ${dragConn.startX.toFixed(1)} ${dragConn.startY.toFixed(1)} L ${dragConn.curX.toFixed(1)} ${dragConn.curY.toFixed(1)}`;
                if (snappedOut) {
                    const cachedDrag = curveCache.get(`${dragConn.sourceLaneId}->${snappedOut.laneId}`);
                    if (cachedDrag) {
                        dragPathD = cachedDrag.hitPathD;
                    } else if (connMod?.createIntersectionConnectionCurvePointsWithConnectDirectedPoints) {
                        const cPts = connMod.createIntersectionConnectionCurvePointsWithConnectDirectedPoints(
                            dragConn.startX, dragConn.startY, dragConn.startA, snappedOut.x, snappedOut.y, snappedOut.a,
                        );
                        if (cPts.length >= 2) dragPathD = pointsToSvgPath(cPts);
                    }
                }
                dragPreviewNode = h("path", {
                    d: dragPathD,
                    fill: "none",
                    stroke: dragConn.colorHex,
                    strokeWidth: snappedOut ? "3.6" : "2.5",
                    strokeDasharray: snappedOut ? "none" : "6 4",
                    strokeLinecap: "round",
                    opacity: 0.9,
                    style: { pointerEvents: "none" },
                });
            }

            return h(
                "div",
                { className: "tmod-tl-svg-box", style: { width: `${svgSize}px`, height: `${svgSize}px` } },
                h(
                    "svg",
                    {
                        width: svgSize,
                        height: svgSize,
                        viewBox,
                        style: { display: "block", touchAction: "none" },
                        onContextMenu: (/** @type {Event} */ ev) => {
                            ev.preventDefault();
                            ev.stopPropagation();
                        },
                        onPointerMove: (/** @type {PointerEvent} */ ev) => {
                            if (!dragConnRef.current) return;
                            const svgEl = /** @type {SVGSVGElement} */ (ev.currentTarget);
                            const pt = clientToSvg(svgEl, ev.clientX, ev.clientY);
                            const near = findNearestOutgoingLane(turnData.outgoingLanes, pt.x, pt.y, 22, dragConnRef.current.armIndex);
                            setDragConn({
                                ...dragConnRef.current,
                                curX: pt.x,
                                curY: pt.y,
                                hoveredTargetId: near ? near.laneId : null,
                            });
                        },
                        onPointerUp: (/** @type {PointerEvent} */ ev) => {
                            const cur = dragConnRef.current;
                            if (!cur) return;
                            setDragConn(null);
                            try {
                                /** @type {SVGSVGElement} */ (ev.currentTarget).releasePointerCapture?.(ev.pointerId);
                            } catch {
                                // ignore if not captured
                            }
                            if (cur.hoveredTargetId !== null) {
                                const turnKey = `${cur.sourceLaneId}->${cur.hoveredTargetId}`;
                                const added = toggleSingleTurn(gameState, intersection.id, cur.sourceLaneId, cur.hoveredTargetId, connMod);
                                if (added === false) pruneTurnFromGroups(turnKey);
                                ensureFreeFlowGreen(turnData);
                                game.playSfx?.("click");
                                syncWorld();
                            }
                        },
                        onPointerCancel: () => setDragConn(null),
                    },
                    h("defs", null, ...patternDefs),
                    roadBackdropNode,
                    ...turnData.outgoingLanes.map((out) => {
                        const isTarget = dragConn && dragConn.hoveredTargetId === out.laneId;
                        return h("circle", {
                            key: `out-${out.laneId}`,
                            cx: out.x,
                            cy: out.y,
                            r: isTarget ? 7.5 : 4.2,
                            fill: isTarget ? "#ffffff" : "#9e9c94",
                            stroke: isTarget ? "#222" : "none",
                            strokeWidth: isTarget ? 1.8 : 0,
                            opacity: isTarget ? 1 : 0.78,
                            style: { pointerEvents: "none" },
                        });
                    }),
                    ...arrowNodes,
                    dragPreviewNode,
                    ...turnData.incomingLanes.map((lane) =>
                        h(
                            "g",
                            {
                                key: `in-${lane.sourceLaneId}`,
                                style: { cursor: editingGroup ? "default" : "grab" },
                                onPointerDown: (/** @type {PointerEvent} */ ev) => {
                                    if (ev.button !== 0 || editingGroup) return;
                                    ev.preventDefault();
                                    ev.stopPropagation();
                                    const svgEl = /** @type {SVGElement} */ (ev.currentTarget).ownerSVGElement;
                                    if (svgEl) {
                                        try { svgEl.setPointerCapture?.(ev.pointerId); } catch { /* ignore */ }
                                    }
                                    setDragConn({
                                        sourceLaneId: lane.sourceLaneId,
                                        armIndex: lane.armIndex,
                                        startX: lane.x,
                                        startY: lane.y,
                                        startA: lane.a,
                                        curX: lane.x,
                                        curY: lane.y,
                                        colorHex: lane.colorHex,
                                        hoveredTargetId: null,
                                    });
                                },
                            },
                            h("circle", { cx: lane.x, cy: lane.y, r: 11, fill: "transparent" }),
                            h("circle", { cx: lane.x, cy: lane.y, r: 5.5, fill: lane.colorHex, stroke: "#222", strokeWidth: 1.5 }),
                        ),
                    ),
                ),
            );
        };

        // Render Interactive Per-Turn Phase SVG (group-consistent green shades, trimmed shafts, hover highlight, right-click turn-off)
        const renderPhaseSvg = (
            /** @type {TrafficityIntersectionRecord["phases"][number]} */ phase,
            /** @type {number} */ svgSize,
        ) => {
            if (!viewBox) return null;

            /** @type {Array<{ lane: ReturnType<typeof collectIntersectionTurns>["incomingLanes"][number], turn: ReturnType<typeof collectIntersectionTurns>["incomingLanes"][number]["turns"][number], allTargetIds: number[], isGreen: boolean, isHovered: boolean, inGroupHighlight: boolean, hoverKey: string, color: string }>} */
            const drawList = [];
            for (const lane of turnData.incomingLanes) {
                const activeTurns = lane.turns.filter((t) => t.active);
                const allTargetIds = activeTurns.map((t) => t.targetLaneId);
                activeTurns.forEach((turn, idxInOrigin) => {
                    const isGreen = isTurnGreenInPhase(phase, lane.sourceLaneId, turn.targetLaneId);
                    const hoverKey = `${phase.id}:${turn.key}`;
                    const isHovered = hoveredPhaseArrowKey === hoverKey;
                    const inGroupHighlight = Boolean(hoveredGroupKeys && hoveredGroupKeys.has(turn.key));
                    const color = resolvePhaseTurnColor(turn.key, idxInOrigin, turnGroups, isGreen);
                    drawList.push({ lane, turn, allTargetIds, isGreen, isHovered, inGroupHighlight, hoverKey, color });
                });
            }
            // Paint red first, then green, then group-highlighted, then directly-hovered last (brought to front!)
            drawList.sort(
                (a, b) =>
                    (Number(a.isHovered) - Number(b.isHovered)) ||
                    (Number(a.inGroupHighlight) - Number(b.inGroupHighlight)) ||
                    (Number(a.isGreen) - Number(b.isGreen)),
            );

            return h(
                "svg",
                {
                    width: svgSize,
                    height: svgSize,
                    viewBox,
                    style: { display: "block" },
                    onContextMenu: (/** @type {Event} */ ev) => {
                        ev.preventDefault();
                        ev.stopPropagation();
                    },
                },
                roadBackdropNode,
                ...drawList.map(({ lane, turn, allTargetIds, isGreen, isHovered, inGroupHighlight, hoverKey, color }) => {
                    const cached = curveCache.get(turn.key);
                    if (!cached) return null;
                    const emphasized = isHovered || inGroupHighlight;
                    const headPts = emphasized ? cached.headPtsHover : cached.headPts;
                    const outlineColor = inGroupHighlight && hoveredGroup
                        ? hoveredGroup.color
                        : isHovered
                            ? "#ffffff"
                            : "#222220";
                    const outlineWidth = emphasized ? "5.4" : "4.2";
                    const fillWidth = emphasized ? "3.4" : "2.6";
                    const opacity = hoveredGroupKeys && !inGroupHighlight ? 0.24 : 1;

                    return renderTurnArrow(h, {
                        key: hoverKey,
                        hitPathD: cached.hitPathD,
                        shaftPathD: cached.shaftPathD,
                        headPts,
                        fill: color,
                        outlineColor,
                        outlineWidth,
                        headOutlineWidth: emphasized ? "2.0" : "1.4",
                        fillWidth,
                        opacity,
                        onMouseEnter: () => setHoveredPhaseArrowKey(hoverKey),
                        onMouseLeave: () => setHoveredPhaseArrowKey((cur) => (cur === hoverKey ? null : cur)),
                        onClick: (ev) => {
                            ev.preventDefault();
                            ev.stopPropagation();
                            onPhaseTurnClick(lane.sourceLaneId, turn.targetLaneId, allTargetIds, phase.id);
                        },
                        onContextMenu: (ev) => {
                            ev.preventDefault();
                            ev.stopPropagation();
                            if (isGreen) {
                                onPhaseTurnClick(lane.sourceLaneId, turn.targetLaneId, allTargetIds, phase.id);
                            }
                        },
                    });
                }),
                // Origin lane dots: clicking toggles ALL turns for that lane at once
                ...turnData.incomingLanes.map((lane) => {
                    const activeTurns = lane.turns.filter((t) => t.active);
                    const greenCount = activeTurns.filter((t) => isTurnGreenInPhase(phase, lane.sourceLaneId, t.targetLaneId)).length;
                    const dotFill = greenCount === 0 ? "#ef4444" : greenCount < activeTurns.length ? "#2dd4bf" : "#4ade80";
                    return h("circle", {
                        key: `dot-${phase.id}-${lane.sourceLaneId}`,
                        cx: lane.x,
                        cy: lane.y,
                        r: 5.5,
                        fill: dotFill,
                        stroke: "#1f1f1d",
                        strokeWidth: 1.5,
                        style: { cursor: "pointer" },
                        onClick: (/** @type {Event} */ ev) => {
                            ev.preventDefault();
                            ev.stopPropagation();
                            onLaneClick(lane.sourceLaneId, phase.id);
                        },
                    });
                }),
            );
        };

        // TAB 1: Phases (Drag-and-Connect Preview + Turn Groups + Stretched & Centered Phase Cards / Free-Flow)
        const renderPhasesTab = () => {
            const colorMap = connMod?.generateSourceLaneColorMap?.(gameState, intersection.id);
            const svgSize = Math.round(192 * Math.min(1.25, panelScale));
            const currentPid = meta?.getCurrentPhaseId?.(intersection.id) ?? activePhaseId;
            /** @type {Map<number, number[]>} */
            const allTargetsByLane = new Map();
            for (const lane of turnData.incomingLanes) {
                allTargetsByLane.set(lane.sourceLaneId, lane.turns.filter((t) => t.active).map((t) => t.targetLaneId));
            }

            return h(
                "div",
                { className: "tmod-tl-body" },
                enableTurnColoring
                    ? h(
                        "div",
                        { className: "tmod-tl-conn-col" },
                        h("div", { className: "tmod-tl-section-title" }, "Connections"),
                        renderConnectionsSvg(svgSize),
                        h(
                            "div",
                            { className: "tmod-tl-legend" },
                            h("span", { className: "tmod-tl-legend-item" }, h("span", { className: "tmod-tl-swatch tmod-tl-swatch-solid" }), "Front"),
                            h("span", { className: "tmod-tl-legend-item" }, h("span", { className: "tmod-tl-swatch tmod-tl-swatch-left" }), "Left"),
                            h("span", { className: "tmod-tl-legend-item" }, h("span", { className: "tmod-tl-swatch tmod-tl-swatch-right" }), "Right"),
                        ),
                        !isFreeFlow
                            ? h(
                                "div",
                                { className: "tmod-tl-groups-bar" },
                                ...turnGroups.map((grp) => {
                                    const isEditing = editingGroupId === grp.id;
                                    const isGrpHovered = hoveredGroupId === grp.id;
                                    return h(
                                        "div",
                                        {
                                            key: grp.id,
                                            className: `tmod-tl-group-pill${isEditing ? " editing" : ""}${isGrpHovered ? " hovered" : ""}`,
                                            onMouseEnter: () => setHoveredGroupId(grp.id),
                                            onMouseLeave: () => setHoveredGroupId((cur) => (cur === grp.id ? null : cur)),
                                        },
                                        h(
                                            "button",
                                            {
                                                type: "button",
                                                className: "tmod-tl-group-pill-btn",
                                                title: isEditing ? "Done picking turns" : "Hover to preview; click to assign turns",
                                                onClick: () => setEditingGroupId(isEditing ? null : grp.id),
                                            },
                                            h("span", { className: "tmod-tl-group-dot", style: { background: grp.color } }),
                                            `${grp.name} (${grp.turnKeys.length})`,
                                        ),
                                        h(
                                            "button",
                                            {
                                                type: "button",
                                                className: "tmod-tl-group-del",
                                                title: `Delete ${grp.name}`,
                                                onClick: () => {
                                                    if (hoveredGroupId === grp.id) setHoveredGroupId(null);
                                                    deleteTurnGroup(grp.id);
                                                },
                                            },
                                            "×",
                                        ),
                                    );
                                }),
                                h(
                                    "button",
                                    {
                                        type: "button",
                                        className: "tmod-tl-btn",
                                        onClick: addTurnGroup,
                                    },
                                    "+ Group",
                                ),
                            )
                            : null,
                        editingGroupId
                            ? h("div", { className: "tmod-tl-assign-hint" }, "Click arrows above to assign to this group.")
                            : null,
                    )
                    : h(
                        "div",
                        { className: "tmod-tl-conn-col" },
                        h("div", { className: "tmod-tl-section-title" }, "Connections"),
                        h(
                            "div",
                            { className: "tmod-tl-svg-box", style: { width: `${svgSize}px`, height: `${svgSize}px` } },
                            h(NativeIntersectionSVG, {
                                gameState,
                                intersection,
                                width: svgSize,
                                height: svgSize,
                                connectionEditing: true,
                                sourceLaneColorMap: colorMap,
                                onConnectionsChange: forceRefresh,
                            }),
                        ),
                    ),
                h("div", { className: "intersection-editing-divider" }),
                isFreeFlow
                    ? h(
                        "div",
                        { className: "tmod-tl-freeflow-card" },
                        h("div", { className: "tmod-tl-freeflow-title" }, "No Phases (Free Flow)"),
                        h("div", { className: "tmod-tl-freeflow-desc" }, "Cars follow the lane arrows on the left without stopping for red lights."),
                        h(
                            "button",
                            {
                                type: "button",
                                className: "tmod-tl-btn tmod-tl-btn-selected",
                                onClick: () => toggleFreeFlow(turnData),
                            },
                            "Switch to Phases",
                        ),
                    )
                    : h(
                        "div",
                        { className: "tmod-tl-phases-panel ui-wheel-scroll" },
                        h(
                            "div",
                            { className: "tmod-tl-phases-row" },
                            ...intersection.phaseIds.map((pid, idx) => {
                                const phase = intersection.phases[pid];
                                if (!phase) return null;
                                const isCurrent = currentPid === pid;
                                return h(
                                    "div",
                                    {
                                        key: phase.id,
                                        className: `tmod-tl-phase-card${isCurrent ? " current-phase" : ""}`,
                                        "data-phase-id": phase.id,
                                    },
                                    h(PhaseBanner, {
                                        label: `Phase ${idx + 1}`,
                                        isCurrent,
                                        meta,
                                        intersectionId: intersection.id,
                                        durationSeconds: phase.durationSeconds,
                                        onJump: () => jumpToPhase(pid),
                                    }),
                                    h(
                                        "div",
                                        {
                                            className: "tmod-tl-phase-graphic",
                                            style: {
                                                width: `${svgSize}px`,
                                                height: `${svgSize}px`,
                                                ...(isCurrent ? { borderColor: "#58a12d" } : {}),
                                            },
                                        },
                                        enableTurnColoring
                                            ? renderPhaseSvg(phase, svgSize)
                                            : h(NativeIntersectionSVG, {
                                                gameState,
                                                intersection,
                                                phase,
                                                width: svgSize,
                                                height: svgSize,
                                                onLaneClick,
                                                renderVersion,
                                            }),
                                    ),
                                    turnGroups.length > 0
                                        ? h(
                                            "div",
                                            { className: "tmod-tl-phase-groups" },
                                            ...turnGroups.map((grp) => {
                                                const state = isGroupGreenInPhase(phase, grp.turnKeys);
                                                const isGrpHovered = hoveredGroupId === grp.id;
                                                return h(
                                                    "button",
                                                    {
                                                        key: grp.id,
                                                        type: "button",
                                                        disabled: grp.turnKeys.length === 0,
                                                        className: `tmod-tl-phase-group-btn state-${state}${isGrpHovered ? " hovered" : ""}`,
                                                        title: `Hover to preview; click to toggle ${grp.name} in Phase ${idx + 1}`,
                                                        onMouseEnter: () => setHoveredGroupId(grp.id),
                                                        onMouseLeave: () => setHoveredGroupId((cur) => (cur === grp.id ? null : cur)),
                                                        onClick: () => onToggleGroupInPhase(grp, allTargetsByLane, pid),
                                                    },
                                                    h("span", { className: "tmod-tl-group-dot", style: { background: grp.color } }),
                                                    grp.name,
                                                );
                                            }),
                                        )
                                        : null,
                                    h(
                                        "div",
                                        { className: "tmod-tl-phase-controls" },
                                        h(
                                            "div",
                                            { className: "tmod-tl-btn-group" },
                                            h("button", { type: "button", className: "tmod-tl-ctrl-btn", onClick: () => movePhase(pid, -1), disabled: idx === 0 }, "←"),
                                            h("button", { type: "button", className: "tmod-tl-ctrl-btn", onClick: () => movePhase(pid, 1), disabled: idx === intersection.phaseIds.length - 1 }, "→"),
                                        ),
                                        h("button", { type: "button", className: "tmod-tl-ctrl-btn", onClick: () => deletePhase(pid), disabled: intersection.phaseIds.length <= 1 }, "✕"),
                                        h(
                                            "div",
                                            { className: "tmod-tl-duration" },
                                            h("span", null, `${phase.durationSeconds}s`),
                                            h(
                                                "div",
                                                { className: "tmod-tl-duration-arrows" },
                                                h("button", { type: "button", className: "tmod-tl-dur-arrow", onClick: () => adjustDuration(pid, 1) }, "▲"),
                                                h("button", { type: "button", className: "tmod-tl-dur-arrow", onClick: () => adjustDuration(pid, -1), disabled: phase.durationSeconds <= 5 }, "▼"),
                                            ),
                                        ),
                                    ),
                                );
                            }),
                            h(
                                "button",
                                { type: "button", className: "tmod-tl-add-phase", onClick: addPhase },
                                h("span", { className: "tmod-tl-add-phase-plus" }, "+"),
                                h("span", null, "Add Phase"),
                            ),
                        ),
                    ),
            );
        };

        // TAB 2: Green-Wave Sync + Centered Dual-Light Phase Timelines
        const renderSyncTab = () => {
            const allIntersections = Object.values(ss?.intersections || {});
            const myCenter = getIntersectionCenter(intersection, ss?.laneSections);
            const others = allIntersections
                .filter((it) => it && it.id !== intersection.id)
                .map((it) => {
                    const c = getIntersectionCenter(it, ss?.laneSections);
                    const dx = myCenter && c ? c.x - myCenter.x : 0;
                    const dy = myCenter && c ? c.y - myCenter.y : 0;
                    const dist = myCenter && c ? Math.hypot(dx, dy) : Infinity;
                    const dir = myCenter && c ? formatCompassDirection(dx, dy) : "";
                    return { intersection: it, dist, dir };
                })
                .sort((a, b) => a.dist - b.dist);

            const effectiveSrcPhase =
                draftSourcePhase && intersection.phaseIds.some((pid) => String(pid) === draftSourcePhase)
                    ? draftSourcePhase
                    : String(intersection.phaseIds[0] ?? "");
            const effectiveTgtLight =
                draftTargetLight && ss?.intersections?.[Number(draftTargetLight)] && Number(draftTargetLight) !== intersection.id
                    ? draftTargetLight
                    : String(others[0]?.intersection.id ?? "");
            const chosenTargetEntry = others.find((o) => String(o.intersection.id) === effectiveTgtLight) || others[0] || null;
            const chosenTarget = chosenTargetEntry?.intersection || null;
            const effectiveTgtPhase =
                draftTargetPhase && (chosenTarget?.phaseIds || []).some((pid) => String(pid) === draftTargetPhase)
                    ? draftTargetPhase
                    : String(chosenTarget?.phaseIds?.[0] ?? "");

            // Highlight hovered or selected target light on the map in cyan
            syncState.setPreviewTargetIntersectionId(hoveredTargetLightId ?? (chosenTarget ? chosenTarget.id : null));

            const lightLabel = (/** @type {number} */ id) => {
                if (id === intersection.id) return showDebugInfo ? `This (#${id})` : "This Light";
                const rank = others.findIndex((o) => o.intersection.id === id);
                const dir = rank >= 0 && others[rank].dir ? ` (${others[rank].dir})` : "";
                const base = rank >= 0 ? `Light ${rank + 1}${dir}` : `Light #${id}`;
                return showDebugInfo ? `${base} #${id}` : base;
            };

            const armOrSyncLinkNow = (/** @type {TrafficLightSyncLink} */ link, /** @type {boolean} */ forceImmediate) => {
                const srcInter = ss.intersections?.[link.sourceIntersectionId];
                const srcStatus = game.getTrafficLightStatus(link.sourceIntersectionId);
                if (!srcInter || !srcStatus || !link.enabled) return;
                if (srcStatus.currentPhaseId === link.sourcePhaseId && !srcStatus.areAmberLightsShowing) {
                    const dur = srcInter.phases?.[link.sourcePhaseId]?.durationSeconds || 10;
                    const elapsed = Math.max(0, dur - srcStatus.timeRemainingSeconds);
                    const rem = link.offsetSeconds - elapsed;
                    if (rem <= 0) {
                        game.setTrafficLightPhase(link.targetIntersectionId, link.targetPhaseId);
                    } else {
                        scheduler.armLink(link, rem);
                    }
                } else if (forceImmediate) {
                    if (link.offsetSeconds <= 0) {
                        game.setTrafficLightPhase(link.targetIntersectionId, link.targetPhaseId);
                    } else {
                        scheduler.armLink(link, link.offsetSeconds);
                    }
                }
            };

            const updateLinkOffset = (/** @type {string} */ linkId, /** @type {number} */ nextOffset) => {
                const clamped = Math.max(0, Number(nextOffset.toFixed(1)));
                const targetLink = syncState.getLinks().find((l) => l.id === linkId);
                if (!targetLink) return;
                targetLink.offsetSeconds = clamped;
                scheduler.updateLinkOffset(linkId, clamped);
                // Keep the Add Sync Link Delay slider mirrored when editing the same pair
                if (
                    chosenTarget &&
                    targetLink.sourceIntersectionId === intersection.id &&
                    targetLink.targetIntersectionId === chosenTarget.id &&
                    String(targetLink.sourcePhaseId) === effectiveSrcPhase &&
                    String(targetLink.targetPhaseId) === effectiveTgtPhase
                ) {
                    setDraftOffset(clamped);
                }
                syncState.saveLinks();
                forceRefresh();
            };

            const matchingSavedLink = chosenTarget
                ? relatedSyncLinks.find(
                    (l) =>
                        l.sourceIntersectionId === intersection.id &&
                        l.targetIntersectionId === chosenTarget.id &&
                        String(l.sourcePhaseId) === effectiveSrcPhase &&
                        String(l.targetPhaseId) === effectiveTgtPhase,
                ) || null
                : null;

            const syncDraftOffsetFromSelection = (
                /** @type {string} */ srcPhaseStr,
                /** @type {string} */ tgtLightStr,
                /** @type {string} */ tgtPhaseStr,
            ) => {
                const match = relatedSyncLinks.find(
                    (l) =>
                        l.sourceIntersectionId === intersection.id &&
                        String(l.targetIntersectionId) === tgtLightStr &&
                        String(l.sourcePhaseId) === srcPhaseStr &&
                        String(l.targetPhaseId) === tgtPhaseStr,
                );
                if (match) {
                    setDraftOffset(Math.max(0, Number(match.offsetSeconds) || 0));
                }
            };

            const applyDraftOffset = (/** @type {number} */ nextOffset) => {
                const clamped = Math.max(0, Number(nextOffset.toFixed(1)));
                setDraftOffset(clamped);
                if (matchingSavedLink) {
                    matchingSavedLink.offsetSeconds = clamped;
                    scheduler.updateLinkOffset(matchingSavedLink.id, clamped);
                    syncState.saveLinks();
                    forceRefresh();
                }
            };

            const draftSliderStep = showDebugInfo ? 0.5 : 1;
            const draftSliderValue = matchingSavedLink
                ? (showDebugInfo ? Math.round(matchingSavedLink.offsetSeconds * 10) / 10 : Math.round(matchingSavedLink.offsetSeconds))
                : (showDebugInfo ? Math.round(draftOffset * 10) / 10 : Math.round(draftOffset));
            const draftSliderMax = Math.max(30, Math.ceil(draftSliderValue / 5) * 5);

            return h(
                "div",
                { className: "tmod-tl-sync-body" },
                h(
                    "div",
                    { className: "tmod-tl-sync-left ui-wheel-scroll" },
                    relatedSyncLinks.length === 0
                        ? h(
                            "div",
                            { className: "tmod-tl-timeline-card" },
                            h("div", { className: "tmod-tl-empty-sync" }, "No green-wave sync links attached to this traffic light yet."),
                            h("div", { className: "tmod-tl-empty-hint" }, "Pick phases, delay, and a target light on the right, then click \"+ Add Green-Wave Sync Link\"."),
                        )
                        : relatedSyncLinks.map((link) => {
                            const srcInter = ss.intersections?.[link.sourceIntersectionId];
                            const tgtInter = ss.intersections?.[link.targetIntersectionId];
                            if (!srcInter || !tgtInter) return null;
                            return h(SyncTimelineCard, {
                                key: link.id,
                                link,
                                srcInter,
                                tgtInter,
                                srcLabel: lightLabel(link.sourceIntersectionId),
                                tgtLabel: lightLabel(link.targetIntersectionId),
                                onChangeOffset: (/** @type {number} */ nextOffset) => updateLinkOffset(link.id, nextOffset),
                                onToggleEnabled: () => {
                                    link.enabled = !link.enabled;
                                    if (!link.enabled) {
                                        scheduler.cancelLink(link.id);
                                    } else {
                                        armOrSyncLinkNow(link, false);
                                    }
                                    syncState.saveLinks();
                                    game.playSfx?.("click");
                                    forceRefresh();
                                },
                                onSyncNow: () => {
                                    game.playSfx?.("click");
                                    armOrSyncLinkNow(link, true);
                                    forceRefresh();
                                },
                                onRemove: () => {
                                    scheduler.cancelLink(link.id);
                                    syncState.setLinks(syncState.getLinks().filter((l) => l.id !== link.id));
                                    syncState.saveLinks();
                                    game.playSfx?.("click");
                                    forceRefresh();
                                },
                            });
                        }),
                ),
                h("div", { className: "intersection-editing-divider" }),
                h(
                    "div",
                    { className: "tmod-tl-sync-right" },
                    h("div", { className: "tmod-tl-section-title" }, "Add Sync Link"),
                    others.length === 0
                        ? h("div", { className: "tmod-tl-meta" }, "Place another traffic light to create a sync link.")
                        : h(
                            React.Fragment,
                            null,
                            renderPhasePillRow(h, {
                                label: "When this phase is on:",
                                phaseIds: intersection.phaseIds,
                                activePhaseId: effectiveSrcPhase,
                                keyPrefix: "src-phase",
                                onSelect: (pid) => {
                                    game.playSfx?.("click");
                                    const nextSrc = String(pid);
                                    setDraftSourcePhase(nextSrc);
                                    syncDraftOffsetFromSelection(nextSrc, effectiveTgtLight, effectiveTgtPhase);
                                },
                            }),
                            renderPhasePillRow(h, {
                                label: "Trigger target phase:",
                                phaseIds: chosenTarget?.phaseIds || [],
                                activePhaseId: effectiveTgtPhase,
                                keyPrefix: "tgt-phase",
                                onSelect: (pid) => {
                                    game.playSfx?.("click");
                                    const nextTgt = String(pid);
                                    setDraftTargetPhase(nextTgt);
                                    syncDraftOffsetFromSelection(effectiveSrcPhase, effectiveTgtLight, nextTgt);
                                },
                            }),
                            h(
                                "div",
                                { className: "tmod-tl-pick-group" },
                                h("div", { className: "tmod-tl-pick-label" }, `Delay: ${draftSliderValue}s`),
                                renderDelayRow(h, {
                                    value: draftSliderValue,
                                    min: 0,
                                    max: draftSliderMax,
                                    step: draftSliderStep,
                                    onChange: applyDraftOffset,
                                    onStep: (delta) => applyDraftOffset(Math.max(0, draftSliderValue + delta)),
                                }),
                            ),
                            // Collapsible light selection clamped to bottom right above "+ Add Green-Wave Sync Link"
                            h(
                                "div",
                                { className: "tmod-tl-sync-bottom-dock" },
                                h(
                                    "div",
                                    { className: "tmod-tl-collapsible-picker" },
                                    h(
                                        "button",
                                        {
                                            type: "button",
                                            className: `tmod-tl-picker-toggle${lightPickerOpen ? " open" : ""}`,
                                            onMouseEnter: () => chosenTarget && setHoveredTargetLightId(chosenTarget.id),
                                            onMouseLeave: () => setHoveredTargetLightId((cur) => (chosenTarget && cur === chosenTarget.id ? null : cur)),
                                            onClick: () => {
                                                game.playSfx?.("click");
                                                setLightPickerOpen((open) => !open);
                                            },
                                        },
                                        h("span", null, `Sync with: ${chosenTarget ? lightLabel(chosenTarget.id) : "None"}`),
                                        h("span", { className: "tmod-tl-picker-caret" }, lightPickerOpen ? "▾" : "▴"),
                                    ),
                                    lightPickerOpen
                                        ? h(
                                            "div",
                                            { className: "tmod-tl-pick-row tmod-tl-pick-scroll ui-wheel-scroll" },
                                            ...others.map((o, i) => {
                                                const active = String(o.intersection.id) === effectiveTgtLight;
                                                const dirSuffix = o.dir ? ` (${o.dir})` : "";
                                                const label = showDebugInfo
                                                    ? `Light #${o.intersection.id}${dirSuffix}`
                                                    : `Light ${i + 1}${dirSuffix}`;
                                                return h(
                                                    "button",
                                                    {
                                                        key: o.intersection.id,
                                                        type: "button",
                                                        className: `tmod-tl-pick-pill${active ? " active" : ""}`,
                                                        onMouseEnter: () => setHoveredTargetLightId(o.intersection.id),
                                                        onMouseLeave: () => setHoveredTargetLightId((cur) => (cur === o.intersection.id ? null : cur)),
                                                        onClick: () => {
                                                            game.playSfx?.("click");
                                                            const nextLightStr = String(o.intersection.id);
                                                            const firstPhaseStr = String(o.intersection.phaseIds?.[0] ?? "");
                                                            setDraftTargetLight(nextLightStr);
                                                            setDraftTargetPhase(firstPhaseStr);
                                                            setLightPickerOpen(false);
                                                            const match = relatedSyncLinks.find(
                                                                (l) =>
                                                                    l.sourceIntersectionId === intersection.id &&
                                                                    String(l.targetIntersectionId) === nextLightStr &&
                                                                    String(l.sourcePhaseId) === effectiveSrcPhase &&
                                                                    String(l.targetPhaseId) === firstPhaseStr,
                                                            );
                                                            if (match) {
                                                                setDraftOffset(Math.max(0, Number(match.offsetSeconds) || 0));
                                                            } else if (Number.isFinite(o.dist)) {
                                                                setDraftOffset(Math.max(1, Math.round(o.dist / 80)));
                                                            }
                                                        },
                                                    },
                                                    label,
                                                );
                                            }),
                                        )
                                        : null,
                                ),
                                h(
                                    "button",
                                    {
                                        type: "button",
                                        className: "tmod-tl-btn tmod-tl-btn-selected tmod-tl-add-sync-btn",
                                        onClick: () => {
                                            const sourcePhaseId = Number(effectiveSrcPhase);
                                            const targetIntersectionId = Number(effectiveTgtLight);
                                            const targetPhaseId = Number(effectiveTgtPhase);
                                            const offsetSeconds = Math.max(0, Number(draftOffset) || 0);
                                            if (!Number.isFinite(sourcePhaseId) || !Number.isFinite(targetIntersectionId) || !Number.isFinite(targetPhaseId)) {
                                                return;
                                            }
                                            if (matchingSavedLink) {
                                                matchingSavedLink.offsetSeconds = offsetSeconds;
                                                scheduler.updateLinkOffset(matchingSavedLink.id, offsetSeconds);
                                                syncState.saveLinks();
                                                armOrSyncLinkNow(matchingSavedLink, false);
                                                game.playSfx?.("click");
                                                forceRefresh();
                                                return;
                                            }
                                            /** @type {TrafficLightSyncLink} */
                                            const newLink = {
                                                id: `sync-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                                                sourceIntersectionId: intersection.id,
                                                sourcePhaseId,
                                                targetIntersectionId,
                                                targetPhaseId,
                                                offsetSeconds,
                                                enabled: true,
                                            };
                                            syncState.setLinks([...syncState.getLinks(), newLink]);
                                            syncState.saveLinks();
                                            armOrSyncLinkNow(newLink, false);
                                            game.playSfx?.("click");
                                            forceRefresh();
                                        },
                                    },
                                    "+ Add Green-Wave Sync Link",
                                ),
                            ),
                        ),
                ),
            );
        };

        const shellClass = `${game.UI_CLASSES?.INTERSECTION_WINDOW || "top-pack-progress-inner top-chrome-control-shell road-toolbar-chrome intersection-editing-window"} tmod-tl-window ui-wheel-scroll`;

        return h(
            "div",
            { className: "intersection-editing-panel" },
            h(
                "div",
                { className: shellClass },
                h(
                    "div",
                    { className: "tmod-tl-topbar" },
                    h(
                        "div",
                        { className: "tmod-tl-tabs" },
                        h(
                            "button",
                            {
                                type: "button",
                                className: `tmod-tl-tab${activeTab === "phases" ? " active" : ""}`,
                                onClick: () => setActiveTab("phases"),
                            },
                            "Phases",
                        ),
                        enableSync && !isFreeFlow
                            ? h(
                                "button",
                                {
                                    type: "button",
                                    className: `tmod-tl-tab${activeTab === "sync" ? " active" : ""}`,
                                    onClick: () => setActiveTab("sync"),
                                },
                                relatedSyncLinks.length > 0 ? `Green-Wave (${relatedSyncLinks.length})` : "Green-Wave",
                            )
                            : null,
                    ),
                    h(
                        "div",
                        { className: "tmod-tl-top-actions" },
                        showDebugInfo
                            ? h("span", { className: "tmod-tl-meta" }, `#${intersection.id}`)
                            : null,
                        h(
                            "button",
                            {
                                type: "button",
                                className: `tmod-tl-btn${isFreeFlow ? " tmod-tl-btn-selected" : ""}`,
                                title: isFreeFlow ? "Switch back to timed phases" : "Disable traffic light stops while keeping lane arrows",
                                onClick: () => toggleFreeFlow(turnData),
                            },
                            isFreeFlow ? "Use Phases" : "No Phases",
                        ),
                        h(
                            "button",
                            {
                                type: "button",
                                className: "tmod-tl-btn tmod-tl-btn-danger",
                                title: "Remove traffic light and restore road",
                                onClick: deleteTrafficLight,
                            },
                            "Delete Light",
                        ),
                    ),
                ),
                activeTab === "sync" && enableSync && !isFreeFlow
                    ? renderSyncTab()
                    : renderPhasesTab(),
            ),
        );
    };

    Object.defineProperty(toolbarMod, "IntersectionToolbar", {
        configurable: true,
        enumerable: true,
        value: ReplacedIntersectionToolbar,
    });
    return true;
};
