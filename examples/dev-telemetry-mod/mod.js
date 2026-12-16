const MOD_ID = "dev-telemetry";

const DEFAULTS = {
    show_targets: true,
    show_velocity: true,
    show_inactive_factors: false,
    decimals: 1,
    show_pollution_cells: true,
    pollution_cells_hotkey: "Alt+p",
    pollution_cell_decimals: 2,
    hide_zero_pollution_cells: true,
};

/** @type {Record<string, string>} */
const FACTOR_LABELS = {
    airQuality: "Air Quality",
    quietness: "Quietness",
    commercial: "Commercial",
    industrial: "Industrial",
    acrossMap: "Across Map",
    visitorAccess: "Visitor Access",
};

/**
 * Picks a green/amber/red accent color from a `0..1` satisfaction score.
 * @param {number} ratio
 * @returns {string}
 */
export const pickSatisfactionColor = (ratio) => {
    if (ratio >= 0.75) return "#4ade80";
    if (ratio >= 0.45) return "#facc15";
    return "#f87171";
};

/**
 * Formats a `0..1` satisfaction ratio as a percentage string.
 * @param {number} ratio
 * @param {number} decimals
 * @returns {string}
 */
export const formatPercent = (ratio, decimals = 1) => `${(ratio * 100).toFixed(decimals)}%`;

/**
 * Formats a per-second velocity (`0..1` scale) as a signed `▲`/`▼` percentage delta.
 * @param {number} velocity
 * @param {number} decimals
 * @returns {string}
 */
export const formatVelocity = (velocity, decimals = 1) => {
    const pct = velocity * 100;
    if (Math.abs(pct) < 0.05) return "0.0%/s";
    const arrow = pct > 0 ? "▲" : "▼";
    return `${arrow}${Math.abs(pct).toFixed(decimals)}%/s`;
};

/**
 * Builds structured `BuildingViewPanel` rows for a building's satisfaction breakdown.
 * @param {TrafficityBuildingSatisfactionReport | null} report
 * @param {{ show_targets?: boolean, show_velocity?: boolean, show_inactive_factors?: boolean, decimals?: number }} [cfg]
 * @returns {TrafficityBuildingViewPanelSection | null}
 */
export const buildSatisfactionSection = (report, cfg = DEFAULTS) => {
    if (!report) return null;
    const decimals = Math.max(0, Math.min(3, Number(cfg.decimals ?? DEFAULTS.decimals) || 0));
    const showTargets = cfg.show_targets !== false;
    const showVelocity = cfg.show_velocity !== false;
    const showInactive = Boolean(cfg.show_inactive_factors);

    /** @type {TrafficityBuildingViewPanelRow[]} */
    const rows = [];
    if (typeof report.overall === "number" && report.overall >= 0) {
        rows.push({
            label: "Overall",
            value: formatPercent(report.overall, decimals),
            progress: report.overall,
            color: pickSatisfactionColor(report.overall),
        });
    }

    for (const [key, factor] of Object.entries(report.factors || {})) {
        if (!factor || typeof factor.current !== "number") continue;
        if (!showInactive && factor.current < 0) continue;
        const clamped = Math.max(0, Math.min(1, factor.current));
        rows.push({
            label: FACTOR_LABELS[key] || key,
            value: factor.current < 0 ? "n/a" : formatPercent(clamped, decimals),
            ...(showTargets && factor.target >= 0 ? { target: `→${formatPercent(Math.max(0, Math.min(1, factor.target)), decimals)}` } : {}),
            ...(showVelocity && factor.current >= 0 ? { delta: formatVelocity(factor.velocity, decimals) } : {}),
            progress: factor.current < 0 ? 0 : clamped,
            color: factor.current < 0 ? "#94a3b8" : pickSatisfactionColor(clamped),
        });
    }

    if (rows.length === 0) return null;
    return {
        title: "Satisfaction Breakdown",
        rows,
    };
};

/**
 * Picks a readable text color for a cell's resultant pollution value against Trafficity's 0.20 / 0.40 cutoffs.
 * @param {number} value
 * @returns {string}
 */
export const pickPollutionCellColor = (value) => {
    if (value >= 0.4) return "#ff6b6b";
    if (value >= 0.2) return "#fbbf24";
    if (value > 0) return "#67e8f9";
    return "#94a3b8";
};

