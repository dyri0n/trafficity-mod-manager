import { AMBER_LEAD_SECONDS, getIntersectionCenter } from "./sync-scheduler.js";
import { renderDelayRow } from "./ui-helpers.js";

/** @typedef {import("./sync-scheduler.js").TrafficLightSyncLink} TrafficLightSyncLink */

/**
 * Computes a shared-seconds-scale, 0s trigger-centered sequential phase timeline layout
 * for two traffic lights with arbitrary phase counts and durations (e.g. 4-phase vs 5-phase).
 * @param {{ phaseIds: number[], phases: Record<number, { durationSeconds?: number }> }} srcInter
 * @param {{ phaseIds: number[], phases: Record<number, { durationSeconds?: number }> }} tgtInter
 * @param {{ sourcePhaseId: number, targetPhaseId: number, offsetSeconds: number }} link
 * @param {{
 *   srcStatus?: TrafficityTrafficLightStatus | null,
 *   tgtStatus?: TrafficityTrafficLightStatus | null,
 *   gracefulAmber?: boolean,
 *   amberLeadSeconds?: number,
 * }} [opts]
 */
export const buildCenteredSyncTimelineLayout = (srcInter, tgtInter, link, opts = {}) => {
    const offsetSeconds = Math.max(0, Number(link.offsetSeconds) || 0);
    const amberLead = opts.gracefulAmber !== false && offsetSeconds >= (opts.amberLeadSeconds ?? AMBER_LEAD_SECONDS)
        ? (opts.amberLeadSeconds ?? AMBER_LEAD_SECONDS)
        : 0;

    /**
     * @param {{ phaseIds: number[], phases: Record<number, { durationSeconds?: number }> }} inter
     * @param {number} watchedPhaseId
     */
    const readPhases = (inter, watchedPhaseId) => {
        const list = [];
        let cursor = 0;
        let watchedStart = 0;
        let watchedDur = 10;
        for (let i = 0; i < (inter.phaseIds || []).length; i++) {
            const pid = inter.phaseIds[i];
            const dur = Math.max(1, Number(inter.phases?.[pid]?.durationSeconds) || 10);
            if (pid === watchedPhaseId) {
                watchedStart = cursor;
                watchedDur = dur;
            }
            list.push({ id: pid, index: i, label: `P${i + 1}`, duration: dur, offsetInCycle: cursor });
            cursor += dur;
        }
        return { list, total: Math.max(1, cursor), watchedStart, watchedDur };
    };

    const src = readPhases(srcInter, link.sourcePhaseId);
    const tgt = readPhases(tgtInter, link.targetPhaseId);

    // Tight centered window: 5s before Source synced phase (0s) and 5s after synced pair ends
    const syncedEnd = Math.max(src.watchedDur, offsetSeconds + tgt.watchedDur);
    const padSec = 5;
    const tMin = -padSec;
    const tMax = syncedEnd + padSec;
    const span = Math.max(10, tMax - tMin);

    /**
     * Tiles one primary sequential cycle (`P1..PN`) plus faint ghost cycles to fill `[tMin, tMax]`,
     * and computes periodic playhead occurrences (solid synced playhead + faint ghost lines).
     * @param {ReturnType<typeof readPhases>} info
     * @param {number} primaryStartT
     * @param {number} watchedPhaseId
     * @param {TrafficityTrafficLightStatus | null | undefined} status
     * @param {number | null} alignTargetT
     */
    const buildRowBoxes = (info, primaryStartT, watchedPhaseId, status, alignTargetT) => {
        /** @type {Array<{ key: string, k: number, phaseId: number, label: string, duration: number, startT: number, endT: number, isGhost: boolean, isSynced: boolean, isActive: boolean, isAmber: boolean, timeRemaining: number | null }>} */
        const boxes = [];
        const minK = Math.floor((tMin - primaryStartT) / info.total);
        const maxK = Math.ceil((tMax - primaryStartT) / info.total);

        // Compute ALL periodic playhead positions inside [tMin, tMax] FIRST so active-box highlighting
        // always tracks the exact cycle copy `k` that holds the live playhead (including wrapped k=-1 / k=+1).
        /** @type {number | null} */
        let playheadT = null;
        /** @type {number | null} */
        let playheadK = null;
        /** @type {number[]} */
        const ghostPlayheads = [];
        let playheadSynced = true;
        /** @type {number | null} */
        let offWindowSeconds = null;
        if (status) {
            const activePhase = info.list.find((p) => p.id === status.currentPhaseId);
            if (activePhase) {
                const elapsedInPhase = Math.max(0, Math.min(activePhase.duration, activePhase.duration - status.timeRemainingSeconds));
                const rawT = primaryStartT + activePhase.offsetInCycle + elapsedInPhase;
                /** @type {Array<{ k: number, t: number }>} */
                const visible = [];
                for (let k = minK - 1; k <= maxK + 1; k++) {
                    const tk = rawT + k * info.total;
                    if (tk >= tMin - 0.25 && tk <= tMax + 0.25) {
                        visible.push({ k, t: tk });
                    }
                }
                if (visible.length > 0) {
                    let bestIdx = 0;
                    if (alignTargetT !== null) {
                        // Target row: align to Source's live playhead so synced lights lock vertically
                        // and wrap at the exact same instant (no mid-screen swap).
                        let bestDist = Math.abs(visible[0].t - alignTargetT);
                        for (let i = 1; i < visible.length; i++) {
                            const d = Math.abs(visible[i].t - alignTargetT);
                            if (d < bestDist) {
                                bestDist = d;
                                bestIdx = i;
                            }
                        }
                        if (bestDist > 0.45) {
                            playheadSynced = false;
                        }
                    } else {
                        // Source row (or Target when Source is off-window):
                        // Sweep monotonically left-to-right across [tMin, tMin + info.total) so the solid
                        // playhead enters at tMin (-5s), crosses 0s trigger, sweeps the synced green phase,
                        // and wraps back to tMin only when a full cycle finishes — never jumping mid-screen
                        // or picking a ghost copy over the real 0s trigger.
                        const sweepEnd = tMin + info.total;
                        const inSweep = visible.findIndex((v) => v.t >= tMin && v.t < sweepEnd);
                        if (inSweep !== -1) {
                            bestIdx = inSweep;
                        } else {
                            let bestDist = Math.abs(visible[0].t - tMin);
                            for (let i = 1; i < visible.length; i++) {
                                const d = Math.abs(visible[i].t - tMin);
                                if (d < bestDist) {
                                    bestDist = d;
                                    bestIdx = i;
                                }
                            }
                        }
                    }
                    playheadT = visible[bestIdx].t;
                    playheadK = visible[bestIdx].k;
                    for (let i = 0; i < visible.length; i++) {
                        if (i !== bestIdx) ghostPlayheads.push(visible[i].t);
                    }
                } else {
                    const offsetFromMin = (((rawT - tMin) % info.total) + info.total) % info.total;
                    offWindowSeconds = Math.max(0, info.total - offsetFromMin);
                }
            }
        }

        for (let k = minK; k <= maxK; k++) {
            const cycleStart = primaryStartT + k * info.total;
            const isGhost = k !== 0;
            for (const p of info.list) {
                const startT = cycleStart + p.offsetInCycle;
                const endT = startT + p.duration;
                if (endT < tMin - 0.5 || startT > tMax + 0.5) continue;
                const isLive = playheadK !== null && k === playheadK && Boolean(status && status.currentPhaseId === p.id);
                boxes.push({
                    key: `${k}:${p.id}`,
                    k,
                    phaseId: p.id,
                    label: p.label,
                    duration: p.duration,
                    startT,
                    endT,
                    isGhost,
                    isSynced: !isGhost && p.id === watchedPhaseId,
                    isActive: isLive,
                    isAmber: isLive && Boolean(status?.areAmberLightsShowing),
                    timeRemaining: isLive && status ? Math.max(0, status.timeRemainingSeconds) : null,
                });
            }
        }

        return { boxes, playheadT, playheadK, ghostPlayheads, playheadSynced, offWindowSeconds, total: info.total, count: info.list.length };
    };

    const srcPrimaryStartT = -src.watchedStart;
    const tgtPrimaryStartT = offsetSeconds - tgt.watchedStart;

    const srcRow = buildRowBoxes(src, srcPrimaryStartT, link.sourcePhaseId, opts.srcStatus, null);
    const tgtRow = buildRowBoxes(tgt, tgtPrimaryStartT, link.targetPhaseId, opts.tgtStatus, srcRow.playheadT);

    // Ruler tick marks every 5s or 10s depending on span
    const tickStep = span > 45 ? 10 : 5;
    const ticks = [];
    const firstTick = Math.ceil(tMin / tickStep) * tickStep;
    for (let t = firstTick; t <= tMax; t += tickStep) {
        ticks.push({ t, label: t === 0 ? "0s" : t > 0 ? `+${t}s` : `${t}s`, isZero: t === 0 });
    }
    if (!ticks.some((tk) => tk.isZero)) {
        ticks.push({ t: 0, label: "0s", isZero: true });
        ticks.sort((a, b) => a.t - b.t);
    }

    return {
        tMin,
        tMax,
        span,
        offsetSeconds,
        amberStartT: amberLead > 0 ? offsetSeconds - amberLead : null,
        amberEndT: amberLead > 0 ? offsetSeconds : null,
        srcRow,
        tgtRow,
        ticks,
    };
};

