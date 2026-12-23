/**
 * @typedef {{ id: string, name: string, color: string, turnKeys: string[] }} TurnGroup
 */

/**
 * @typedef {TrafficityIntersectionRecord & {
 *   freeFlow?: boolean,
 *   savedPhases?: {
 *     phaseIds: number[],
 *     phases: TrafficityIntersectionRecord["phases"],
 *   },
 *   turnGroups?: TurnGroup[],
 * }} ModIntersectionRecord
 */

/**
 * @typedef {{
 *   sourceLaneId: number,
 *   armIndex: number,
 *   startX: number,
 *   startY: number,
 *   startA: number,
 *   curX: number,
 *   curY: number,
 *   colorHex: string,
 *   hoveredTargetId: number | null,
 * }} DragConnectionState
 */

/**
 * Distinct green shades for multiple turns sharing the same origin lane in a phase:
 * 0 = default green, 1 = bluish-green (teal), 2 = lime-green, 3 = emerald.
 */
export const PHASE_GROUP_GREEN_PALETTE = Object.freeze(["#4ade80", "#2dd4bf", "#a3e635", "#34d399"]);

/** Color palette assigned to user-created turn groups inside an intersection (matches Phase green shades). */
export const TURN_GROUP_COLORS = Object.freeze(["#4ade80", "#2dd4bf", "#a3e635", "#34d399", "#38bdf8", "#facc15"]);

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

/** @param {number} turnIndexInOrigin */
export const getPhaseTurnGreenColor = (turnIndexInOrigin) =>
    PHASE_GROUP_GREEN_PALETTE[Math.max(0, turnIndexInOrigin) % PHASE_GROUP_GREEN_PALETTE.length];

/**
 * Checks whether a specific `(sourceLaneId -> targetLaneId)` turn is green in `phase`.
 * Falls back to vanilla `laneEndsWithGreenLight.includes(sourceLaneId)` when `allowedTurns` is unset.
 * @param {{ laneEndsWithGreenLight?: number[], allowedTurns?: Record<string, number[]> } | null | undefined} phase
 * @param {number} sourceLaneId
 * @param {number} targetLaneId
 */
export const isTurnGreenInPhase = (phase, sourceLaneId, targetLaneId) => {
    if (!phase) return false;
    const custom = phase.allowedTurns?.[String(sourceLaneId)];
    if (Array.isArray(custom)) {
        return custom.includes(targetLaneId);
    }
    return Array.isArray(phase.laneEndsWithGreenLight) && phase.laneEndsWithGreenLight.includes(sourceLaneId);
};

/**
 * Toggles a single `(sourceLaneId -> targetLaneId)` turn inside a phase without affecting sibling turns.
 * Automatically keeps `laneEndsWithGreenLight` synchronized and cleans up `allowedTurns` when all turns match.
 * @param {{ laneEndsWithGreenLight?: number[], allowedTurns?: Record<string, number[]> }} phase
 * @param {number} sourceLaneId
 * @param {number} targetLaneId
 * @param {number[]} allTargetIdsForLane
 */
export const toggleTurnInPhase = (phase, sourceLaneId, targetLaneId, allTargetIdsForLane) => {
    const key = String(sourceLaneId);
    const prevGreenLanes = Array.isArray(phase.laneEndsWithGreenLight) ? [...phase.laneEndsWithGreenLight] : [];
    const nextAllowed = { ...(phase.allowedTurns || {}) };

    const currentlyAllowed = Array.isArray(nextAllowed[key])
        ? [...nextAllowed[key]]
        : prevGreenLanes.includes(sourceLaneId)
            ? [...allTargetIdsForLane]
            : [];

    const idx = currentlyAllowed.indexOf(targetLaneId);
    if (idx !== -1) {
        currentlyAllowed.splice(idx, 1);
    } else {
        currentlyAllowed.push(targetLaneId);
    }

    const nextGreenLanes = prevGreenLanes.filter((id) => id !== sourceLaneId);
    if (currentlyAllowed.length > 0) {
        nextGreenLanes.push(sourceLaneId);
    }

    const allEnabled = allTargetIdsForLane.length > 0 && allTargetIdsForLane.every((id) => currentlyAllowed.includes(id));
    if (currentlyAllowed.length === 0 || allEnabled) {
        delete nextAllowed[key];
    } else {
        nextAllowed[key] = currentlyAllowed;
    }

    return {
        laneEndsWithGreenLight: nextGreenLanes,
        allowedTurns: Object.keys(nextAllowed).length > 0 ? nextAllowed : undefined,
    };
};

