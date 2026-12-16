const MOD_ID = "traffic-lights";
const SYNC_STORAGE_KEY = "tmod.traffic-lights.syncLinks.v1";
const AMBER_LEAD_SECONDS = 1.5;

const DEFAULTS = {
    enable_single_turn_coloring: true,
    enable_traffic_light_sync: true,
    hud_panel_scale: 1.25,
    graceful_amber_on_sync: true,
    show_sync_links_on_map: true,
};

/** @param {number} a */
export const normalizeAngle = (a) => {
    let r = a;
    while (r > Math.PI) r -= Math.PI * 2;
    while (r <= -Math.PI) r += Math.PI * 2;
    return r;
};

/**
 * Classifies turn direction from incoming heading `sourceAngle` to outgoing heading `targetAngle`
 * in Pixi/screen coordinates (Y-down: negative delta = left, positive delta = right).
 * @param {number} sourceAngle
 * @param {number} targetAngle
 * @returns {"straight" | "left" | "right"}
 */
export const classifyTurnDirection = (sourceAngle, targetAngle) => {
    const delta = normalizeAngle(targetAngle - sourceAngle);
    const straightThreshold = (35 * Math.PI) / 180;
    if (Math.abs(delta) <= straightThreshold) return "straight";
    return delta < 0 ? "left" : "right";
};

/**
 * Returns the visual pattern spec for a turn arrow:
 * - straight (front): solid lane color
 * - left: white + lane-color stripes
 * - right: black + lane-color stripes
 * @param {string} laneColorHex
 * @param {"straight" | "left" | "right"} direction
 */
export const getTurnVisualStyle = (laneColorHex, direction) => {
    if (direction === "left") {
        return {
            direction,
            pattern: "white-striped",
            baseColor: laneColorHex,
            stripeColor: "#ffffff",
            shortLabel: "L",
            label: "Left",
        };
    }
    if (direction === "right") {
        return {
            direction,
            pattern: "black-striped",
            baseColor: laneColorHex,
            stripeColor: "#171717",
            shortLabel: "R",
            label: "Right",
        };
    }
    return {
        direction: "straight",
        pattern: "solid",
        baseColor: laneColorHex,
        stripeColor: null,
        shortLabel: "S",
        label: "Front",
    };
};

/** @param {number} num */
const intToHex = (num) => `#${((Number(num) || 0) & 0xffffff).toString(16).padStart(6, "0")}`;

/**
 * Toggles a single `(sourceLaneId -> targetLaneId)` connection without disturbing sibling turns on the same lane.
 * @param {TrafficityGameState} gameState
 * @param {number} intersectionId
 * @param {number} sourceLaneId
 * @param {number} targetLaneId
 * @param {{ addIntersectionLaneConnection: Function, removeIntersectionLaneConnection: Function } | null | undefined} connectionsMod
 * @returns {boolean | null} `true` if added, `false` if removed, `null` if unavailable.
 */
export const toggleSingleTurn = (gameState, intersectionId, sourceLaneId, targetLaneId, connectionsMod) => {
    const intersection = gameState?.saveState?.intersections?.[intersectionId];
    if (!intersection || !connectionsMod) return null;
    /** @type {{ lanePointLocator: { laneSectionId: number, pointIndex: number }, targetLaneSectionIds: number[] } | null} */
    let sourceEnd = null;
    for (const re of intersection.roadEnds || []) {
        for (const le of re.laneEnds || []) {
            if (le.lanePointLocator?.laneSectionId === sourceLaneId && le.lanePointLocator.pointIndex > 0) {
                sourceEnd = le;
                break;
            }
        }
        if (sourceEnd) break;
    }
    if (!sourceEnd) return null;

    const exists = Array.isArray(sourceEnd.targetLaneSectionIds) && sourceEnd.targetLaneSectionIds.includes(targetLaneId);
    if (exists) {
        if (typeof connectionsMod.removeIntersectionLaneConnection !== "function") return null;
        connectionsMod.removeIntersectionLaneConnection(gameState, intersectionId, sourceLaneId, targetLaneId);
        return false;
    }
    if (typeof connectionsMod.addIntersectionLaneConnection !== "function") return null;
    connectionsMod.addIntersectionLaneConnection(gameState, intersectionId, sourceLaneId, targetLaneId);
    return true;
};

/**
 * @typedef {{
 *   id: string,
 *   sourceIntersectionId: number,
 *   sourcePhaseId: number,
 *   targetIntersectionId: number,
 *   targetPhaseId: number,
 *   offsetSeconds: number,
 *   enabled: boolean
 * }} TrafficLightSyncLink
 */

/**
 * Pure simulation-time green-wave sync scheduler.
 * Derives elapsed simulation time from each source intersection's `timeRemainingSeconds`
 * so offsets automatically respect game pause and 2x/3x simulation speed.
 * @param {{ gracefulAmber?: boolean, amberLeadSeconds?: number }} [options]
 */