/**
 * Builds the trigger-centered dual-row Green-Wave SVG element tree using the provided `h` factory.
 * Exported so Node regression tests can inspect React keys, edge label anchoring, amber tail strips,
 * wrapped active-box alignment, and paused/unsynced playhead rendering directly against production code.
 * @param {Function} h
 * @param {{
 *   layout: ReturnType<typeof buildCenteredSyncTimelineLayout>,
 *   linkId: string,
 *   linkEnabled?: boolean,
 *   amberLeadSeconds?: number,
 * }} opts
 */
export const buildSyncTimelineSvg = (h, { layout, linkId, linkEnabled = true, amberLeadSeconds = AMBER_LEAD_SECONDS }) => {
    const svgW = 580;
    const svgH = 186;
    const plotX = 12;
    const plotW = svgW - plotX * 2;
    const row1Y = 30;
    const rowH = 44;
    const connMidY = 100;
    const row2Y = 128;
    const pxPerSec = plotW / Math.max(1, layout.span);
    const timeToX = (/** @type {number} */ t) => plotX + (t - layout.tMin) * pxPerSec;
    const safeId = String(linkId || "sync").replace(/[^a-zA-Z0-9_-]/g, "");
    const clipId = `tmod-tl-clip-${safeId}`;
    const markerId = `tmod-tl-arr-${safeId}`;
    const zeroX = timeToX(0);
    const tgtTrigX = timeToX(layout.offsetSeconds);
    const roundedOffset = Math.round(layout.offsetSeconds * 10) / 10;
    const connMidX = (zeroX + tgtTrigX) / 2;
    const pillX = Math.max(plotX + 2, Math.min(plotX + plotW - 66, connMidX - 32));

    /**
     * @param {"src" | "tgt"} rowPrefix
     * @param {ReturnType<typeof buildCenteredSyncTimelineLayout>["srcRow"]} row
     * @param {number} y
     * @param {boolean} showAmberLead
     * @param {number | null} referenceSyncT
     */
    const renderRowGroup = (rowPrefix, row, y, showAmberLead, referenceSyncT) => {
        const rectNodes = [];
        const amberNodes = [];
        const textNodes = [];
        const overlayNodes = [];

        for (const box of row.boxes) {
            const bx = timeToX(box.startT);
            const bw = Math.max(2, (box.endT - box.startT) * pxPerSec);
            let fill = "#383b42";
            let stroke = "#5a5e68";
            let sw = 1.2;
            let textFill = "#d8dce6";
            let opacity = 1;
            let strokeDasharray = undefined;

            if (box.isSynced) {
                fill = box.isActive ? "#6ac932" : "#58a12d";
                stroke = box.isActive ? "#ffffff" : "#8be04e";
                sw = box.isActive ? 2 : 1.3;
                textFill = box.isActive ? "#0b1f05" : "#ffffff";
            } else if (box.isGhost) {
                if (box.isActive) {
                    fill = "#444852";
                    stroke = "#ffffff";
                    sw = 2;
                    textFill = "#ffffff";
                    opacity = 0.92;
                } else {
                    fill = "#2a2c32";
                    stroke = "#434650";
                    sw = 1;
                    textFill = "#7c8290";
                    opacity = 0.5;
                    strokeDasharray = "3,2";
                }
            } else if (box.isActive) {
                fill = "#444852";
                stroke = "#ffffff";
                sw = 2;
                textFill = "#ffffff";
            }

            rectNodes.push(
                h("rect", {
                    key: `${rowPrefix}-r-${box.key}`,
                    x: (bx + 0.9).toFixed(1),
                    y,
                    width: Math.max(2, bw - 1.8).toFixed(1),
                    height: rowH,
                    rx: 4.5,
                    fill,
                    stroke,
                    strokeWidth: sw,
                    strokeDasharray,
                    opacity,
                }),
            );

            // Keep the phase box its normal green/grey color during amber and draw ONLY a 1.5s amber tail strip
            if (box.isAmber) {
                const tailSec = Math.min(amberLeadSeconds, box.duration);
                const tailStartX = timeToX(box.endT - tailSec);
                const tailEndX = timeToX(box.endT);
                const maxTailW = Math.max(2, bw - 4.2);
                const tailW = Math.max(3, Math.min(maxTailW, tailEndX - tailStartX));
                const tailX = bx + bw - 2.1 - tailW;
                amberNodes.push(
                    h("rect", {
                        key: `${rowPrefix}-amber-tail-${box.key}`,
                        x: tailX.toFixed(1),
                        y: y + 1.2,
                        width: tailW.toFixed(1),
                        height: rowH - 2.4,
                        rx: 2.5,
                        fill: "#e5a00d",
                        opacity: 0.95,
                        style: { pointerEvents: "none" },
                    }),
                );
            }

            const textLabel = box.isActive && box.timeRemaining !== null && bw >= 66
                ? `${box.label} · ${Math.ceil(box.timeRemaining)}s`
                : bw >= 52
                    ? `${box.label} · ${box.duration}s`
                    : bw >= 26
                        ? box.label
                        : "";
            if (textLabel) {
                textNodes.push(
                    h(
                        "text",
                        {
                            key: `${rowPrefix}-t-${box.key}`,
                            x: (bx + bw / 2).toFixed(1),
                            y: y + rowH / 2 + 4.5,
                            textAnchor: "middle",
                            fill: textFill,
                            fontSize: bw >= 52 ? "12.5" : "11",
                            fontWeight: "700",
                            opacity: box.isGhost && !box.isActive ? 0.72 : 1,
                            style: { pointerEvents: "none" },
                        },
                        textLabel,
                    ),
                );
            }
        }

        // 1.5s Amber lead-in strip right before Target's synced green phase
        if (showAmberLead && layout.amberStartT !== null && layout.amberEndT !== null) {
            const ax1 = timeToX(layout.amberStartT);
            const ax2 = timeToX(layout.amberEndT);
            const aw = Math.max(4, ax2 - ax1);
            amberNodes.push(
                h("rect", {
                    key: `${rowPrefix}-amber-lead-strip`,
                    x: (ax2 - aw - 0.6).toFixed(1),
                    y: y + 1.2,
                    width: aw.toFixed(1),
                    height: rowH - 2.4,
                    rx: 2.5,
                    fill: "#e5a00d",
                    opacity: 0.95,
                    style: { pointerEvents: "none" },
                }),
            );
        }

        // Faint dashed ghost lines for wrapped periodic occurrences (never desyncs visually on reset!)
        for (let gi = 0; gi < row.ghostPlayheads.length; gi++) {
            const gx = timeToX(row.ghostPlayheads[gi]);
            overlayNodes.push(
                h("line", {
                    key: `${rowPrefix}-ph-ghost-${gi}`,
                    x1: gx.toFixed(1),
                    y1: y - 3,
                    x2: gx.toFixed(1),
                    y2: y + rowH + 3,
                    stroke: "#ffffff",
                    strokeWidth: 1.8,
                    strokeDasharray: "4,3",
                    opacity: 0.36,
                }),
            );
        }

        // If link is active and Target is NOT synced with Source, draw a faint dashed reference line at Source's clock
        if (linkEnabled && referenceSyncT !== null && !row.playheadSynced) {
            const rx = timeToX(referenceSyncT);
            overlayNodes.push(
                h("line", {
                    key: `${rowPrefix}-ph-ref-ghost`,
                    x1: rx.toFixed(1),
                    y1: y - 3,
                    x2: rx.toFixed(1),
                    y2: y + rowH + 3,
                    stroke: "#7dd3fc",
                    strokeWidth: 1.8,
                    strokeDasharray: "3,3",
                    opacity: 0.45,
                }),
            );
        }

        // Primary live playhead:
        // - Active & synced (or source row): bright solid white
        // - Active & unsynced: translucent dashed white
        // - Paused target row: calm muted dashed white (no cyan ref line)
        // - Off-window (long cycles): compact left-edge countdown badge so the row never looks frozen
        if (row.playheadT !== null) {
            const px = timeToX(row.playheadT);
            const isPausedTarget = !linkEnabled && rowPrefix === "tgt";
            const isSyncedLine = !isPausedTarget && row.playheadSynced;
            overlayNodes.push(
                h("line", {
                    key: `${rowPrefix}-ph-line`,
                    x1: px.toFixed(1),
                    y1: y - 4,
                    x2: px.toFixed(1),
                    y2: y + rowH + 4,
                    stroke: "#ffffff",
                    strokeWidth: isSyncedLine ? 2.6 : 2.0,
                    strokeDasharray: isSyncedLine ? undefined : "4,3",
                    opacity: isSyncedLine ? 1 : isPausedTarget ? 0.55 : 0.62,
                }),
                h("polygon", {
                    key: `${rowPrefix}-ph-tri`,
                    points: `${(px - 4.2).toFixed(1)},${y - 6} ${(px + 4.2).toFixed(1)},${y - 6} ${px.toFixed(1)},${y}`,
                    fill: "#ffffff",
                    opacity: isSyncedLine ? 1 : isPausedTarget ? 0.55 : 0.62,
                }),
            );
        } else if (row.offWindowSeconds !== null) {
            const secs = Math.max(1, Math.ceil(row.offWindowSeconds));
            overlayNodes.push(
                h(
                    "g",
                    { key: `${rowPrefix}-off-window`, style: { pointerEvents: "none" } },
                    h("rect", {
                        key: `${rowPrefix}-off-window-bg`,
                        x: plotX + 4,
                        y: y + rowH / 2 - 10,
                        width: 48,
                        height: 20,
                        rx: 4,
                        fill: "#111317",
                        stroke: "#6b7280",
                        strokeWidth: 1,
                        opacity: 0.9,
                    }),
                    h(
                        "text",
                        {
                            key: `${rowPrefix}-off-window-txt`,
                            x: plotX + 28,
                            y: y + rowH / 2 + 4,
                            textAnchor: "middle",
                            fill: "#d1d5db",
                            fontSize: "10.5",
                            fontWeight: "700",
                        },
                        `◀ ${secs}s`,
                    ),
                ),
            );
        }

        return h("g", { key: `${rowPrefix}-row` }, ...rectNodes, ...amberNodes, ...textNodes, ...overlayNodes);
    };

    const tickNodes = [];
    for (const tk of layout.ticks) {
        const tx = timeToX(tk.t);
        const textAnchor = tx <= plotX + 18 ? "start" : tx >= plotX + plotW - 18 ? "end" : "middle";
        const labelX = textAnchor === "start" ? Math.max(plotX, tx) : textAnchor === "end" ? Math.min(plotX + plotW, tx) : tx;
        tickNodes.push(
            h("line", {
                key: `tk-line-${tk.t}`,
                x1: tx.toFixed(1),
                y1: 22,
                x2: tx.toFixed(1),
                y2: svgH - 4,
                stroke: tk.isZero ? "#58a12d" : "#2f323a",
                strokeWidth: tk.isZero ? 1.8 : 1,
                strokeDasharray: tk.isZero ? "4,2" : "2,3",
            }),
            h(
                "text",
                {
                    key: `tk-text-${tk.t}`,
                    x: labelX.toFixed(1),
                    y: 15,
                    textAnchor,
                    fill: tk.isZero ? "#a3e635" : "#9aa0ae",
                    fontSize: "11.5",
                    fontWeight: "700",
                },
                tk.label,
            ),
        );
    }

    const connectorGroup = h(
        "g",
        { key: "delay-connector" },
        h("line", {
            key: "conn-down-src",
            x1: zeroX.toFixed(1),
            y1: row1Y + rowH,
            x2: zeroX.toFixed(1),
            y2: connMidY,
            stroke: "#38bdf8",
            strokeWidth: 2,
            strokeDasharray: "3,2",
        }),
        layout.offsetSeconds > 0.05
            ? h("line", {
                key: "conn-across",
                x1: zeroX.toFixed(1),
                y1: connMidY,
                x2: Math.max(zeroX, tgtTrigX - 4).toFixed(1),
                y2: connMidY,
                stroke: "#38bdf8",
                strokeWidth: 2,
                markerEnd: `url(#${markerId})`,
            })
            : null,
        h("line", {
            key: "conn-down-tgt",
            x1: tgtTrigX.toFixed(1),
            y1: connMidY,
            x2: tgtTrigX.toFixed(1),
            y2: row2Y,
            stroke: "#38bdf8",
            strokeWidth: 2,
            strokeDasharray: "3,2",
        }),
        h("rect", {
            key: "conn-pill",
            x: pillX.toFixed(1),
            y: connMidY - 10,
            width: 64,
            height: 20,
            rx: 10,
            fill: "#163b4d",
            stroke: "#38bdf8",
            strokeWidth: 1.2,
        }),
        h(
            "text",
            {
                key: "conn-text",
                x: (pillX + 32).toFixed(1),
                y: connMidY + 4,
                textAnchor: "middle",
                fill: "#e0f2fe",
                fontSize: "11.5",
                fontWeight: "700",
            },
            `+${roundedOffset}s`,
        ),
    );

    return h(
        "svg",
        {
            viewBox: `0 0 ${svgW} ${svgH}`,
            className: "tmod-tl-graph-svg",
        },
        h(
            "defs",
            { key: "defs" },
            h(
                "clipPath",
                { key: "clip", id: clipId },
                h("rect", { key: "clip-rect", x: plotX, y: 20, width: plotW, height: svgH - 24 }),
            ),
            h(
                "marker",
                {
                    key: "marker",
                    id: markerId,
                    markerWidth: "8",
                    markerHeight: "8",
                    refX: "6",
                    refY: "3.5",
                    orient: "auto",
                },
                h("path", { key: "marker-path", d: "M0,0 L7,3.5 L0,7 Z", fill: "#38bdf8" }),
            ),
        ),
        h("rect", {
            key: "plot-frame",
            x: plotX,
            y: 22,
            width: plotW,
            height: svgH - 26,
            rx: 6,
            fill: "#1d1f24",
            stroke: "#363941",
            strokeWidth: 1,
        }),
        h("g", { key: "ticks" }, ...tickNodes),
        h(
            "g",
            { key: "plot-content", clipPath: `url(#${clipId})` },
            renderRowGroup("src", layout.srcRow, row1Y, false, null),
            renderRowGroup("tgt", layout.tgtRow, row2Y, true, layout.srcRow.playheadT),
            connectorGroup,
        ),
    );
};