/**
 * Resolves the arrow fill color for a turn inside a Phase view:
 * - Red (`#8a4242`) when inactive
 * - Consistent group shade when the turn belongs to a user-created Turn Group
 * - Fallback to per-origin green shade when ungrouped
 * @param {string} turnKey
 * @param {number} idxInOrigin
 * @param {Array<{ color?: string, turnKeys: string[] }>} turnGroups
 * @param {boolean} isGreen
 */
export const resolvePhaseTurnColor = (turnKey, idxInOrigin, turnGroups, isGreen) => {
    if (!isGreen) return "#8a4242";
    if (Array.isArray(turnGroups)) {
        for (let i = 0; i < turnGroups.length; i++) {
            const grp = turnGroups[i];
            if (grp && Array.isArray(grp.turnKeys) && grp.turnKeys.includes(turnKey)) {
                return PHASE_GROUP_GREEN_PALETTE[i % PHASE_GROUP_GREEN_PALETTE.length];
            }
        }
    }
    return getPhaseTurnGreenColor(idxInOrigin);
};

/**
 * Checks whether all, some, or none of `groupTurnKeys` (`"srcId->tgtId"`) are green in `phase`.
 * @param {{ laneEndsWithGreenLight?: number[], allowedTurns?: Record<string, number[]> } | null | undefined} phase
 * @param {string[]} groupTurnKeys
 * @returns {"all" | "some" | "none"}
 */
export const isGroupGreenInPhase = (phase, groupTurnKeys) => {
    if (!phase || !Array.isArray(groupTurnKeys) || groupTurnKeys.length === 0) return "none";
    let greenCount = 0;
    for (const key of groupTurnKeys) {
        const [srcStr, tgtStr] = key.split("->");
        const src = Number(srcStr);
        const tgt = Number(tgtStr);
        if (Number.isFinite(src) && Number.isFinite(tgt) && isTurnGreenInPhase(phase, src, tgt)) {
            greenCount++;
        }
    }
    if (greenCount === 0) return "none";
    return greenCount === groupTurnKeys.length ? "all" : "some";
};

/**
 * Toggles every turn in `groupTurnKeys` green (if any are red) or red (if all are green) in `phase`.
 * @param {{ laneEndsWithGreenLight?: number[], allowedTurns?: Record<string, number[]> }} phase
 * @param {string[]} groupTurnKeys
 * @param {Map<number, number[]> | Record<number, number[]>} allTargetsByLane
 */
export const toggleGroupInPhase = (phase, groupTurnKeys, allTargetsByLane) => {
    const turnAllOff = isGroupGreenInPhase(phase, groupTurnKeys) === "all";
    /** @type {{ laneEndsWithGreenLight: number[], allowedTurns?: Record<string, number[]> }} */
    let current = {
        laneEndsWithGreenLight: Array.isArray(phase.laneEndsWithGreenLight) ? [...phase.laneEndsWithGreenLight] : [],
        allowedTurns: phase.allowedTurns ? { ...phase.allowedTurns } : undefined,
    };
    for (const key of groupTurnKeys) {
        const [srcStr, tgtStr] = key.split("->");
        const src = Number(srcStr);
        const tgt = Number(tgtStr);
        if (!Number.isFinite(src) || !Number.isFinite(tgt)) continue;
        const currentlyGreen = isTurnGreenInPhase(current, src, tgt);
        if (turnAllOff === currentlyGreen) {
            const allTargets = allTargetsByLane instanceof Map
                ? (allTargetsByLane.get(src) || [tgt])
                : (allTargetsByLane[src] || [tgt]);
            current = toggleTurnInPhase(current, src, tgt, allTargets);
        }
    }
    return current;
};

/**
 * Finds the closest outgoing lane dot within `maxRadius` SVG units for drag-and-connect.
 * @param {Array<{ laneId: number, x: number, y: number, armIndex?: number }>} outgoingLanes
 * @param {number} x
 * @param {number} y
 * @param {number} [maxRadius]
 * @param {number} [excludeArmIndex]
 */
