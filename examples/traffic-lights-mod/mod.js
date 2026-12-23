import { createSyncScheduler, loadSyncLinks, saveSyncLinks } from "./sync-scheduler.js";
import { createSyncMapOverlay } from "./sync-timeline.js";
import { installToolbarReplacement } from "./toolbar.js";

/** @typedef {import("./sync-scheduler.js").TrafficLightSyncLink} TrafficLightSyncLink */
/** @typedef {import("./turns.js").ModIntersectionRecord} ModIntersectionRecord */

export {
    PHASE_GROUP_GREEN_PALETTE,
    TURN_GROUP_COLORS,
    classifyTurnDirection,
    findNearestOutgoingLane,
    getPhaseTurnGreenColor,
    getTurnVisualStyle,
    isGroupGreenInPhase,
    isTurnGreenInPhase,
    normalizeAngle,
    resolvePhaseTurnColor,
    toggleGroupInPhase,
    toggleSingleTurn,
    toggleTurnInPhase,
    trimPolylineEnd,
} from "./turns.js";
export {
    createSyncScheduler,
    formatCompassDirection,
    remapSyncLinksPhaseId,
} from "./sync-scheduler.js";
export {
    buildCenteredSyncTimelineLayout,
    buildSyncTimelineSvg,
} from "./sync-timeline.js";

const MOD_ID = "traffic-lights";
const DEFAULTS = {
    enable_single_turn_coloring: true,
    enable_traffic_light_sync: true,
    hud_panel_scale: 1.25,
    graceful_amber_on_sync: true,
    show_sync_links_on_map: true,
    show_debug_info: false,
};

/**
 * @param {TrafficityModsApi} mods
 * @param {TrafficityGameFacade} game
 */
export default function setupTrafficLightsMod(mods, game) {
    const cfg = mods.getConfig(MOD_ID, DEFAULTS);
    const config = {
        enableTurnColoring: cfg.enable_single_turn_coloring !== false,
        enableSync: cfg.enable_traffic_light_sync !== false,
        panelScale: Math.max(1.0, Math.min(1.6, Number(cfg.hud_panel_scale) || DEFAULTS.hud_panel_scale)),
        gracefulAmber: cfg.graceful_amber_on_sync !== false,
        showDebugInfo: Boolean(cfg.show_debug_info),
    };
    const showSyncMapLinks = cfg.show_sync_links_on_map !== false;

    /** @type {TrafficLightSyncLink[]} */
    let syncLinks = loadSyncLinks();
    /** @type {number | null} */
    let previewTargetIntersectionId = null;
    const scheduler = createSyncScheduler({ gracefulAmber: config.gracefulAmber });

    const syncState = {
        getLinks: () => syncLinks,
        setLinks: (/** @type {TrafficLightSyncLink[]} */ next) => { syncLinks = next; },
        saveLinks: () => saveSyncLinks(syncLinks),
        scheduler,
        setPreviewTargetIntersectionId: (/** @type {number | null} */ id) => { previewTargetIntersectionId = id; },
    };

    if (typeof mods.provide === "function") {
        mods.provide("trafficLights", {
            getSyncLinks: () => syncLinks.map((l) => ({ ...l })),
            addSyncLink: (/** @type {Omit<TrafficLightSyncLink, "id">} */ link) => {
                const entry = { ...link, id: `sync-${Date.now()}-${Math.random().toString(36).slice(2, 7)}` };
                syncLinks.push(entry);
                syncState.saveLinks();
                return entry;
            },
            removeSyncLink: (/** @type {string} */ id) => {
                syncLinks = syncLinks.filter((l) => l.id !== id);
                syncState.saveLinks();
            },
        });
    }

    if (typeof document === "undefined" || typeof window === "undefined") return;
    if (!config.enableTurnColoring && !config.enableSync) return;

    let toolbarHooked = false;
    const mapOverlay = createSyncMapOverlay(mods, game);

    const tryInstallToolbar = () => {
        if (toolbarHooked || typeof game.requireModule !== "function") return toolbarHooked;
        const deps = {
            toolbarMod: game.requireModule("INTERSECTION_TOOLBAR"),
            svgMod: game.requireModule("INTERSECTION_SVG"),
            React: game.requireModule("REACT"),
            connMod: game.requireModule("INTERSECTION_CONNECTIONS"),
            gfxMod: game.requireModule("INTERSECTION_GRAPHICS"),
            pathsMod: game.requireModule("INTERSECTION_PATHS"),
            shapeMod: game.requireModule("INTERSECTION_SHAPE_SVG"),
            laneSvgMod: game.requireModule("LANE_PATH_SVG"),
            renderColors: game.requireModule("RENDER_COLORS"),
            roadConst: game.requireModule("ROAD_CONSTANTS"),
            roadConfirmMod: game.requireModule("ROAD_CONFIRM"),
            roadConstMod: game.requireModule("ROAD_CONSTRUCTION"),
            connectDirectedMod: game.requireModule("CONNECT_DIRECTED_POINTS"),
            genPathMod: game.requireModule("GENERATE_PATH_POINTS"),
        };
        toolbarHooked = installToolbarReplacement({ mods, game, config, syncState, deps });
        return toolbarHooked;
    };

    if (!tryInstallToolbar() && typeof game.on === "function") {
        game.on("ready", () => { tryInstallToolbar(); });
    }
    if (typeof game.on === "function") {
        game.on("worldLoad", () => { scheduler.reset(); });
    }

    const tick = () => {
        const gs = typeof game.getGameState === "function" ? game.getGameState() : null;
        if (gs?.saveState?.intersections && gs.saveState.intersectionMetadata) {
            const meta = gs.saveState.intersectionMetadata;
            for (const inter of Object.values(gs.saveState.intersections)) {
                if (inter && /** @type {ModIntersectionRecord} */ (inter).freeFlow) {
                    const rem = meta.getTimeRemainingInPhase?.(inter.id) ?? 0;
                    if (rem < 500 || meta.getAreAmberLightsShowing?.(inter.id)) {
                        meta.setTimeRemainingInPhase?.(inter.id, 999);
                        meta.setAreAmberLightsShowing?.(inter.id, false);
                    }
                }
            }
        }
        if (gs && config.enableSync && syncLinks.length > 0) {
            scheduler.step(
                (id) => game.getTrafficLightStatus(id),
                (id, phaseId, opts) => game.setTrafficLightPhase(id, phaseId, opts),
                syncLinks,
            );
        }
        const editing = gs && typeof game.getEditingIntersection === "function" ? game.getEditingIntersection() : null;
        mapOverlay.update(gs, editing, syncLinks, previewTargetIntersectionId, config.enableSync && showSyncMapLinks);
        window.requestAnimationFrame(tick);
    };

    window.requestAnimationFrame(tick);
}