/**
 * @typedef {{
 *   link: TrafficLightSyncLink,
 *   srcInter: TrafficityIntersectionRecord,
 *   tgtInter: TrafficityIntersectionRecord,
 *   srcLabel: string,
 *   tgtLabel: string,
 *   onChangeOffset: (nextOffset: number) => void,
 *   onToggleEnabled: () => void,
 *   onSyncNow: () => void,
 *   onRemove: () => void,
 * }} SyncTimelineCardProps
 */

/**
 * Creates the self-contained live Trigger-Centered (0s) timeline card React component.
 * Polls BOTH source and target traffic light real-time states at 150ms without re-rendering parent controls.
 * @param {TrafficityModuleMap["REACT"]["createElement"]} h
 * @param {TrafficityModuleMap["REACT"]} React
 * @param {{
 *   game: TrafficityGameFacade,
 *   scheduler: ReturnType<typeof import("./sync-scheduler.js").createSyncScheduler>,
 *   gracefulAmber: boolean,
 *   showDebugInfo: boolean,
 * }} deps
 */
export const createSyncTimelineCard = (h, React, { game, scheduler, gracefulAmber, showDebugInfo }) => {
    /** @param {SyncTimelineCardProps} props */
    const SyncTimelineCard = ({
        link,
        srcInter,
        tgtInter,
        srcLabel,
        tgtLabel,
        onChangeOffset,
        onToggleEnabled,
        onSyncNow,
        onRemove,
    }) => {
        const [, setLiveTick] = React.useState(0);
        React.useEffect(() => {
            const id = window.setInterval(() => setLiveTick((n) => n + 1), 150);
            return () => window.clearInterval(id);
        }, []);

        const srcStatus = game.getTrafficLightStatus(srcInter.id);
        const tgtStatus = game.getTrafficLightStatus(tgtInter.id);
        const pending = scheduler.getPendingForLink(link.id);
        const srcIdx = srcInter.phaseIds.indexOf(link.sourcePhaseId) + 1;
        const tgtIdx = tgtInter.phaseIds.indexOf(link.targetPhaseId) + 1;

        const layout = buildCenteredSyncTimelineLayout(srcInter, tgtInter, link, {
            srcStatus,
            tgtStatus,
            gracefulAmber,
            amberLeadSeconds: AMBER_LEAD_SECONDS,
        });

        let badgeText = `Waiting for P${srcIdx}`;
        let badgeClass = "tmod-tl-status-badge idle";
        if (!link.enabled) {
            badgeText = "Paused (Independent)";
            badgeClass = "tmod-tl-status-badge paused";
        } else if (pending) {
            if (pending.amberTriggered) {
                badgeText = `Amber Lead (${pending.remainingSec.toFixed(1)}s)`;
                badgeClass = "tmod-tl-status-badge amber";
            } else {
                badgeText = `Trigger in ${pending.remainingSec.toFixed(1)}s`;
                badgeClass = "tmod-tl-status-badge pending";
            }
        } else if (tgtStatus?.currentPhaseId === link.targetPhaseId) {
            if (tgtStatus.areAmberLightsShowing) {
                badgeText = `Target P${tgtIdx} Amber`;
                badgeClass = "tmod-tl-status-badge amber";
            } else {
                badgeText = `Target P${tgtIdx} Green (${Math.max(0, tgtStatus.timeRemainingSeconds).toFixed(1)}s)`;
                badgeClass = "tmod-tl-status-badge green";
            }
        }

        const roundedOffset = Math.round(link.offsetSeconds * 10) / 10;
        const sliderStep = showDebugInfo ? 0.5 : 1;
        const sliderValue = showDebugInfo ? roundedOffset : Math.round(roundedOffset);
        const maxSlider = Math.max(30, Math.ceil(Math.max(roundedOffset, sliderValue) / 5) * 5);

        return h(
            "div",
            { className: `tmod-tl-timeline-card${!link.enabled ? " paused" : ""}` },
            h(
                "div",
                { className: "tmod-tl-timeline-head" },
                h("span", null, `${srcLabel} (P${srcIdx}) → ${tgtLabel} (P${tgtIdx})`),
                h("span", { className: badgeClass }, badgeText),
            ),
            h(
                "div",
                { className: "tmod-tl-graph-wrap" },
                buildSyncTimelineSvg(h, {
                    layout,
                    linkId: link.id,
                    linkEnabled: link.enabled,
                    amberLeadSeconds: AMBER_LEAD_SECONDS,
                }),
            ),
            renderDelayRow(h, {
                label: `Delay: ${sliderValue}s`,
                value: sliderValue,
                min: 0,
                max: maxSlider,
                step: sliderStep,
                onChange: onChangeOffset,
                onStep: (delta) => onChangeOffset(Math.max(0, Number((sliderValue + delta).toFixed(1)))),
            }),
            h(
                "div",
                { className: "tmod-tl-sync-actions" },
                h(
                    "div",
                    { className: "tmod-tl-btn-group" },
                    h(
                        "button",
                        {
                            type: "button",
                            className: "tmod-tl-btn",
                            disabled: !link.enabled,
                            title: "Immediately align the target light right now using the current delay",
                            onClick: onSyncNow,
                        },
                        "Sync Now",
                    ),
                    h(
                        "button",
                        {
                            type: "button",
                            className: `tmod-tl-btn${link.enabled ? " tmod-tl-btn-selected" : ""}`,
                            title: link.enabled
                                ? "Click to pause syncing so the target light runs on its own independent cycle"
                                : "Click to resume automatic green-wave syncing",
                            onClick: onToggleEnabled,
                        },
                        link.enabled ? "Sync: ON" : "Sync: OFF",
                    ),
                ),
                h(
                    "button",
                    {
                        type: "button",
                        className: "tmod-tl-btn tmod-tl-btn-danger",
                        onClick: onRemove,
                    },
                    "Remove",
                ),
            ),
        );
    };

    return SyncTimelineCard;
};