export const findNearestOutgoingLane = (outgoingLanes, x, y, maxRadius = 22, excludeArmIndex = -1) => {
    let best = null;
    let bestDist = maxRadius;
    for (const out of outgoingLanes || []) {
        if (excludeArmIndex !== -1 && out.armIndex === excludeArmIndex) continue;
        const d = Math.hypot(out.x - x, out.y - y);
        if (d <= bestDist) {
            bestDist = d;
            best = out;
        }
    }
    return best;
};

/** @param {number} num */
export const intToHex = (num) => `#${((Number(num) || 0) & 0xffffff).toString(16).padStart(6, "0")}`;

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
 * Shortens the end of a polyline by `trimDist` SVG units so stroke shafts terminate cleanly
 * inside the arrowhead base without ever overflowing past the arrowhead tip or edges.
 * @param {Array<{ x: number, y: number, a?: number }>} pts
 * @param {number} trimDist
 */
export const trimPolylineEnd = (pts, trimDist = 7.5) => {
    if (!pts || pts.length < 2 || !(trimDist > 0)) return pts || [];
    let remaining = trimDist;
    let i = pts.length - 1;
    while (i > 0) {
        const cur = pts[i];
        const prev = pts[i - 1];
        const segLen = Math.hypot(cur.x - prev.x, cur.y - prev.y);
        if (segLen > remaining && segLen > 1e-6) {
            const t = (segLen - remaining) / segLen;
            const cut = {
                x: prev.x + (cur.x - prev.x) * t,
                y: prev.y + (cur.y - prev.y) * t,
                a: cur.a,
            };
            return [...pts.slice(0, i), cut];
        }
        remaining -= segLen;
        i--;
    }
    return pts.slice(0, 2);
};

/** @param {Array<{ x: number, y: number }>} pts */
export const pointsToSvgPath = (pts) => {
    if (!pts || pts.length < 2) return "";
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
    for (let i = 1; i < pts.length; i++) {
        d += ` L ${pts[i].x.toFixed(1)} ${pts[i].y.toFixed(1)}`;
    }
    return d;
};

/** @param {Array<{ x: number, y: number, a?: number }>} pts */
export const buildArrowheadPoints = (pts, size = 9) => {
    if (!pts || pts.length < 2) return "";
    const last = pts[pts.length - 1];
    const prev = pts[pts.length - 2];
    const angle = typeof last.a === "number" ? last.a : Math.atan2(last.y - prev.y, last.x - prev.x);
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const perpX = -sin;
    const perpY = cos;
    const tipX = last.x + cos * (size * 0.25);
    const tipY = last.y + sin * (size * 0.25);
    const baseX = last.x - cos * (size * 1.05);
    const baseY = last.y - sin * (size * 1.05);
    const halfW = size * 0.56;
    const leftX = baseX + perpX * halfW;
    const leftY = baseY + perpY * halfW;
    const rightX = baseX - perpX * halfW;
    const rightY = baseY - perpY * halfW;
    return `${tipX.toFixed(1)},${tipY.toFixed(1)} ${leftX.toFixed(1)},${leftY.toFixed(1)} ${rightX.toFixed(1)},${rightY.toFixed(1)}`;
};

/**
 * Collects all incoming lanes and candidate outgoing turns for an intersection.
 * @param {TrafficityGameState} gameState
 * @param {TrafficityIntersectionRecord} intersection
 * @param {TrafficityModuleMap["INTERSECTION_CONNECTIONS"] | null | undefined} connMod
 * @param {TrafficityModuleMap["ROAD_CONSTANTS"] | null | undefined} roadConstants
 */
