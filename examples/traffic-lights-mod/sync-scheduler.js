export const SYNC_STORAGE_KEY = "tmod.traffic-lights.syncLinks.v1";
export const AMBER_LEAD_SECONDS = 1.5;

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
 * Updates `sourcePhaseId` / `targetPhaseId` on sync links after an intersection phase ID is reallocated.
 * @param {TrafficLightSyncLink[]} links
 * @param {number} intersectionId
 * @param {number} oldPhaseId
 * @param {number} newPhaseId
 */
export const remapSyncLinksPhaseId = (links, intersectionId, oldPhaseId, newPhaseId) => {
    if (oldPhaseId === newPhaseId) return false;
    let changed = false;
    for (const link of links) {
        if (link.sourceIntersectionId === intersectionId && link.sourcePhaseId === oldPhaseId) {
            link.sourcePhaseId = newPhaseId;
            changed = true;
        }
        if (link.targetIntersectionId === intersectionId && link.targetPhaseId === oldPhaseId) {
            link.targetPhaseId = newPhaseId;
            changed = true;
        }
    }
    return changed;
};

/**
 * Computes the centroid of an intersection in world coordinates.
 * @param {TrafficityIntersectionRecord | null | undefined} intersection
 * @param {TrafficitySaveState["laneSections"] | undefined} laneSections
 */
export const getIntersectionCenter = (intersection, laneSections) => {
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

/**
 * Maps a Pixi/world vector `(dx, dy)` (Y-down: -y = North, +y = South, +x = East, -x = West)
 * to an 8-point compass direction label (`N`, `NE`, `E`, `SE`, `S`, `SW`, `W`, `NW`).
 * @param {number} dx
 * @param {number} dy
 * @returns {"E" | "SE" | "S" | "SW" | "W" | "NW" | "N" | "NE"}
 */
export const formatCompassDirection = (dx, dy) => {
    /** @type {Array<"E" | "SE" | "S" | "SW" | "W" | "NW" | "N" | "NE">} */
    const dirs = ["E", "SE", "S", "SW", "W", "NW", "N", "NE"];
    if (!Number.isFinite(dx) || !Number.isFinite(dy) || (dx === 0 && dy === 0)) return "E";
    const idx = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
    return dirs[((idx % 8) + 8) % 8];
};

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
        if (!Array.isArray(links) || links.length === 0) {
            pendingTriggers.length = 0;
            return;
        }

        // Cancel pending triggers for links that were paused or removed
        /** @type {Set<string>} */
        const activeLinkIds = new Set();
        for (const link of links) {
            if (link && link.enabled) activeLinkIds.add(link.id);
        }
        for (let i = pendingTriggers.length - 1; i >= 0; i--) {
            if (!activeLinkIds.has(pendingTriggers[i].linkId)) {
                pendingTriggers.splice(i, 1);
            }
        }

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
                    // Add a small buffer (+0.5s) so the engine's native timer never flips to the wrong phase 1 frame early
                    setPhase(p.targetIntersectionId, p.targetPhaseId, {
                        amberOnly: true,
                        durationSeconds: Math.max(0.2, p.remainingSec + 0.5),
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

    /**
     * Immediately arms a trigger for `link` (e.g. when newly created while source is already green, or via "Sync Now").
     * @param {TrafficLightSyncLink} link
     * @param {number} [remainingSec]
     */
    const armLink = (link, remainingSec) => {
        if (!link || !link.enabled) return;
        const offset = Math.max(0, Number(link.offsetSeconds) || 0);
        const rem = typeof remainingSec === "number" ? Math.max(0, remainingSec) : offset;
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
            remainingSec: rem,
            amberTriggered: false,
        });
    };

    /** @param {string} linkId */
    const cancelLink = (linkId) => {
        for (let i = pendingTriggers.length - 1; i >= 0; i--) {
            if (pendingTriggers[i].linkId === linkId) {
                pendingTriggers.splice(i, 1);
            }
        }
    };

    /**
     * Updates any active pending countdown when the user edits a link's delay live.
     * @param {string} linkId
     * @param {number} nextOffsetSeconds
     */
    const updateLinkOffset = (linkId, nextOffsetSeconds) => {
        const clamped = Math.max(0, Number(nextOffsetSeconds) || 0);
        for (const p of pendingTriggers) {
            if (p.linkId === linkId) {
                const delta = clamped - p.offsetSeconds;
                p.offsetSeconds = clamped;
                p.remainingSec = Math.max(0, p.remainingSec + delta);
            }
        }
    };

    /** @param {string} linkId */
    const getPendingForLink = (linkId) => {
        const found = pendingTriggers.find((p) => p.linkId === linkId);
        return found
            ? { remainingSec: Math.max(0, found.remainingSec), offsetSeconds: found.offsetSeconds, amberTriggered: found.amberTriggered }
            : null;
    };

    const reset = () => {
        lastSourceState.clear();
        pendingTriggers.length = 0;
    };

    return {
        step,
        armLink,
        cancelLink,
        updateLinkOffset,
        getPendingForLink,
        reset,
        getPendingCount: () => pendingTriggers.length,
    };
};

/**
 * Loads saved Green-Wave sync links from `localStorage`.
 * @returns {TrafficLightSyncLink[]}
 */
export const loadSyncLinks = () => {
    if (typeof localStorage === "undefined") return [];
    try {
        const raw = localStorage.getItem(SYNC_STORAGE_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        if (Array.isArray(parsed)) {
            return parsed.filter(
                (l) =>
                    l &&
                    typeof l.sourceIntersectionId === "number" &&
                    typeof l.targetIntersectionId === "number" &&
                    typeof l.sourcePhaseId === "number" &&
                    typeof l.targetPhaseId === "number",
            );
        }
    } catch {
        // Ignore storage errors
    }
    return [];
};

/**
 * Persists Green-Wave sync links to `localStorage`.
 * @param {TrafficLightSyncLink[]} links
 */
export const saveSyncLinks = (links) => {
    if (typeof localStorage === "undefined") return;
    try {
        localStorage.setItem(SYNC_STORAGE_KEY, JSON.stringify(links));
    } catch {
        // Ignore storage errors
    }
};