/**
 * Collects visible pollution grid cells and their screen-space centers for the current camera viewport.
 * @param {TrafficityPollutionGrid | null | undefined} grid
 * @param {{ x: number, y: number, zoom: number } | null | undefined} camera
 * @param {{ width: number, height: number }} viewport
 * @param {number} [cellSize]
 * @param {{ hideZero?: boolean, decimals?: number }} [options]
 * @returns {Array<{ cx: number, cy: number, screenX: number, screenY: number, value: number, label: string, color: string }>}
 */
export const collectVisiblePollutionCells = (grid, camera, viewport, cellSize = 80, options = {}) => {
    if (!grid?.pollutionValues || !camera || !(camera.zoom > 0) || !(cellSize > 0)) return [];
    const gw = typeof grid.getGridWidth === "function" ? grid.getGridWidth() : 0;
    const gh = typeof grid.getGridHeight === "function" ? grid.getGridHeight() : 0;
    if (!(gw > 0) || !(gh > 0)) return [];

    const hideZero = options.hideZero !== false;
    const decimals = Math.max(0, Math.min(3, Number(options.decimals ?? 2) || 0));
    const minWorldX = (0 - camera.x) / camera.zoom;
    const maxWorldX = (viewport.width - camera.x) / camera.zoom;
    const minWorldY = (0 - camera.y) / camera.zoom;
    const maxWorldY = (viewport.height - camera.y) / camera.zoom;

    const minCx = Math.max(0, Math.floor(minWorldX / cellSize));
    const maxCx = Math.min(gw - 1, Math.floor(maxWorldX / cellSize));
    const minCy = Math.max(0, Math.floor(minWorldY / cellSize));
    const maxCy = Math.min(gh - 1, Math.floor(maxWorldY / cellSize));

    /** @type {Array<{ cx: number, cy: number, screenX: number, screenY: number, value: number, label: string, color: string }>} */
    const cells = [];
    const values = grid.pollutionValues;
    for (let cy = minCy; cy <= maxCy; cy++) {
        const wy = (cy + 0.5) * cellSize;
        const screenY = wy * camera.zoom + camera.y;
        const rowOffset = cy * gw;
        for (let cx = minCx; cx <= maxCx; cx++) {
            const raw = values[rowOffset + cx];
            const val = typeof raw === "number" && Number.isFinite(raw) ? raw : 0;
            if (hideZero && val <= 0.0005) continue;
            const wx = (cx + 0.5) * cellSize;
            const screenX = wx * camera.zoom + camera.x;
            cells.push({
                cx,
                cy,
                screenX,
                screenY,
                value: val,
                label: val.toFixed(decimals),
                color: pickPollutionCellColor(val),
            });
        }
    }
    return cells;
};

/**
 * @param {TrafficityModsApi} mods
 * @param {TrafficityGameFacade} game
 */