/**
 * Creates a self-contained map canvas overlay controller for drawing Green-Wave sync links.
 * @param {TrafficityModsApi} mods
 * @param {TrafficityGameFacade} game
 */
export const createSyncMapOverlay = (mods, game) => {
    /** @type {HTMLCanvasElement | null} */
    let mapCanvas = null;

    const ensureMapCanvas = () => {
        if (!mapCanvas) {
            mapCanvas = document.createElement("canvas");
            mapCanvas.id = "tmod-tl-sync-map-canvas";
            Object.assign(mapCanvas.style, { position: "absolute", inset: "0", width: "100%", height: "100%", pointerEvents: "none" });
            if (typeof mods.addOverlay === "function") {
                mods.addOverlay("traffic-lights-sync-map", mapCanvas, { slot: "map" });
                return mapCanvas;
            }
        }
        if (typeof mods.addOverlay !== "function") {
            const host = document.getElementById("pixi") || document.body;
            if (!host) return null;
            if (mapCanvas.parentElement !== host) host.appendChild(mapCanvas);
        }
        return mapCanvas;
    };

    /**
     * @param {TrafficityGameState | null} gs
     * @param {TrafficityIntersectionRecord | null} editingIntersection
     * @param {TrafficLightSyncLink[]} syncLinks
     * @param {number | null} previewTargetIntersectionId
     * @param {boolean} enabled
     */
    const update = (gs, editingIntersection, syncLinks, previewTargetIntersectionId, enabled) => {
        if (!gs || !editingIntersection || !enabled) {
            if (mapCanvas) mapCanvas.style.display = "none";
            return;
        }
        const related = syncLinks.filter(
            (l) =>
                (l.sourceIntersectionId === editingIntersection.id || l.targetIntersectionId === editingIntersection.id) &&
                Boolean(gs.saveState?.intersections?.[l.sourceIntersectionId]) &&
                Boolean(gs.saveState?.intersections?.[l.targetIntersectionId]),
        );
        const previewTgt = previewTargetIntersectionId !== null && previewTargetIntersectionId !== editingIntersection.id
            ? gs.saveState?.intersections?.[previewTargetIntersectionId] || null
            : null;
        if (related.length === 0 && !previewTgt) {
            if (mapCanvas) mapCanvas.style.display = "none";
            return;
        }
        const c = ensureMapCanvas();
        const cam = c && typeof game.getCameraState === "function" ? game.getCameraState() : null;
        if (!c || !cam || !(cam.zoom > 0)) {
            if (mapCanvas) mapCanvas.style.display = "none";
            return;
        }
        drawSyncLinksCanvas(c, cam, gs, editingIntersection, related, previewTgt);
    };

    return { update };
};