export const collectIntersectionTurns = (gameState, intersection, connMod, roadConstants) => {
    const laneSections = gameState.saveState?.laneSections || {};
    const circleOffset = /** @type {any} */ (roadConstants)?.TRAFFIC_LIGHT_CIRCLE_OFFSET ?? 8;
    const laneHalf = (roadConstants?.LANE_WIDTH ?? 20) / 2;
    const colorMap = connMod && typeof connMod.generateSourceLaneColorMap === "function"
        ? connMod.generateSourceLaneColorMap(gameState, intersection.id)
        : new Map();

    /** @type {Array<{ armIndex: number, laneId: number, x: number, y: number, a: number, rawX: number, rawY: number }>} */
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
                        x: pt.x + Math.cos(pt.a + Math.PI) * laneHalf,
                        y: pt.y + Math.sin(pt.a + Math.PI) * laneHalf,
                        rawX: pt.x,
                        rawY: pt.y,
                        a: pt.a,
                    });
                }
            }
        }
    }

    /** @type {Array<{ armIndex: number, sourceLaneId: number, colorHex: string, x: number, y: number, a: number, rawX: number, rawY: number, turns: Array<{ key: string, sourceLaneId: number, targetLaneId: number, active: boolean, direction: "straight" | "left" | "right", style: ReturnType<typeof getTurnVisualStyle>, targetX: number, targetY: number, targetA: number }> }>} */
    const incomingLanes = [];
    for (let armIdx = 0; armIdx < (intersection.roadEnds || []).length; armIdx++) {
        for (const le of intersection.roadEnds[armIdx].laneEnds || []) {
            if (le.lanePointLocator?.pointIndex > 0) {
                const srcId = le.lanePointLocator.laneSectionId;
                const sec = laneSections[srcId];
                const pt = sec?.points?.pointOrUndefined?.(le.lanePointLocator.pointIndex);
                if (!pt) continue;
                const startX = pt.x + Math.cos(pt.a) * circleOffset;
                const startY = pt.y + Math.sin(pt.a) * circleOffset;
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
                    x: startX,
                    y: startY,
                    rawX: pt.x,
                    rawY: pt.y,
                    a: pt.a,
                    turns,
                });
            }
        }
    }
    return { incomingLanes, outgoingLanes };
};

/**
 * Builds the memoizable vanilla road/asphalt/sidewalk/stop-line SVG backdrop for an intersection.
 * @param {TrafficityModuleMap["REACT"]["createElement"]} h
 * @param {{
 *   ss: TrafficitySaveState | null | undefined,
 *   intersection: TrafficityIntersectionRecord | null | undefined,
 *   modules: {
 *     shapeMod: TrafficityModuleMap["INTERSECTION_SHAPE_SVG"] | null | undefined,
 *     laneSvgMod: TrafficityModuleMap["LANE_PATH_SVG"] | null | undefined,
 *     renderColors: TrafficityModuleMap["RENDER_COLORS"] | null | undefined,
 *     roadConst: TrafficityModuleMap["ROAD_CONSTANTS"] | null | undefined,
 *     connectDirectedMod: TrafficityModuleMap["CONNECT_DIRECTED_POINTS"] | null | undefined,
 *     genPathMod: TrafficityModuleMap["GENERATE_PATH_POINTS"] | null | undefined,
 *   },
 * }} opts
 */