export default function setupDevTelemetry(mods, game) {
    const cfg = mods.getConfig(MOD_ID, DEFAULTS);
    if (typeof game.addBuildingViewPanelSection === "function" && typeof game.getBuildingSatisfaction === "function") {
        game.addBuildingViewPanelSection(({ building, saveState }) => {
            const report = game.getBuildingSatisfaction(building.id, saveState);
            return buildSatisfactionSection(report, cfg);
        });
    }

    if (typeof document === "undefined" || typeof window === "undefined") {
        return;
    }

    const POLLUTION_VIEW = game.VIEWS?.POLLUTION || "pollution";
    const cellDecimals = Math.max(0, Math.min(3, Number(cfg.pollution_cell_decimals ?? DEFAULTS.pollution_cell_decimals) || 0));
    const hideZero = cfg.hide_zero_pollution_cells !== false;
    const hotkey = String(cfg.pollution_cells_hotkey || DEFAULTS.pollution_cells_hotkey).trim();

    let overlayEnabled = cfg.show_pollution_cells !== false;
    /** @type {HTMLCanvasElement | null} */
    let canvas = null;
    /** @type {number | null} */
    let rafId = null;
    let lastDrawKey = "";
    let pollutionDirty = true;

    const ensureCanvas = () => {
        if (!canvas) {
            canvas = document.createElement("canvas");
            canvas.id = "tmod-dev-telemetry-pollution-canvas";
            canvas.style.position = "absolute";
            canvas.style.inset = "0";
            canvas.style.width = "100%";
            canvas.style.height = "100%";
            canvas.style.pointerEvents = "none";
            if (typeof mods.addOverlay === "function") {
                mods.addOverlay("dev-telemetry-pollution", canvas, { slot: "map" });
                return canvas;
            }
        }
        if (typeof mods.addOverlay !== "function") {
            const host = document.getElementById("pixi") || document.body;
            if (!host) return null;
            if (canvas.parentElement !== host) {
                host.appendChild(canvas);
            }
        }
        return canvas;
    };

    const isPollutionViewActive = () => {
        const vm = typeof game.getViewMode === "function"
            ? game.getViewMode()
            : (typeof game.getGameState === "function" ? game.getGameState()?.saveState?.viewMode ?? null : null);
        return vm === POLLUTION_VIEW;
    };

    const clearCanvas = () => {
        lastDrawKey = "";
        if (!canvas) return;
        const ctx = canvas.getContext("2d");
        if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
        canvas.style.display = "none";
    };

    const drawFrame = () => {
        rafId = null;
        if (!overlayEnabled || !isPollutionViewActive()) {
            clearCanvas();
            return;
        }
        const c = ensureCanvas();
        if (!c) return;
        c.style.display = "block";
        const dpr = window.devicePixelRatio || 1;
        const cssW = Math.max(1, c.clientWidth || window.innerWidth || 1);
        const cssH = Math.max(1, c.clientHeight || window.innerHeight || 1);

        const gridSnap = typeof game.getPollutionGrid === "function" ? game.getPollutionGrid() : null;
        const gs = gridSnap ? null : (typeof game.getGameState === "function" ? game.getGameState() : null);
        const grid = gridSnap ? gridSnap.grid : gs?.saveState?.pollutionGrid;
        const camera = typeof game.getCameraState === "function" ? game.getCameraState() : null;
        const cellSize = gridSnap
            ? gridSnap.cellSize
            : (typeof game.getPollutionConfig === "function" ? game.getPollutionConfig().cellSize : 80);

        const drawKey = camera
            ? `${camera.x.toFixed(1)},${camera.y.toFixed(1)},${camera.zoom.toFixed(4)},${cssW},${cssH},${dpr},${cellSize}`
            : "nocam";
        if (!pollutionDirty && drawKey === lastDrawKey) {
            rafId = window.requestAnimationFrame(drawFrame);
            return;
        }
        lastDrawKey = drawKey;
        pollutionDirty = false;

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

        if (grid && camera && camera.zoom > 0) {
            const cellPx = cellSize * camera.zoom;
            if (cellPx >= 18) {
                const cells = collectVisiblePollutionCells(grid, camera, { width: cssW, height: cssH }, cellSize, {
                    hideZero,
                    decimals: cellDecimals,
                });
                const half = cellPx * 0.5;
                const fontSize = Math.max(9, Math.min(14, Math.floor(cellPx * 0.28)));
                ctx.font = `600 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";

                for (const cell of cells) {
                    ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
                    ctx.lineWidth = 1;
                    ctx.strokeRect(cell.screenX - half, cell.screenY - half, cellPx, cellPx);

                    ctx.strokeStyle = "rgba(10, 14, 22, 0.88)";
                    ctx.lineWidth = 3;
                    ctx.strokeText(cell.label, cell.screenX, cell.screenY);
                    ctx.fillStyle = cell.color;
                    ctx.fillText(cell.label, cell.screenX, cell.screenY);
                }
            }
        }

        rafId = window.requestAnimationFrame(drawFrame);
    };

    const syncOverlayLoop = () => {
        pollutionDirty = true;
        if (overlayEnabled && isPollutionViewActive()) {
            if (rafId === null) {
                rafId = window.requestAnimationFrame(drawFrame);
            }
        } else {
            if (rafId !== null) {
                window.cancelAnimationFrame(rafId);
                rafId = null;
            }
            clearCanvas();
        }
    };

    if (hotkey && typeof mods.bindKey === "function") {
        mods.bindKey(hotkey, () => {
            overlayEnabled = !overlayEnabled;
            syncOverlayLoop();
        });
    }
    if (typeof game.onPollutionDiffusion === "function") {
        game.onPollutionDiffusion(() => { pollutionDirty = true; });
    }
    if (typeof game.on === "function") {
        game.on("viewChange", syncOverlayLoop);
        game.on("worldLoad", syncOverlayLoop);
        game.on("ready", syncOverlayLoop);
    }
    syncOverlayLoop();
}