/**
 * Draws directional sync link arrows on the world map canvas while editing an intersection.
 * @param {HTMLCanvasElement} canvas
 * @param {TrafficityCameraState} cam
 * @param {TrafficityGameState} gs
 * @param {TrafficityIntersectionRecord} editingIntersection
 * @param {TrafficLightSyncLink[]} relatedLinks
 * @param {TrafficityIntersectionRecord | null} previewTarget
 */
export const drawSyncLinksCanvas = (canvas, cam, gs, editingIntersection, relatedLinks, previewTarget) => {
    canvas.style.display = "block";
    const dpr = window.devicePixelRatio || 1;
    const cssW = Math.max(1, canvas.clientWidth || window.innerWidth || 1);
    const cssH = Math.max(1, canvas.clientHeight || window.innerHeight || 1);
    const targetW = Math.round(cssW * dpr);
    const targetH = Math.round(cssH * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    const laneSections = gs.saveState?.laneSections;
    for (const link of relatedLinks) {
        const src = gs.saveState?.intersections?.[link.sourceIntersectionId];
        const tgt = gs.saveState?.intersections?.[link.targetIntersectionId];
        const p1 = getIntersectionCenter(src, laneSections);
        const p2 = getIntersectionCenter(tgt, laneSections);
        if (!p1 || !p2) continue;
        const sx1 = p1.x * cam.zoom + cam.x;
        const sy1 = p1.y * cam.zoom + cam.y;
        const sx2 = p2.x * cam.zoom + cam.x;
        const sy2 = p2.y * cam.zoom + cam.y;
        const color = link.enabled ? "#6ac932" : "#9ca3af";

        ctx.strokeStyle = color;
        ctx.lineWidth = link.enabled ? 3 : 2;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(sx1, sy1);
        ctx.lineTo(sx2, sy2);
        ctx.stroke();
        ctx.setLineDash([]);

        const ang = Math.atan2(sy2 - sy1, sx2 - sx1);
        const mx = (sx1 + sx2) * 0.5;
        const my = (sy1 + sy2) * 0.5;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(sx2, sy2);
        ctx.lineTo(sx2 - Math.cos(ang - 0.4) * 14, sy2 - Math.sin(ang - 0.4) * 14);
        ctx.lineTo(sx2 - Math.cos(ang + 0.4) * 14, sy2 - Math.sin(ang + 0.4) * 14);
        ctx.closePath();
        ctx.fill();

        const srcIdx = src ? src.phaseIds.indexOf(link.sourcePhaseId) + 1 : 0;
        const tgtIdx = tgt ? tgt.phaseIds.indexOf(link.targetPhaseId) + 1 : 0;
        const label = `P${srcIdx || "?"} -> P${tgtIdx || "?"} (+${link.offsetSeconds.toFixed(1)}s)${link.enabled ? "" : " [Paused]"}`;
        ctx.font = "700 12px Lexend, system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.lineWidth = 4;
        ctx.strokeStyle = "rgba(0, 0, 0, 0.85)";
        ctx.strokeText(label, mx, my - 12);
        ctx.fillStyle = link.enabled ? "#d9f99d" : "#d1d5db";
        ctx.fillText(label, mx, my - 12);
    }

    // Draw cyan highlight ring + preview dashed arrow for the light selected/hovered in "Add Sync Link"
    if (previewTarget) {
        const p1 = getIntersectionCenter(editingIntersection, laneSections);
        const p2 = getIntersectionCenter(previewTarget, laneSections);
        if (p1 && p2) {
            const sx1 = p1.x * cam.zoom + cam.x;
            const sy1 = p1.y * cam.zoom + cam.y;
            const sx2 = p2.x * cam.zoom + cam.x;
            const sy2 = p2.y * cam.zoom + cam.y;

            ctx.strokeStyle = "#38bdf8";
            ctx.lineWidth = 3;
            ctx.setLineDash([6, 6]);
            ctx.beginPath();
            ctx.moveTo(sx1, sy1);
            ctx.lineTo(sx2, sy2);
            ctx.stroke();
            ctx.setLineDash([]);

            ctx.strokeStyle = "#38bdf8";
            ctx.lineWidth = 3.5;
            ctx.beginPath();
            ctx.arc(sx2, sy2, Math.max(18, 28 * cam.zoom), 0, Math.PI * 2);
            ctx.stroke();
        }
    }
};