export const buildRoadBackdropNode = (h, { ss, intersection, modules }) => {
    const { shapeMod, laneSvgMod, renderColors, roadConst, connectDirectedMod, genPathMod } = modules;
    if (!intersection || !ss || !shapeMod?.getIntersectionShapeSVGPolygon || !laneSvgMod?.generateLanePathSVGPolygon) {
        return null;
    }
    const laneWidth = roadConst?.LANE_WIDTH ?? 20;
    const sidewalkWidth = roadConst?.SIDEWALK_WIDTH ?? 3;
    const asphalt = String(renderColors?.ASPHALT_COLOR_HEX || "#53524d");
    const sidewalk = String(renderColors?.SIDEWALK_COLOR_HEX || "#76746c");
    const yellow = String(renderColors?.YELLOW_LINE_COLOR_HEX || "#f2c94c");
    const white = String(renderColors?.WHITE_LINE_COLOR_HEX || "#e5e5e0");
    const divW = Number(renderColors?.LANE_DIVIDER_LINE_WIDTH) || 1.4;
    const stubLen = 240;

    const resolvedEnds = (intersection.roadEnds || []).map((re) => ({
        laneEnds: (re.laneEnds || []).map((le) => {
            const sec = ss.laneSections?.[le.lanePointLocator.laneSectionId];
            const pt = sec?.points?.pointOrUndefined?.(le.lanePointLocator.pointIndex);
            return { lanePointLocator: { ...le.lanePointLocator, x: pt?.x ?? 0, y: pt?.y ?? 0, a: pt?.a ?? 0 } };
        }),
    }));
    if (resolvedEnds.length < 2) return null;

    const swStubs = [];
    const tmStubs = [];
    const yLines = [];
    const wLines = [];
    for (const re of resolvedEnds) {
        for (const le of re.laneEnds) {
            const p = le.lanePointLocator;
            const ang = p.pointIndex === 0 ? p.a : p.a + Math.PI;
            const seg = [
                { x: p.x, y: p.y, a: ang, elevation: 0, curvature: 0 },
                { x: p.x + stubLen * Math.cos(ang), y: p.y + stubLen * Math.sin(ang), a: ang, elevation: 0, curvature: 0 },
            ];
            swStubs.push(laneSvgMod.generateLanePathSVGPolygon(seg, sidewalk, laneWidth + 2 * sidewalkWidth));
            tmStubs.push(laneSvgMod.generateLanePathSVGPolygon(seg, asphalt, laneWidth));
        }
        for (let i = 0; i < re.laneEnds.length - 1; i++) {
            const p1 = re.laneEnds[i].lanePointLocator;
            const p2 = re.laneEnds[i + 1].lanePointLocator;
            const mx = (p1.x + p2.x) / 2;
            const my = (p1.y + p2.y) / 2;
            const ang = p1.pointIndex === 0 ? p1.a : p1.a + Math.PI;
            const seg = [
                { x: mx, y: my, a: ang, elevation: 0, curvature: 0 },
                { x: mx + stubLen * Math.cos(ang), y: my + stubLen * Math.sin(ang), a: ang, elevation: 0, curvature: 0 },
            ];
            if ((p1.pointIndex === 0) !== (p2.pointIndex === 0)) {
                yLines.push(laneSvgMod.generateLanePathSVGPolygon(seg, yellow, divW));
            } else if (typeof laneSvgMod.generateDashedLanePathSVGPolygons === "function") {
                for (const dash of laneSvgMod.generateDashedLanePathSVGPolygons(seg, white, divW, 6, 12)) {
                    wLines.push(dash);
                }
            }
        }
    }

    // Vanilla curved corner arcs (sidewalk + tarmac) connecting adjacent arms seamlessly
    const swArcs = [];
    const tmArcs = [];
    const connectFn = connectDirectedMod?.connectDirectedPoints;
    const genPtsFn = genPathMod?.generatePointsAlongPath;
    if (typeof connectFn === "function" && typeof genPtsFn === "function") {
        for (let e = 0; e < resolvedEnds.length; e++) {
            const aEnd = resolvedEnds[e];
            const bEnd = resolvedEnds[(e + 1) % resolvedEnds.length];
            const lastA = aEnd.laneEnds[aEnd.laneEnds.length - 1]?.lanePointLocator;
            const firstB = bEnd.laneEnds[0]?.lanePointLocator;
            if (!lastA || !firstB) continue;
            const conn = connectFn(
                lastA.x,
                lastA.y,
                lastA.a + (lastA.pointIndex === 0 ? Math.PI : 0),
                firstB.x,
                firstB.y,
                firstB.a + (firstB.pointIndex === 0 ? 0 : Math.PI),
                0,
            );
            if (conn && conn.result === "success" && Array.isArray(conn.pathComponents)) {
                const arcPts = genPtsFn(conn.pathComponents, 0, false, 0, 0);
                if (arcPts && arcPts.length > 0) {
                    swArcs.push(laneSvgMod.generateLanePathSVGPolygon(arcPts, sidewalk, laneWidth + 2 * sidewalkWidth));
                    tmArcs.push(laneSvgMod.generateLanePathSVGPolygon(arcPts, asphalt, laneWidth));
                }
            }
        }
    }

    // Vanilla white stop lines across incoming lanes
    const stopLines = [];
    const drivingSide = ss.drivingSide || "right";
    for (const re of resolvedEnds) {
        const incoming = re.laneEnds.filter((le) => le.lanePointLocator.pointIndex > 0);
        const oppCount = re.laneEnds.filter((le) => le.lanePointLocator.pointIndex === 0).length;
        if (incoming.length > 0) {
            const first = incoming[0].lanePointLocator;
            const last = incoming[incoming.length - 1].lanePointLocator;
            const cos = Math.cos(first.a);
            const sin = Math.sin(first.a);
            const perpX = -sin;
            const padA = laneWidth / 2 + (drivingSide === "right" && oppCount > 0 ? divW / 2 : 0);
            const padB = laneWidth / 2 + (drivingSide === "left" && oppCount > 0 ? divW / 2 : 0);
            const g1 = { x: first.x - perpX * padA - cos, y: first.y - cos * padA - sin };
            const g2 = { x: first.x - perpX * padA + cos, y: first.y - cos * padA + sin };
            const g3 = { x: last.x + perpX * padB - cos, y: last.y + cos * padB - sin };
            const g4 = { x: last.x + perpX * padB + cos, y: last.y + cos * padB + sin };
            stopLines.push({
                points: `${g1.x},${g1.y} ${g2.x},${g2.y} ${g4.x},${g4.y} ${g3.x},${g3.y}`,
                fill: white,
            });
        }
    }

    const swBody = shapeMod.getIntersectionShapeSVGPolygon(resolvedEnds, sidewalkWidth, sidewalk);
    const tmBody = shapeMod.getIntersectionShapeSVGPolygon(resolvedEnds, 0, asphalt);

    return h(
        "g",
        { style: { pointerEvents: "none" } },
        ...swStubs.map((p, i) => h("polygon", { key: `sws-${i}`, points: p.points, fill: p.fill })),
        h("polygon", { points: swBody.points, fill: swBody.fill }),
        ...swArcs.map((p, i) => h("polygon", { key: `swa-${i}`, points: p.points, fill: p.fill })),
        ...tmStubs.map((p, i) => h("polygon", { key: `tms-${i}`, points: p.points, fill: p.fill })),
        h("polygon", { points: tmBody.points, fill: tmBody.fill }),
        ...tmArcs.map((p, i) => h("polygon", { key: `tma-${i}`, points: p.points, fill: p.fill })),
        ...yLines.map((p, i) => h("polygon", { key: `yl-${i}`, points: p.points, fill: p.fill })),
        ...wLines.map((p, i) => h("polygon", { key: `wl-${i}`, points: p.points, fill: p.fill })),
        ...stopLines.map((p, i) => h("polygon", { key: `sl-${i}`, points: p.points, fill: p.fill })),
    );
};