export const createSyncScheduler = (options = {}) => {
    const gracefulAmber = options.gracefulAmber !== false;
    const amberLead = typeof options.amberLeadSeconds === "number" ? options.amberLeadSeconds : AMBER_LEAD_SECONDS;

    /** @type {Map<number, { phaseId: number, timeRemaining: number, areAmber: boolean }>} */
    const lastSourceState = new Map();
    /** @type {Array<{ linkId: string, sourceIntersectionId: number, targetIntersectionId: number, targetPhaseId: number, offsetSeconds: number, remainingSec: number, amberTriggered: boolean }>} */
    const pendingTriggers = [];

    /**
     * Advances sync state by one tick.
     * @param {(id: number) => TrafficityTrafficLightStatus | null} getStatus
     * @param {(id: number, phaseId: number, opts?: { durationSeconds?: number, amberOnly?: boolean }) => boolean} setPhase
     * @param {TrafficLightSyncLink[]} links
     */
    const step = (getStatus, setPhase, links) => {
        if (!Array.isArray(links) || links.length === 0) return;

        /** @type {Map<number, { status: TrafficityTrafficLightStatus, dt: number, enteredPhase: boolean }>} */
        const sourceSnapshots = new Map();

        for (const link of links) {
            if (!link || !link.enabled) continue;
            const srcId = link.sourceIntersectionId;
            if (!sourceSnapshots.has(srcId)) {
                const status = getStatus(srcId);
                if (!status) continue;
                const prev = lastSourceState.get(srcId);
                let dt = 0;
                let enteredPhase = false;
                if (prev) {
                    if (prev.phaseId === status.currentPhaseId) {
                        const rawDt = prev.timeRemaining - status.timeRemainingSeconds;
                        if (rawDt > 0 && rawDt <= 2.5) {
                            dt = rawDt;
                        }
                    } else {
                        enteredPhase = true;
                    }
                }
                lastSourceState.set(srcId, {
                    phaseId: status.currentPhaseId,
                    timeRemaining: status.timeRemainingSeconds,
                    areAmber: status.areAmberLightsShowing,
                });
                sourceSnapshots.set(srcId, { status, dt, enteredPhase });
            }
        }

        for (const link of links) {
            if (!link || !link.enabled) continue;
            const snap = sourceSnapshots.get(link.sourceIntersectionId);
            if (!snap) continue;
            if (snap.enteredPhase && snap.status.currentPhaseId === link.sourcePhaseId && !snap.status.areAmberLightsShowing) {
                const offset = Math.max(0, Number(link.offsetSeconds) || 0);
                for (let i = pendingTriggers.length - 1; i >= 0; i--) {
                    if (pendingTriggers[i].linkId === link.id) {
                        pendingTriggers.splice(i, 1);
                    }
                }
                pendingTriggers.push({
                    linkId: link.id,
                    sourceIntersectionId: link.sourceIntersectionId,
                    targetIntersectionId: link.targetIntersectionId,
                    targetPhaseId: link.targetPhaseId,
                    offsetSeconds: offset,
                    remainingSec: offset,
                    amberTriggered: false,
                });
            }
        }

        for (let i = pendingTriggers.length - 1; i >= 0; i--) {
            const p = pendingTriggers[i];
            const snap = sourceSnapshots.get(p.sourceIntersectionId);
            const dt = snap ? snap.dt : 0;
            p.remainingSec -= dt;

            if (
                gracefulAmber &&
                p.offsetSeconds >= amberLead &&
                !p.amberTriggered &&
                p.remainingSec <= amberLead &&
                p.remainingSec > 0
            ) {
                const tgtStatus = getStatus(p.targetIntersectionId);
                if (tgtStatus && tgtStatus.currentPhaseId !== p.targetPhaseId && !tgtStatus.areAmberLightsShowing) {
                    setPhase(p.targetIntersectionId, p.targetPhaseId, {
                        amberOnly: true,
                        durationSeconds: Math.max(0.1, p.remainingSec),
                    });
                }
                p.amberTriggered = true;
            }

            if (p.remainingSec <= 0) {
                setPhase(p.targetIntersectionId, p.targetPhaseId);
                pendingTriggers.splice(i, 1);
            }
        }
    };

    const reset = () => {
        lastSourceState.clear();
        pendingTriggers.length = 0;
    };

    return {
        step,
        reset,
        getPendingCount: () => pendingTriggers.length,
    };
};

/**
 * Computes the centroid of an intersection in world coordinates.
 * @param {TrafficityIntersectionRecord | null | undefined} intersection
 * @param {Record<string, any> | undefined} laneSections
 */
const getIntersectionCenter = (intersection, laneSections) => {
    if (!intersection || !laneSections) return null;
    let sumX = 0;
    let sumY = 0;
    let count = 0;
    for (const re of intersection.roadEnds || []) {
        for (const le of re.laneEnds || []) {
            const sec = laneSections[le.lanePointLocator?.laneSectionId];
            const pt = sec?.points?.pointOrUndefined?.(le.lanePointLocator?.pointIndex);
            if (pt) {
                sumX += pt.x;
                sumY += pt.y;
                count++;
            }
        }
    }
    return count > 0 ? { x: sumX / count, y: sumY / count } : null;
};

/** @param {Array<{ x: number, y: number }>} pts */
const pointsToSvgPath = (pts) => {
    if (!pts || pts.length < 2) return "";
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 1; i < pts.length; i++) {
        d += ` L ${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)}`;
    }
    return d;
};

/** @param {Array<{ x: number, y: number, a?: number }>} pts */
const buildArrowheadPoints = (pts, size = 7.5) => {
    if (!pts || pts.length < 2) return "";
    const last = pts[pts.length - 1];
    const prev = pts[pts.length - 2];
    const angle = typeof last.a === "number" ? last.a : Math.atan2(last.y - prev.y, last.x - prev.x);
    const tipX = last.x + Math.cos(angle) * (size * 0.5);
    const tipY = last.y + Math.sin(angle) * (size * 0.5);
    const leftX = last.x - Math.cos(angle - 0.6) * size;
    const leftY = last.y - Math.sin(angle - 0.6) * size;
    const rightX = last.x - Math.cos(angle + 0.6) * size;
    const rightY = last.y - Math.sin(angle + 0.6) * size;
    return `${tipX.toFixed(1)},${tipY.toFixed(1)} ${leftX.toFixed(1)},${leftY.toFixed(1)} ${rightX.toFixed(1)},${rightY.toFixed(1)}`;
};

/**
 * @param {TrafficityModsApi} mods
 * @param {TrafficityGameFacade} game
 */