/**
 * Renders a layered interactive SVG turn arrow (`<g data-tmod-arrow="1">`) with transparent hit path,
 * silhouette border (shaft + arrowhead), and inner fill layer (shaft + arrowhead).
 * @param {TrafficityModuleMap["REACT"]["createElement"]} h
 * @param {{
 *   key: string,
 *   hitPathD: string,
 *   shaftPathD: string,
 *   headPts: string,
 *   fill: string,
 *   outlineColor: string,
 *   outlineWidth: string,
 *   headOutlineWidth: string,
 *   fillWidth: string,
 *   opacity: number,
 *   onMouseEnter?: () => void,
 *   onMouseLeave?: () => void,
 *   onClick?: (ev: Event) => void,
 *   onContextMenu?: (ev: Event) => void,
 * }} spec
 */
export const renderTurnArrow = (h, spec) =>
    h(
        "g",
        {
            key: spec.key,
            "data-tmod-arrow": "1",
            opacity: spec.opacity,
            style: { cursor: "pointer" },
            onMouseEnter: spec.onMouseEnter,
            onMouseLeave: spec.onMouseLeave,
            onClick: spec.onClick,
            onContextMenu: spec.onContextMenu,
        },
        h("path", {
            d: spec.hitPathD,
            fill: "none",
            stroke: "transparent",
            strokeWidth: "14",
            strokeLinecap: "round",
        }),
        h("path", {
            d: spec.shaftPathD,
            fill: "none",
            stroke: spec.outlineColor,
            strokeWidth: spec.outlineWidth,
            strokeLinecap: "butt",
        }),
        h("polygon", {
            points: spec.headPts,
            fill: spec.outlineColor,
            stroke: spec.outlineColor,
            strokeWidth: spec.headOutlineWidth,
            strokeLinejoin: "round",
        }),
        h("path", {
            d: spec.shaftPathD,
            fill: "none",
            stroke: spec.fill,
            strokeWidth: spec.fillWidth,
            strokeLinecap: "butt",
        }),
        h("polygon", {
            points: spec.headPts,
            fill: spec.fill,
            stroke: "none",
        }),
    );