export default function setupTrafficLightsMod(mods, game) {
    const cfg = mods.getConfig(MOD_ID, DEFAULTS);
    const enableTurnColoring = cfg.enable_single_turn_coloring !== false;
    const enableSync = cfg.enable_traffic_light_sync !== false;
    const panelScale = Math.max(1.0, Math.min(1.6, Number(cfg.hud_panel_scale) || DEFAULTS.hud_panel_scale));
    const gracefulAmber = cfg.graceful_amber_on_sync !== false;
    const showSyncMapLinks = cfg.show_sync_links_on_map !== false;

    /** @type {TrafficLightSyncLink[]} */
    let syncLinks = [];
    const loadLinks = () => {
        if (typeof localStorage === "undefined") return;
        try {
            const raw = localStorage.getItem(SYNC_STORAGE_KEY);
            const parsed = raw ? JSON.parse(raw) : [];
            if (Array.isArray(parsed)) {
                syncLinks = parsed.filter(
                    (l) =>
                        l &&
                        typeof l.sourceIntersectionId === "number" &&
                        typeof l.targetIntersectionId === "number" &&
                        typeof l.sourcePhaseId === "number" &&
                        typeof l.targetPhaseId === "number",
                );
            }
        } catch {
            syncLinks = [];
        }
    };
    const saveLinks = () => {
        if (typeof localStorage === "undefined") return;
        try {
            localStorage.setItem(SYNC_STORAGE_KEY, JSON.stringify(syncLinks));
        } catch {
            // Ignore storage errors
        }
    };
    loadLinks();

    const scheduler = createSyncScheduler({ gracefulAmber });

    if (typeof mods.provide === "function") {
        mods.provide("trafficLights", {
            getSyncLinks: () => syncLinks.map((l) => ({ ...l })),
            addSyncLink: (/** @type {Omit<TrafficLightSyncLink, "id">} */ link) => {
                const entry = {
                    ...link,
                    id: `sync-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                };
                syncLinks.push(entry);
                saveLinks();
                return entry;
            },
            removeSyncLink: (/** @type {string} */ id) => {
                syncLinks = syncLinks.filter((l) => l.id !== id);
                saveLinks();
            },
        });
    }

    if (typeof document === "undefined" || typeof window === "undefined") {
        return;
    }
    if (!enableTurnColoring && !enableSync) {
        return;
    }

    let toolbarHooked = false;
    /** @type {HTMLCanvasElement | null} */
    let mapCanvas = null;

    const ensureMapCanvas = () => {
        if (!mapCanvas) {
            mapCanvas = document.createElement("canvas");
            mapCanvas.id = "tmod-tl-sync-map-canvas";
            mapCanvas.style.position = "absolute";
            mapCanvas.style.inset = "0";
            mapCanvas.style.width = "100%";
            mapCanvas.style.height = "100%";
            mapCanvas.style.pointerEvents = "none";
            if (typeof mods.addOverlay === "function") {
                mods.addOverlay("traffic-lights-sync-map", mapCanvas, { slot: "map" });
                return mapCanvas;
            }
        }
        if (typeof mods.addOverlay !== "function") {
            const host = document.getElementById("pixi") || document.body;
            if (!host) return null;
            if (mapCanvas.parentElement !== host) {
                host.appendChild(mapCanvas);
            }
        }
        return mapCanvas;
    };

    /**
     * Draws directional sync link arrows on the map canvas while editing an intersection.
     * @param {TrafficityGameState} gs
     * @param {TrafficityIntersectionRecord} editingIntersection
     */
    const drawSyncLinksOnMap = (gs, editingIntersection) => {
        if (!enableSync || !showSyncMapLinks || syncLinks.length === 0) {
            if (mapCanvas) mapCanvas.style.display = "none";
            return;
        }
        const related = syncLinks.filter(
            (l) => l.enabled && (l.sourceIntersectionId === editingIntersection.id || l.targetIntersectionId === editingIntersection.id),
        );
        if (related.length === 0) {
            if (mapCanvas) mapCanvas.style.display = "none";
            return;
        }
        const c = ensureMapCanvas();
        const cam = typeof game.getCameraState === "function" ? game.getCameraState() : null;
        if (!c || !cam || !(cam.zoom > 0)) return;
        c.style.display = "block";
        const dpr = window.devicePixelRatio || 1;
        const cssW = Math.max(1, c.clientWidth || window.innerWidth || 1);
        const cssH = Math.max(1, c.clientHeight || window.innerHeight || 1);
        const targetW = Math.round(cssW * dpr);
        const targetH = Math.round(cssH * dpr);
        if (c.width !== targetW || c.height !== targetH) {
            c.width = targetW;
            c.height = targetH;
        }
        const ctx = c.getContext("2d");
        if (!ctx) return;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, cssW, cssH);

        const laneSections = gs.saveState?.laneSections;
        for (const link of related) {
            const src = gs.saveState?.intersections?.[link.sourceIntersectionId];
            const tgt = gs.saveState?.intersections?.[link.targetIntersectionId];
            const p1 = getIntersectionCenter(src, laneSections);
            const p2 = getIntersectionCenter(tgt, laneSections);
            if (!p1 || !p2) continue;
            const sx1 = p1.x * cam.zoom + cam.x;
            const sy1 = p1.y * cam.zoom + cam.y;
            const sx2 = p2.x * cam.zoom + cam.x;
            const sy2 = p2.y * cam.zoom + cam.y;

            ctx.strokeStyle = "#6ac932";
            ctx.lineWidth = 3;
            ctx.setLineDash([8, 6]);
            ctx.beginPath();
            ctx.moveTo(sx1, sy1);
            ctx.lineTo(sx2, sy2);
            ctx.stroke();
            ctx.setLineDash([]);

            const ang = Math.atan2(sy2 - sy1, sx2 - sx1);
            const mx = (sx1 + sx2) * 0.5;
            const my = (sy1 + sy2) * 0.5;
            ctx.fillStyle = "#6ac932";
            ctx.beginPath();
            ctx.moveTo(sx2, sy2);
            ctx.lineTo(sx2 - Math.cos(ang - 0.4) * 14, sy2 - Math.sin(ang - 0.4) * 14);
            ctx.lineTo(sx2 - Math.cos(ang + 0.4) * 14, sy2 - Math.sin(ang + 0.4) * 14);
            ctx.closePath();
            ctx.fill();

            const srcIdx = src ? src.phaseIds.indexOf(link.sourcePhaseId) + 1 : 0;
            const tgtIdx = tgt ? tgt.phaseIds.indexOf(link.targetPhaseId) + 1 : 0;
            const label = `P${srcIdx || "?"} -> P${tgtIdx || "?"} (+${link.offsetSeconds.toFixed(1)}s)`;
            ctx.font = "600 12px Lexend, system-ui, sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.lineWidth = 4;
            ctx.strokeStyle = "rgba(0, 0, 0, 0.85)";
            ctx.strokeText(label, mx, my - 12);
            ctx.fillStyle = "#d9f99d";
            ctx.fillText(label, mx, my - 12);
        }
    };

    /**
     * Collects all incoming lanes and candidate outgoing turns for an intersection.
     * @param {TrafficityGameState} gs
     * @param {TrafficityIntersectionRecord} intersection
     */
    const collectIntersectionTurns = (gs, intersection) => {
        const laneSections = gs.saveState?.laneSections || {};
        const connMod = game.requireModule("INTERSECTION_CONNECTIONS");
        const colorMap = connMod && typeof connMod.generateSourceLaneColorMap === "function"
            ? connMod.generateSourceLaneColorMap(gs, intersection.id)
            : new Map();

        /** @type {Array<{ armIndex: number, laneId: number, x: number, y: number, a: number }>} */
        const outgoingLanes = [];
        for (let armIdx = 0; armIdx < (intersection.roadEnds || []).length; armIdx++) {
            for (const le of intersection.roadEnds[armIdx].laneEnds || []) {
                if (le.lanePointLocator?.pointIndex === 0) {
                    const sec = laneSections[le.lanePointLocator.laneSectionId];
                    const pt = sec?.points?.pointOrUndefined?.(0);
                    if (pt) {
                        outgoingLanes.push({
                            armIndex: armIdx,
                            laneId: le.lanePointLocator.laneSectionId,
                            x: pt.x,
                            y: pt.y,
                            a: pt.a,
                        });
                    }
                }
            }
        }

        /** @type {Array<{ armIndex: number, sourceLaneId: number, colorHex: string, x: number, y: number, a: number, turns: Array<{ key: string, sourceLaneId: number, targetLaneId: number, active: boolean, direction: "straight" | "left" | "right", style: ReturnType<typeof getTurnVisualStyle>, targetX: number, targetY: number, targetA: number }> }>} */
        const incomingLanes = [];
        for (let armIdx = 0; armIdx < (intersection.roadEnds || []).length; armIdx++) {
            for (const le of intersection.roadEnds[armIdx].laneEnds || []) {
                if (le.lanePointLocator?.pointIndex > 0) {
                    const srcId = le.lanePointLocator.laneSectionId;
                    const sec = laneSections[srcId];
                    const pt = sec?.points?.pointOrUndefined?.(le.lanePointLocator.pointIndex);
                    if (!pt) continue;
                    const colorHex = intToHex(colorMap.get(srcId) ?? 0x35b2de);
                    const activeSet = new Set(le.targetLaneSectionIds || []);
                    const turns = outgoingLanes
                        .filter((out) => out.armIndex !== armIdx)
                        .map((out) => {
                            const dir = classifyTurnDirection(pt.a, out.a);
                            return {
                                key: `${srcId}->${out.laneId}`,
                                sourceLaneId: srcId,
                                targetLaneId: out.laneId,
                                active: activeSet.has(out.laneId),
                                direction: dir,
                                style: getTurnVisualStyle(colorHex, dir),
                                targetX: out.x,
                                targetY: out.y,
                                targetA: out.a,
                            };
                        });
                    incomingLanes.push({
                        armIndex: armIdx,
                        sourceLaneId: srcId,
                        colorHex,
                        x: pt.x,
                        y: pt.y,
                        a: pt.a,
                        turns,
                    });
                }
            }
        }
        return { incomingLanes, outgoingLanes };
    };

    const installToolbarReplacement = () => {
        if (toolbarHooked || typeof game.requireModule !== "function") return toolbarHooked;
        const toolbarMod = game.requireModule("INTERSECTION_TOOLBAR");
        const svgMod = game.requireModule("INTERSECTION_SVG");
        const React = game.requireModule("REACT");
        const connMod = game.requireModule("INTERSECTION_CONNECTIONS");
        const gfxMod = game.requireModule("INTERSECTION_GRAPHICS");
        const pathsMod = game.requireModule("INTERSECTION_PATHS");

        if (!toolbarMod || !svgMod?.IntersectionSVG || !React?.createElement) {
            return false;
        }
        toolbarHooked = true;
        const h = React.createElement;
        const NativeIntersectionSVG = svgMod.IntersectionSVG;

        /** @param {{ gameState: TrafficityGameState }} props */
        const ReplacedIntersectionToolbar = ({ gameState }) => {
            const [renderVersion, setRenderVersion] = React.useState(0);
            const [, setTickCount] = React.useState(0);
            const [activeTab, setActiveTab] = React.useState(enableTurnColoring ? "turns" : "sync");
            const [hoveredTurnKey, setHoveredTurnKey] = React.useState(/** @type {string | null} */ (null));
            const [draftSourcePhase, setDraftSourcePhase] = React.useState("");
            const [draftTargetLight, setDraftTargetLight] = React.useState("");
            const [draftTargetPhase, setDraftTargetPhase] = React.useState("");
            const [draftOffset, setDraftOffset] = React.useState("4");

            const forceRefresh = React.useCallback(() => {
                setRenderVersion((v) => v + 1);
            }, []);

            React.useEffect(() => {
                const id = window.setInterval(() => setTickCount((n) => n + 1), 250);
                return () => window.clearInterval(id);
            }, []);

            const intersection = gameState?.uiMode?.mode === "intersection editing" && typeof gameState.uiMode.intersectionId === "number"
                ? gameState.saveState?.intersections?.[gameState.uiMode.intersectionId]
                : null;

            if (!intersection) return null;

            const ss = gameState.saveState;
            const meta = ss?.intersectionMetadata;
            const refreshCircles = () => {
                gfxMod?.updateIntersectionTrafficLightCircles?.(gameState, intersection);
            };
            const syncWorld = () => {
                pathsMod?.updateIntersectionConnectionPaths?.(ss.laneSections, intersection, gameState);
                forceRefresh();
                refreshCircles();
                /** @type {any} */ (ss).updateWorldState?.(ss.laneSections, ss.junctions, ss.intersections);
            };

            const onLaneClick = (/** @type {number} */ laneId, /** @type {number} */ phaseId) => {
                game.playSfx?.("click");
                const phase = intersection.phases[phaseId];
                if (!phase) return;
                const newId = /** @type {any} */ (ss).allocateIntersectionPhaseId?.() ?? phaseId;
                const nextPhase = {
                    ...phase,
                    id: newId,
                    laneEndsWithGreenLight: phase.laneEndsWithGreenLight.includes(laneId)
                        ? phase.laneEndsWithGreenLight.filter((id) => id !== laneId)
                        : [...phase.laneEndsWithGreenLight, laneId],
                };
                const idx = intersection.phaseIds.indexOf(phaseId);
                if (idx !== -1) intersection.phaseIds[idx] = newId;
                delete intersection.phases[phaseId];
                intersection.phases[newId] = nextPhase;
                if (meta && meta.getCurrentPhaseId(intersection.id) === phaseId) {
                    meta.setCurrentPhaseId(intersection.id, newId);
                }
                syncWorld();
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
                forceRefresh();
                refreshCircles();
            };

            const relatedSyncLinks = syncLinks.filter(
                (l) => l.sourceIntersectionId === intersection.id || l.targetIntersectionId === intersection.id,
            );

            // Render Patterned Connections SVG (Front solid, Left white-striped, Right black-striped, Hover outline + front)
            const renderConnectionsSvg = (/** @type {ReturnType<typeof collectIntersectionTurns>} */ turnData) => {
                const svgSize = Math.round(196 * panelScale);
                const allPts = [
                    ...turnData.incomingLanes.map((l) => ({ x: l.x, y: l.y })),
                    ...turnData.outgoingLanes.map((l) => ({ x: l.x, y: l.y })),
                ];
                if (allPts.length < 2) return null;
                let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
                for (const p of allPts) {
                    if (p.x < minX) minX = p.x;
                    if (p.y < minY) minY = p.y;
                    if (p.x > maxX) maxX = p.x;
                    if (p.y > maxY) maxY = p.y;
                }
                const pad = 28;
                const viewBox = `${(minX - pad).toFixed(1)} ${(minY - pad).toFixed(1)} ${Math.max(40, maxX - minX + pad * 2).toFixed(1)} ${Math.max(40, maxY - minY + pad * 2).toFixed(1)}`;

                const patterns = [];
                for (const lane of turnData.incomingLanes) {
                    for (const kind of ["left", "right"]) {
                        patterns.push(
                            h(
                                "pattern",
                                {
                                    key: `pat-${kind}-${lane.sourceLaneId}`,
                                    id: `tmod-pat-${kind}-${lane.sourceLaneId}`,
                                    width: "8",
                                    height: "8",
                                    patternUnits: "userSpaceOnUse",
                                    patternTransform: "rotate(45)",
                                },
                                h("rect", { width: "4", height: "8", fill: lane.colorHex }),
                                h("rect", { x: "4", width: "4", height: "8", fill: kind === "left" ? "#ffffff" : "#171717" }),
                            ),
                        );
                    }
                }

                const drawList = [];
                for (const lane of turnData.incomingLanes) {
                    for (const turn of lane.turns) {
                        const isHovered = hoveredTurnKey === turn.key;
                        if (turn.active || isHovered) {
                            drawList.push({ lane, turn, isHovered });
                        }
                    }
                }
                drawList.sort((a, b) => Number(a.isHovered) - Number(b.isHovered));

                const arrowNodes = drawList.map(({ lane, turn, isHovered }) => {
                    const curvePts =
                        connMod && typeof connMod.createIntersectionConnectionCurvePointsWithConnectDirectedPoints === "function"
                            ? connMod.createIntersectionConnectionCurvePointsWithConnectDirectedPoints(
                                lane.x, lane.y, lane.a, turn.targetX, turn.targetY, turn.targetA,
                            )
                            : [];
                    const pts = curvePts.length >= 2
                        ? curvePts
                        : [{ x: lane.x, y: lane.y, a: lane.a }, { x: turn.targetX, y: turn.targetY, a: turn.targetA }];
                    const pathD = pointsToSvgPath(pts);
                    const headPts = buildArrowheadPoints(pts, isHovered ? 9 : 7.5);
                    const fill = turn.direction === "straight" ? lane.colorHex : `url(#tmod-pat-${turn.direction}-${lane.sourceLaneId})`;
                    const opacity = !turn.active ? 0.55 : hoveredTurnKey && !isHovered ? 0.35 : 1;

                    return h(
                        "g",
                        {
                            key: turn.key,
                            opacity,
                            style: { cursor: "pointer" },
                            onMouseEnter: () => setHoveredTurnKey(turn.key),
                            onMouseLeave: () => setHoveredTurnKey((cur) => (cur === turn.key ? null : cur)),
                            onClick: (/** @type {Event} */ ev) => {
                                ev.preventDefault();
                                ev.stopPropagation();
                                toggleSingleTurn(gameState, intersection.id, lane.sourceLaneId, turn.targetLaneId, connMod);
                                game.playSfx?.("click");
                                forceRefresh();
                            },
                            onContextMenu: (/** @type {Event} */ ev) => {
                                ev.preventDefault();
                                ev.stopPropagation();
                                connMod?.removeIntersectionLaneConnection?.(gameState, intersection.id, lane.sourceLaneId, turn.targetLaneId);
                                game.playSfx?.("click");
                                forceRefresh();
                            },
                        },
                        h("path", {
                            d: pathD,
                            fill: "none",
                            stroke: isHovered ? "#ffffff" : "#262624",
                            strokeWidth: isHovered ? "9.5" : "6.5",
                            strokeLinecap: "round",
                        }),
                        h("path", {
                            d: pathD,
                            fill: "none",
                            stroke: fill,
                            strokeWidth: isHovered ? "5.8" : "4.4",
                            strokeLinecap: "round",
                        }),
                        h("polygon", {
                            points: headPts,
                            fill,
                            stroke: isHovered ? "#ffffff" : "#262624",
                            strokeWidth: isHovered ? "1.8" : "1.1",
                        }),
                    );
                });

                return h(
                    "div",
                    { className: "tmod-tl-svg-box", style: { width: `${svgSize}px`, height: `${svgSize}px` } },
                    h(
                        "svg",
                        { width: svgSize, height: svgSize, viewBox, style: { display: "block" } },
                        h("defs", null, ...patterns),
                        ...turnData.outgoingLanes.map((out) =>
                            h("circle", { key: `out-${out.laneId}`, cx: out.x, cy: out.y, r: 4.5, fill: "#76746c", opacity: 0.75 }),
                        ),
                        ...turnData.incomingLanes.map((lane) =>
                            h("circle", { key: `in-${lane.sourceLaneId}`, cx: lane.x, cy: lane.y, r: 6, fill: lane.colorHex, stroke: "#222", strokeWidth: 1.5 }),
                        ),
                        ...arrowNodes,
                    ),
                );
            };

            // TAB 1: Connections + Lane Turn Restrictions + Native Phases Row
            const renderTurnsAndPhasesTab = () => {
                const turnData = enableTurnColoring ? collectIntersectionTurns(gameState, intersection) : null;
                const colorMap = connMod?.generateSourceLaneColorMap?.(gameState, intersection.id);

                return h(
                    "div",
                    { className: "tmod-tl-body" },
                    enableTurnColoring && turnData
                        ? h(
                            "div",
                            { className: "tmod-tl-conn-col" },
                            h(
                                "div",
                                { className: "tmod-tl-svg-col" },
                                h("div", { className: "current-phase-label" }, "Connections"),
                                renderConnectionsSvg(turnData),
                                h(
                                    "div",
                                    { className: "tmod-tl-legend" },
                                    h("span", { className: "tmod-tl-legend-item" }, h("span", { className: "tmod-tl-swatch tmod-tl-swatch-solid" }), "Front"),
                                    h("span", { className: "tmod-tl-legend-item" }, h("span", { className: "tmod-tl-swatch tmod-tl-swatch-left" }), "Left"),
                                    h("span", { className: "tmod-tl-legend-item" }, h("span", { className: "tmod-tl-swatch tmod-tl-swatch-right" }), "Right"),
                                ),
                            ),
                            h(
                                "div",
                                { className: "tmod-tl-lanes-col" },
                                h("div", { className: "current-phase-label" }, "Lane Turn Restrictions"),
                                ...turnData.incomingLanes.map((lane) =>
                                    h(
                                        "div",
                                        { key: lane.sourceLaneId, className: "tmod-tl-lane-card" },
                                        h(
                                            "div",
                                            { className: "tmod-tl-lane-head" },
                                            h("span", { className: "tmod-tl-lane-dot", style: { background: lane.colorHex } }),
                                            `Lane #${lane.sourceLaneId}`,
                                        ),
                                        h(
                                            "div",
                                            { className: "tmod-tl-chips" },
                                            ...lane.turns.map((turn) => {
                                                const swatchStyle = turn.direction === "straight"
                                                    ? { background: lane.colorHex }
                                                    : {
                                                        background: `repeating-linear-gradient(45deg, ${lane.colorHex}, ${lane.colorHex} 3px, ${turn.direction === "left" ? "#ffffff" : "#171717"} 3px, ${turn.direction === "left" ? "#ffffff" : "#171717"} 6px)`,
                                                    };
                                                return h(
                                                    "button",
                                                    {
                                                        key: turn.key,
                                                        type: "button",
                                                        className: `tmod-tl-chip${turn.active ? " active" : ""}${hoveredTurnKey === turn.key ? " hovered" : ""}`,
                                                        title: `${turn.style.label} -> Lane #${turn.targetLaneId}`,
                                                        onMouseEnter: () => setHoveredTurnKey(turn.key),
                                                        onMouseLeave: () => setHoveredTurnKey((cur) => (cur === turn.key ? null : cur)),
                                                        onClick: () => {
                                                            toggleSingleTurn(gameState, intersection.id, lane.sourceLaneId, turn.targetLaneId, connMod);
                                                            game.playSfx?.("click");
                                                            forceRefresh();
                                                        },
                                                    },
                                                    h("span", { className: "tmod-tl-swatch", style: swatchStyle }),
                                                    turn.style.label,
                                                );
                                            }),
                                        ),
                                    ),
                                ),
                            ),
                        )
                        : h(
                            "div",
                            { className: "connection-editing-panel" },
                            h(
                                "div",
                                { className: "connection-display" },
                                h(
                                    "div",
                                    { className: "connection-display-container" },
                                    h("div", { className: "current-phase-label" }, "Connections"),
                                    h(
                                        "div",
                                        { className: "connection-editing-graphic" },
                                        h(NativeIntersectionSVG, {
                                            gameState,
                                            intersection,
                                            width: 180,
                                            height: 180,
                                            connectionEditing: true,
                                            sourceLaneColorMap: colorMap,
                                            onConnectionsChange: forceRefresh,
                                        }),
                                    ),
                                ),
                            ),
                        ),
                    h("div", { className: "intersection-editing-divider" }),
                    h(
                        "div",
                        { className: "intersection-phases-panel" },
                        h(
                            "div",
                            { className: "flex-row intersection-phases-content" },
                            ...intersection.phaseIds.map((pid, idx) => {
                                const phase = intersection.phases[pid];
                                if (!phase) return null;
                                const isCurrent = meta ? meta.getCurrentPhaseId(intersection.id) === pid : false;
                                const pct = isCurrent && meta
                                    ? `${Math.max(0, Math.min(100, ((phase.durationSeconds - meta.getTimeRemainingInPhase(intersection.id)) / phase.durationSeconds) * 100))}%`
                                    : "0%";
                                return h(
                                    "div",
                                    { key: phase.id, className: `phase-display ${isCurrent ? "current-phase" : ""}`, "data-phase-id": phase.id },
                                    h(
                                        "div",
                                        {
                                            className: "phase-display-container",
                                            style: isCurrent
                                                ? { background: `linear-gradient(to right, #58a12d 0%, #58a12d ${pct}, #6ac932 ${pct}, #6ac932 100%)` }
                                                : {},
                                        },
                                        h(
                                            "div",
                                            {
                                                className: `current-phase-label ${isCurrent ? "current-phase-label-active" : ""}`,
                                                onClick: isCurrent ? undefined : () => jumpToPhase(pid),
                                            },
                                            isCurrent ? `Current Phase (${idx + 1})` : `Phase ${idx + 1}`,
                                        ),
                                        h(
                                            "div",
                                            {
                                                className: "phase-display-graphic",
                                                style: isCurrent ? { border: "1px solid #58a12d" } : { border: "1px solid rgba(0, 0, 0, 0.3)" },
                                            },
                                            h(NativeIntersectionSVG, {
                                                gameState,
                                                intersection,
                                                phase,
                                                width: 180,
                                                height: 180,
                                                onLaneClick,
                                                renderVersion,
                                            }),
                                        ),
                                    ),
                                    h(
                                        "div",
                                        { className: "phase-controls" },
                                        h(
                                            "div",
                                            { className: "phase-controls-left" },
                                            h("button", { className: "phase-control-button", onClick: () => movePhase(pid, -1), disabled: idx === 0 }, "←"),
                                            h("button", { className: "phase-control-button", onClick: () => movePhase(pid, 1), disabled: idx === intersection.phaseIds.length - 1 }, "→"),
                                        ),
                                        h("button", { className: "phase-control-button", onClick: () => deletePhase(pid), disabled: intersection.phaseIds.length <= 1 }, "✕"),
                                        h(
                                            "div",
                                            { className: "phase-duration" },
                                            h("span", { className: "duration-value" }, `${phase.durationSeconds}s`),
                                            h(
                                                "div",
                                                { className: "duration-arrows" },
                                                h("button", { className: "duration-arrow-button", onClick: () => adjustDuration(pid, 1) }, "▲"),
                                                h("button", { className: "duration-arrow-button", onClick: () => adjustDuration(pid, -1), disabled: phase.durationSeconds <= 5 }, "▼"),
                                            ),
                                        ),
                                    ),
                                );
                            }),
                            h(
                                "div",
                                { className: "phase-display add-phase-display", onClick: addPhase },
                                h(
                                    "div",
                                    { className: "phase-display-container" },
                                    h("div", { className: "current-phase-label", style: { visibility: "hidden" } }, "PHASE"),
                                    h("div", { className: "phase-display-graphic add-phase-graphic" }, "+ Add Phase"),
                                ),
                            ),
                        ),
                    ),
                );
            };

            // TAB 2: Green-Wave Sync + Live Phase Timeline
            const renderSyncTab = () => {
                const allIntersections = Object.values(ss?.intersections || {});
                const myCenter = getIntersectionCenter(intersection, ss?.laneSections);
                const others = allIntersections
                    .filter((it) => it && it.id !== intersection.id)
                    .map((it) => {
                        const c = getIntersectionCenter(it, ss?.laneSections);
                        const dist = myCenter && c ? Math.hypot(c.x - myCenter.x, c.y - myCenter.y) : Infinity;
                        return { intersection: it, dist };
                    })
                    .sort((a, b) => a.dist - b.dist);

                const effectiveSrcPhase = draftSourcePhase || String(intersection.phaseIds[0] ?? "");
                const effectiveTgtLight = draftTargetLight || String(others[0]?.intersection.id ?? "");
                const chosenTarget = ss?.intersections?.[Number(effectiveTgtLight)] || others[0]?.intersection || null;
                const effectiveTgtPhase =
                    draftTargetPhase && chosenTarget?.phases?.[Number(draftTargetPhase)]
                        ? draftTargetPhase
                        : String(chosenTarget?.phaseIds?.[0] ?? "");

                const renderTimelineCard = (/** @type {TrafficLightSyncLink} */ link) => {
                    const srcInter = ss?.intersections?.[link.sourceIntersectionId];
                    const tgtInter = ss?.intersections?.[link.targetIntersectionId];
                    if (!srcInter || !tgtInter) return null;
                    const srcTotal = srcInter.phaseIds.reduce((sum, id) => sum + (srcInter.phases[id]?.durationSeconds || 10), 0) || 20;
                    const srcStatus = game.getTrafficLightStatus(srcInter.id);
                    let srcElapsed = 0;
                    if (srcStatus) {
                        for (const pid of srcInter.phaseIds) {
                            const dur = srcInter.phases[pid]?.durationSeconds || 10;
                            if (pid === srcStatus.currentPhaseId) {
                                srcElapsed += Math.max(0, dur - srcStatus.timeRemainingSeconds);
                                break;
                            }
                            srcElapsed += dur;
                        }
                    }
                    const playheadPct = `${Math.max(0, Math.min(100, (srcElapsed / srcTotal) * 100)).toFixed(1)}%`;
                    const offsetPct = Math.max(0, Math.min(80, (link.offsetSeconds / srcTotal) * 100));
                    const amberSec = gracefulAmber && link.offsetSeconds >= AMBER_LEAD_SECONDS ? AMBER_LEAD_SECONDS : 0;
                    const amberPct = (amberSec / srcTotal) * 100;
                    const prePct = Math.max(0, offsetPct - amberPct);
                    const tgtDur = tgtInter.phases[link.targetPhaseId]?.durationSeconds || 10;
                    const tgtGreenPct = Math.min(100 - offsetPct, (tgtDur / srcTotal) * 100);
                    const srcIdx = srcInter.phaseIds.indexOf(link.sourcePhaseId) + 1;
                    const tgtIdx = tgtInter.phaseIds.indexOf(link.targetPhaseId) + 1;

                    return h(
                        "div",
                        { key: link.id, className: "tmod-tl-timeline-card" },
                        h(
                            "div",
                            { className: "tmod-tl-timeline-head" },
                            h("span", null, `Light #${link.sourceIntersectionId} (P${srcIdx}) -> Light #${link.targetIntersectionId} (P${tgtIdx})`),
                            h("span", null, `+${link.offsetSeconds.toFixed(1)}s`),
                        ),
                        h(
                            "div",
                            { className: "tmod-tl-timeline-track" },
                            h(
                                "div",
                                { className: "tmod-tl-timeline-row" },
                                h("span", { className: "tmod-tl-timeline-label" }, `Light #${link.sourceIntersectionId} (Src)`),
                                h(
                                    "div",
                                    { className: "tmod-tl-bar-wrap" },
                                    ...srcInter.phaseIds.map((pid, idx) => {
                                        const dur = srcInter.phases[pid]?.durationSeconds || 10;
                                        const isGroupA = pid === link.sourcePhaseId;
                                        return h(
                                            "div",
                                            {
                                                key: pid,
                                                className: `tmod-tl-bar-seg ${isGroupA ? "tmod-tl-bar-green" : "tmod-tl-bar-idle"}`,
                                                style: { width: `${(dur / srcTotal) * 100}%` },
                                            },
                                            isGroupA ? `A · P${idx + 1} (${dur}s)` : `P${idx + 1}`,
                                        );
                                    }),
                                    h("div", { className: "tmod-tl-playhead", style: { left: playheadPct } }),
                                ),
                            ),
                            h(
                                "div",
                                { className: "tmod-tl-timeline-row" },
                                h("span", { className: "tmod-tl-timeline-label" }, `Light #${link.targetIntersectionId} (Tgt)`),
                                h(
                                    "div",
                                    { className: "tmod-tl-bar-wrap" },
                                    prePct > 0 ? h("div", { className: "tmod-tl-bar-seg tmod-tl-bar-idle", style: { width: `${prePct}%` } }) : null,
                                    amberPct > 0 ? h("div", { className: "tmod-tl-bar-seg tmod-tl-bar-amber", style: { width: `${amberPct}%` } }, "1.5s") : null,
                                    h("div", { className: "tmod-tl-bar-seg tmod-tl-bar-green", style: { width: `${tgtGreenPct}%` } }, `A' · P${tgtIdx} (${tgtDur}s)`),
                                    h("div", { className: "tmod-tl-playhead", style: { left: playheadPct } }),
                                ),
                            ),
                        ),
                        h(
                            "div",
                            { className: "tmod-tl-sync-actions" },
                            h(
                                "div",
                                { className: "tmod-tl-btn-group" },
                                ...[-1, -0.5, 0.5, 1].map((delta) =>
                                    h(
                                        "button",
                                        {
                                            key: delta,
                                            type: "button",
                                            className: "tmod-tl-btn",
                                            onClick: () => {
                                                link.offsetSeconds = Math.max(0, Number((link.offsetSeconds + delta).toFixed(1)));
                                                saveLinks();
                                                forceRefresh();
                                            },
                                        },
                                        `${delta > 0 ? "+" : ""}${delta}s`,
                                    ),
                                ),
                            ),
                            h(
                                "div",
                                { className: "tmod-tl-btn-group" },
                                h(
                                    "button",
                                    {
                                        type: "button",
                                        className: `tmod-tl-btn${link.enabled ? " tmod-tl-btn-selected" : ""}`,
                                        onClick: () => {
                                            link.enabled = !link.enabled;
                                            saveLinks();
                                            forceRefresh();
                                        },
                                    },
                                    link.enabled ? "Active" : "Paused",
                                ),
                                h(
                                    "button",
                                    {
                                        type: "button",
                                        className: "tmod-tl-btn tmod-tl-btn-danger",
                                        onClick: () => {
                                            syncLinks = syncLinks.filter((l) => l.id !== link.id);
                                            saveLinks();
                                            forceRefresh();
                                        },
                                    },
                                    "Remove",
                                ),
                            ),
                        ),
                    );
                };

                return h(
                    "div",
                    { className: "tmod-tl-sync-body" },
                    h(
                        "div",
                        { className: "tmod-tl-sync-left" },
                        relatedSyncLinks.length === 0
                            ? h("div", { className: "tmod-tl-timeline-card" }, "No green-wave sync links attached to this traffic light yet.")
                            : relatedSyncLinks.map(renderTimelineCard),
                    ),
                    h("div", { className: "intersection-editing-divider" }),
                    h(
                        "div",
                        { className: "tmod-tl-sync-right" },
                        h("div", { className: "current-phase-label" }, "Add Sync Link"),
                        others.length === 0
                            ? h("div", { className: "tmod-tl-meta" }, "Place another traffic light to create a sync link.")
                            : h(
                                React.Fragment,
                                null,
                                h(
                                    "label",
                                    { className: "tmod-tl-field" },
                                    h("span", null, "Group A (This):"),
                                    h(
                                        "select",
                                        { value: effectiveSrcPhase, onChange: (/** @type {any} */ e) => setDraftSourcePhase(e.target.value) },
                                        ...intersection.phaseIds.map((pid, idx) =>
                                            h("option", { key: pid, value: String(pid) }, `Phase ${idx + 1} (${intersection.phases[pid]?.durationSeconds ?? 10}s)`),
                                        ),
                                    ),
                                ),
                                h(
                                    "label",
                                    { className: "tmod-tl-field" },
                                    h("span", null, "Target Light:"),
                                    h(
                                        "select",
                                        {
                                            value: effectiveTgtLight,
                                            onChange: (/** @type {any} */ e) => {
                                                const nextVal = e.target.value;
                                                setDraftTargetLight(nextVal);
                                                setDraftTargetPhase("");
                                                const found = others.find((o) => String(o.intersection.id) === nextVal);
                                                if (found && Number.isFinite(found.dist)) {
                                                    setDraftOffset(String(Math.max(1, Math.round((found.dist / 80) * 2) / 2)));
                                                }
                                            },
                                        },
                                        ...others.map((o) =>
                                            h("option", { key: o.intersection.id, value: String(o.intersection.id) }, `Light #${o.intersection.id}${Number.isFinite(o.dist) ? ` (${Math.round(o.dist)}u)` : ""}`),
                                        ),
                                    ),
                                ),
                                h(
                                    "label",
                                    { className: "tmod-tl-field" },
                                    h("span", null, "Group A' (Target):"),
                                    h(
                                        "select",
                                        { value: effectiveTgtPhase, onChange: (/** @type {any} */ e) => setDraftTargetPhase(e.target.value) },
                                        ...(chosenTarget?.phaseIds || []).map((pid, idx) =>
                                            h("option", { key: pid, value: String(pid) }, `Phase ${idx + 1} (${chosenTarget.phases[pid]?.durationSeconds ?? 10}s)`),
                                        ),
                                    ),
                                ),
                                h(
                                    "label",
                                    { className: "tmod-tl-field" },
                                    h("span", null, "Offset (sec):"),
                                    h("input", {
                                        type: "number",
                                        min: "0",
                                        max: "120",
                                        step: "0.5",
                                        value: draftOffset,
                                        onChange: (/** @type {any} */ e) => setDraftOffset(e.target.value),
                                    }),
                                ),
                                h(
                                    "button",
                                    {
                                        type: "button",
                                        className: "tmod-tl-btn tmod-tl-btn-selected",
                                        style: { marginTop: "4px", padding: "6px 10px" },
                                        onClick: () => {
                                            const sourcePhaseId = Number(effectiveSrcPhase);
                                            const targetIntersectionId = Number(effectiveTgtLight);
                                            const targetPhaseId = Number(effectiveTgtPhase);
                                            const offsetSeconds = Math.max(0, Number(draftOffset) || 0);
                                            if (!Number.isFinite(sourcePhaseId) || !Number.isFinite(targetIntersectionId) || !Number.isFinite(targetPhaseId)) {
                                                return;
                                            }
                                            syncLinks.push({
                                                id: `sync-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                                                sourceIntersectionId: intersection.id,
                                                sourcePhaseId,
                                                targetIntersectionId,
                                                targetPhaseId,
                                                offsetSeconds,
                                                enabled: true,
                                            });
                                            saveLinks();
                                            game.playSfx?.("click");
                                            forceRefresh();
                                        },
                                    },
                                    "+ Add Green-Wave Sync Link",
                                ),
                            ),
                    ),
                );
            };

            const shellClass = `${game.UI_CLASSES?.INTERSECTION_WINDOW || "top-pack-progress-inner top-chrome-control-shell road-toolbar-chrome intersection-editing-window"} tmod-tl-window`;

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
                                    className: `tmod-tl-tab${activeTab === "turns" ? " active" : ""}`,
                                    onClick: () => setActiveTab("turns"),
                                },
                                "Connections & Phases",
                            ),
                            enableSync
                                ? h(
                                    "button",
                                    {
                                        type: "button",
                                        className: `tmod-tl-tab${activeTab === "sync" ? " active" : ""}`,
                                        onClick: () => setActiveTab("sync"),
                                    },
                                    `Green-Wave Sync (${relatedSyncLinks.length})`,
                                )
                                : null,
                        ),
                        h("span", { className: "tmod-tl-meta" }, `Intersection #${intersection.id}${gracefulAmber && enableSync ? " · 1.5s Amber Sync" : ""}`),
                    ),
                    activeTab === "sync" && enableSync ? renderSyncTab() : renderTurnsAndPhasesTab(),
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

    if (!installToolbarReplacement() && typeof game.on === "function") {
        game.on("ready", () => {
            installToolbarReplacement();
        });
    }
    if (typeof game.on === "function") {
        game.on("worldLoad", () => {
            scheduler.reset();
        });
    }

    const tick = () => {
        const gs = typeof game.getGameState === "function" ? game.getGameState() : null;
        if (gs && enableSync && syncLinks.length > 0) {
            scheduler.step(
                (id) => game.getTrafficLightStatus(id),
                (id, phaseId, opts) => game.setTrafficLightPhase(id, phaseId, opts),
                syncLinks,
            );
        }
        const editing = gs && typeof game.getEditingIntersection === "function" ? game.getEditingIntersection() : null;
        if (gs && editing) {
            drawSyncLinksOnMap(gs, editing);
        } else if (mapCanvas) {
            mapCanvas.style.display = "none";
        }
        window.requestAnimationFrame(tick);
    };

    window.requestAnimationFrame(tick);
}
