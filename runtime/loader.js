(() => {
    if (window.TrafficityMods) {
        return;
    }

    const SYNTHETIC_FLAG = "__trafficityModSynthetic";
    /**
     * @typedef {{
     *   __trafficityRouterRequire?: (id: string) => unknown,
     *   __trafficityPlayUiSfx?: (name: string) => void,
     *   __trafficityUndoModule?: TrafficityUndoModule,
     *   __trafficityUndoHistory?: TrafficityUndoHistoryModule,
     *   __trafficityUndoDeps?: Record<string, unknown>,
     *   __trafficityGameState?: TrafficityGameState,
     *   __trafficitySnapModule?: TrafficitySnapModule,
     *   __trafficityMaxSnapSearchSteps?: number,
     *   __trafficitySnapSearchStride?: number,
     *   __trafficitySuppressSnapLog?: boolean,
     * }} TrafficityInternalGlobals
     */
    const g = /** @type {typeof globalThis & TrafficityInternalGlobals} */ (globalThis);
    /** @type {Array<{ combo: string, spec: { ctrl: boolean, shift: boolean, alt: boolean, meta: boolean, code: string, rawKey: string }, handler: (event: KeyboardEvent) => boolean | void, ignoreModals?: boolean }>} */
    const keyBindings = [];
    /** @type {Array<{ type: string, wrapped: EventListener, listenerOpts: boolean | AddEventListenerOptions }>} */
    const mouseBindings = [];
    /** @type {Map<string, unknown>} */
    const services = new Map();
    /** Fallback modloader version (overridden at runtime by `/api/mods` `modloaderVersion`). */
    let modloaderVersion = "1.4.7-beta";
    /** Latest Trafficity game build (`dist/error-reporting.json` `release`) verified against this loader (overridden at runtime by `/api/mods` `testedGameRelease`). */
    const TESTED_GAME_RELEASE = "trafficity@1.0.0+07f3ce4a8f";
    /** @type {{ modsDir: string, mods: TrafficityCatalogMod[], gameRelease?: string | null, modloaderVersion?: string | null, testedGameRelease?: string | null }} */
    let catalog = { modsDir: "", mods: [] };
    /** @type {{ updateAvailable?: boolean, currentVersion?: string | null, latestVersion?: string | null } | null} */
    let updateStatus = null;
    /** @type {Array<{ id: string, name?: string, currentVersion: string, latestVersion: string, downloadUrl?: string | null, modloaderVersion?: string | null }>} */
    let modUpdates = [];
    /** @type {Map<string, string>} */
    let dependencyWarnings = new Map();

    /**
     * Installs always-on passive console & crash logging to `/api/dev/console/push` (`mods/logs/latest.log`).
     */
    const installPassiveLogger = () => {
        if (typeof console === "undefined" || typeof fetch !== "function") return;
        /** @param {unknown} value @param {WeakSet<object>} seen @param {number} depth @returns {string} */
        const safeFormat = (value, seen = new WeakSet(), depth = 0) => {
            if (value === null) return "null";
            if (value === undefined) return "undefined";
            if (typeof value === "string") return value;
            if (typeof value === "number" || typeof value === "boolean" || typeof value === "bigint") return String(value);
            if (typeof value === "function") return `[Function ${value.name || "anonymous"}]`;
            if (value instanceof Error) return value.stack || `${value.name}: ${value.message}`;
            if (typeof value !== "object") return String(value);
            if (seen.has(value)) return "[Circular]";
            if (depth >= 2) return Array.isArray(value) ? `[Array(${value.length})]` : "[Object]";
            seen.add(value);
            if (ArrayBuffer.isView(value)) {
                return `[${value.constructor?.name || "TypedArray"}(${/** @type {{ length?: number }} */ (value).length ?? value.byteLength})]`;
            }
            try {
                if (Array.isArray(value)) {
                    const items = value.slice(0, 12).map((item) => safeFormat(item, seen, depth + 1));
                    if (value.length > 12) items.push(`...+${value.length - 12}`);
                    return `[${items.join(", ")}]`;
                }
                const keys = Object.keys(value).slice(0, 16);
                const pairs = keys.map((k) => `${k}: ${safeFormat(/** @type {Record<string, unknown>} */ (value)[k], seen, depth + 1)}`);
                return `{${pairs.join(", ")}}`;
            } catch {
                return "[Unserializable]";
            }
        };

        /** @type {Array<{ ts: number, level: string, text: string, crash?: boolean }>} */
        const queue = [];
        let flushing = false;
        const flush = () => {
            if (flushing || queue.length === 0) return;
            flushing = true;
            const batch = queue.splice(0, queue.length);
            fetch("/api/dev/console/push", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ passive: true, entries: batch }),
            })
                .catch(() => {
                    // ignore transient network errors
                })
                .finally(() => {
                    flushing = false;
                });
        };

        /**
         * @param {string} level
         * @param {unknown[]} args
         * @param {boolean} [crash]
         */
        const enqueue = (level, args, crash = false) => {
            const text = args.map((a) => safeFormat(a)).join(" ").slice(0, 8000);
            queue.push({ ts: Date.now(), level, text, ...(crash ? { crash: true } : {}) });
            if (queue.length > 400) queue.shift();
            if (crash || level === "error" || level === "warn") {
                flush();
            }
        };

        /** @type {Array<"log" | "info" | "warn" | "error">} */
        const levels = ["log", "info", "warn", "error"];
        for (const level of levels) {
            const orig = console[level];
            if (typeof orig !== "function" || /** @type {{ __trafficityLogged?: boolean }} */ (orig).__trafficityLogged) {
                continue;
            }
            const boundOrig = orig.bind(console);
            /** @param {unknown[]} args */
            const wrapped = (...args) => {
                boundOrig(...args);
                enqueue(level, args, false);
            };
            /** @type {{ __trafficityLogged?: boolean }} */ (wrapped).__trafficityLogged = true;
            console[level] = wrapped;
        }

        if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
            window.addEventListener("error", (ev) => {
                const detail = ev.error instanceof Error
                    ? (ev.error.stack || `${ev.error.name}: ${ev.error.message}`)
                    : `${ev.message || "Error"} (${ev.filename || ""}:${ev.lineno || 0}:${ev.colno || 0})`;
                enqueue("error", [`[Uncaught Error] ${detail}`], true);
            });
            window.addEventListener("unhandledrejection", (ev) => {
                enqueue("error", ["[Unhandled Rejection]", ev.reason], true);
            });
            const beaconFlush = () => {
                if (queue.length === 0 || typeof navigator === "undefined" || typeof navigator.sendBeacon !== "function") return;
                const batch = queue.splice(0, queue.length);
                navigator.sendBeacon(
                    "/api/dev/console/push",
                    new Blob([JSON.stringify({ passive: true, entries: batch })], { type: "application/json" }),
                );
            };
            window.addEventListener("pagehide", beaconFlush);
            window.addEventListener("beforeunload", beaconFlush);
        }

        if (typeof setInterval === "function") {
            const timer = /** @type {number | { unref?: () => void }} */ (setInterval(flush, 500));
            if (timer && typeof timer === "object" && typeof timer.unref === "function") {
                timer.unref();
            }
        }
    };
    installPassiveLogger();

    /** @param {string} code */
    const codeToKeyInfo = (code) => {
        if (/^Key([A-Z])$/.test(code)) {
            const ch = code.slice(3).toLowerCase();
            return { key: ch, keyCode: ch.toUpperCase().charCodeAt(0) };
        }
        if (/^Digit([0-9])$/.test(code)) {
            const d = code.slice(5);
            return { key: d, keyCode: d.charCodeAt(0) };
        }
        /** @type {Record<string, { key: string, keyCode: number }>} */
        const table = {
            Space: { key: " ", keyCode: 32 },
            Enter: { key: "Enter", keyCode: 13 },
            Escape: { key: "Escape", keyCode: 27 },
            Tab: { key: "Tab", keyCode: 9 },
            Backspace: { key: "Backspace", keyCode: 8 },
            ArrowUp: { key: "ArrowUp", keyCode: 38 },
            ArrowDown: { key: "ArrowDown", keyCode: 40 },
            ArrowLeft: { key: "ArrowLeft", keyCode: 37 },
            ArrowRight: { key: "ArrowRight", keyCode: 39 },
            ShiftLeft: { key: "Shift", keyCode: 16 },
            ShiftRight: { key: "Shift", keyCode: 16 },
            ControlLeft: { key: "Control", keyCode: 17 },
            ControlRight: { key: "Control", keyCode: 17 },
            AltLeft: { key: "Alt", keyCode: 18 },
            AltRight: { key: "Alt", keyCode: 18 },
        };
        if (table[code]) {
            return table[code];
        }
        if (/^F([1-9]|1[0-2])$/.test(code)) {
            return { key: code, keyCode: 111 + Number(code.slice(1)) };
        }
        return { key: code, keyCode: 0 };
    };

    /** @param {EventTarget | null} target */
    const isEditableTarget = (target) => {
        if (!target || typeof target !== "object") {
            return false;
        }
        const el = /** @type {{ tagName?: string, isContentEditable?: boolean }} */ (target);
        const tag = (el.tagName || "").toUpperCase();
        return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || Boolean(el.isContentEditable);
    };

    /** @param {string} combo */
    const parseCombo = (combo) => {
        const parts = String(combo)
            .split("+")
            .map((p) => p.trim())
            .filter(Boolean);
        const spec = { ctrl: false, shift: false, alt: false, meta: false, code: "", rawKey: "" };
        for (const part of parts) {
            const lower = part.toLowerCase();
            if (lower === "ctrl" || lower === "control") spec.ctrl = true;
            else if (lower === "shift") spec.shift = true;
            else if (lower === "alt") spec.alt = true;
            else if (lower === "meta" || lower === "cmd" || lower === "win") spec.meta = true;
            else if (part.length === 1 && /[a-z]/i.test(part)) {
                spec.code = `Key${part.toUpperCase()}`;
                spec.rawKey = part.toLowerCase();
            } else if (part.length === 1 && /[0-9]/.test(part)) {
                spec.code = `Digit${part}`;
                spec.rawKey = part;
            } else {
                spec.code = part;
                spec.rawKey = part;
            }
        }
        return spec;
    };

    /**
     * @param {KeyboardEvent} event
     * @param {{ ctrl: boolean, shift: boolean, alt: boolean, meta: boolean, code: string, rawKey: string }} spec
     */
    const matchesCombo = (event, spec) => {
        const keyMatch =
            event.code === spec.code ||
            event.key === spec.code ||
            (Boolean(spec.rawKey) && typeof event.key === "string" && event.key.toLowerCase() === spec.rawKey.toLowerCase());
        return (
            event.ctrlKey === spec.ctrl &&
            event.shiftKey === spec.shift &&
            event.altKey === spec.alt &&
            event.metaKey === spec.meta &&
            keyMatch
        );
    };

    /**
     * @param {string} toCode
     * @param {{ key: string, keyCode: number } | null} [overrideKeyInfo]
     * @param {{ ctrlKey?: boolean, shiftKey?: boolean, altKey?: boolean, metaKey?: boolean }} [modifiers]
     */
    const dispatchSyntheticKey = (toCode, overrideKeyInfo, modifiers = {}) => {
        const info = overrideKeyInfo || codeToKeyInfo(toCode);
        const cloned = /** @type {KeyboardEvent & Record<string, unknown>} */ (
            /** @type {unknown} */ (
                new KeyboardEvent("keydown", {
                    key: info.key,
                    code: toCode,
                    ctrlKey: Boolean(modifiers.ctrlKey),
                    shiftKey: Boolean(modifiers.shiftKey),
                    altKey: Boolean(modifiers.altKey),
                    metaKey: Boolean(modifiers.metaKey),
                    repeat: false,
                    bubbles: true,
                    cancelable: true,
                })
            )
        );
        if (info.keyCode) {
            try {
                Object.defineProperty(cloned, "keyCode", { get: () => info.keyCode });
                Object.defineProperty(cloned, "which", { get: () => info.keyCode });
            } catch {
                // ignore if non-configurable
            }
        }
        cloned[SYNTHETIC_FLAG] = true;
        window.dispatchEvent(cloned);
    };

    /** @param {KeyboardEvent} event */
    const onKeyEvent = (event) => {
        if (/** @type {KeyboardEvent & Record<string, unknown>} */ (/** @type {unknown} */ (event))[SYNTHETIC_FLAG]) {
            return;
        }

        if (typeof document !== "undefined" && document.getElementById("tmod-version-mismatch-notice")) {
            event.preventDefault();
            event.stopImmediatePropagation();
            return;
        }

        if (event.type === "keydown" && event.code === "F9" && !event.repeat) {
            event.preventDefault();
            event.stopImmediatePropagation();
            toggleManagerDrawer();
            return;
        }

        if (!isEditableTarget(event.target) && event.type === "keydown") {
            for (const binding of [...keyBindings]) {
                if (matchesCombo(event, binding.spec)) {
                    if (binding.ignoreModals && game.isModalOpen()) {
                        continue;
                    }
                    const result = binding.handler(event);
                    if (result !== false) {
                        event.preventDefault();
                        event.stopImmediatePropagation();
                    }
                    return;
                }
            }
        }
    };

    window.addEventListener("keydown", onKeyEvent, true);

    /** @param {Element | null} el */
    const resolveClickable = (el) => {
        if (!el) return null;
        if (el.tagName === "BUTTON") return /** @type {HTMLButtonElement} */ (el);
        return /** @type {HTMLElement | null} */ (
            (typeof el.querySelector === "function" && el.querySelector("button.game-multi-button-option, button")) || el
        );
    };

    const getToolbeltSlots = () => {
        const row = document.querySelector(".road-toolbar-buttons-row");
        if (!row || !row.children) return /** @type {HTMLButtonElement[]} */ ([]);
        /** @type {HTMLButtonElement[]} */
        const buttons = [];
        for (const child of row.children) {
            if (
                child.classList &&
                (child.classList.contains("road-toolbar-buttons-divider") ||
                    child.classList.contains("road-toolbar-compact-tools"))
            ) {
                continue;
            }
            if (child.tagName === "BUTTON") {
                buttons.push(/** @type {HTMLButtonElement} */ (child));
            } else if (typeof child.querySelectorAll === "function") {
                for (const btn of child.querySelectorAll("button.game-multi-button-option")) {
                    buttons.push(/** @type {HTMLButtonElement} */ (btn));
                }
            }
        }
        return buttons;
    };

    /** @type {Map<string, { radius: number, color?: number, alpha?: number }>} */
    const selectionRadiusRings = new Map();
    /** @type {Map<string, Array<{ textOrProvider: string | ((def: TrafficityBuildingDefinition) => string), style?: Record<string, string> }>>} */
    const buildingTooltipLines = new Map();
    /** @type {Set<(context: { building: TrafficityBuildingRecord, buildingDefinition: TrafficityBuildingDefinition | null, saveState: TrafficitySaveState, gameState: TrafficityGameState }) => string | TrafficityBuildingViewPanelSection | Array<string | TrafficityBuildingViewPanelSection> | null | undefined>} */
    const buildingViewPanelProviders = new Set();
    /** @type {Set<(pollutionGrid: TrafficityPollutionGrid, context: { saveState: TrafficitySaveState, cellSize: number, getBuildingDefinition: (type: string) => TrafficityBuildingDefinition | null, rawValues?: Float32Array | null }) => void>} */
    const pollutionDiffusionHandlers = new Set();
    /** @type {Set<Parameters<TrafficityGameFacade["onJourneyComplete"]>[0]>} */
    const journeyCompleteHandlers = new Set();
    let selectionRadiusHooked = false;
    let tooltipHooked = false;
    let buildingViewPanelHooked = false;
    let pollutionDiffusionHooked = false;
    let journeyCompleteHooked = false;

    /**
     * Creates a composable multi-mod export hook manager so multiple mods can
     * wrap the same Parcel export without clobbering each other and unsubscribe cleanly.
     * @template {(...args: never[]) => unknown} TFn
     * @param {() => Record<string, unknown> | null} resolveModule
     * @param {string} exportName
     * @returns {(wrapperFactory: (orig: TFn) => TFn) => () => void}
     */
    const createComposableExportHook = (resolveModule, exportName) => {
        /** @type {Array<(orig: TFn) => TFn>} */
        const factories = [];
        /** @type {Record<string, unknown> | null} */
        let hookedMod = null;
        /** @type {TFn | null} */
        let baseFn = null;
        /** @type {TFn | null} */
        let composedFn = null;

        const rebuildChain = () => {
            if (!baseFn) return;
            let fn = baseFn;
            for (const factory of factories) {
                const next = factory(fn);
                if (typeof next === "function") {
                    fn = next;
                }
            }
            composedFn = fn;
        };

        const ensureAttached = () => {
            const mod = resolveModule();
            if (!mod) return;
            if (hookedMod !== mod) {
                let orig;
                try {
                    orig = mod[exportName];
                } catch {
                    return;
                }
                if (typeof orig !== "function") return;
                hookedMod = mod;
                baseFn = /** @type {TFn} */ (orig);
                rebuildChain();
                overrideExport(mod, exportName, (/** @type {never[]} */ ...args) => {
                    const target = composedFn || baseFn;
                    return target ? target(...args) : undefined;
                });
            } else {
                rebuildChain();
            }
        };

        /** @param {(orig: TFn) => TFn} wrapperFactory */
        return (wrapperFactory) => {
            if (typeof wrapperFactory !== "function") return () => {};
            factories.push(wrapperFactory);
            ensureAttached();
            game.on("ready", ensureAttached);
            return () => {
                const idx = factories.indexOf(wrapperFactory);
                if (idx !== -1) {
                    factories.splice(idx, 1);
                    rebuildChain();
                }
            };
        };
    };

    const ensureSelectionRadiusHook = () => {
        if (selectionRadiusHooked) return;
        const ringMod = game.requireModule("POLLUTION_RADIUS_UI");
        if (!ringMod || typeof ringMod.setBuildingPollutionRadiusSelectionGraphic !== "function") return;
        selectionRadiusHooked = true;
        const origSetRing = ringMod.setBuildingPollutionRadiusSelectionGraphic;
        overrideExport(ringMod, "setBuildingPollutionRadiusSelectionGraphic", (/** @type {TrafficityGameState} */ gameState, /** @type {number} */ buildingId) => {
            const building = gameState?.saveState?.buildings?.[String(buildingId)];
            const cfg = building ? selectionRadiusRings.get(building.type) : null;
            if (cfg && typeof gameState?.setWorldSelectionGraphic === "function") {
                const graphic = game.createDashedCircle(
                    building.footprint.centerX,
                    building.footprint.centerY,
                    cfg.radius,
                    {
                        color: cfg.color ?? 0x00e5ff,
                        alpha: cfg.alpha ?? 0.85,
                        strokeWidth: game.getZoomAwareStrokeWidth(gameState.saveState?.cameraZoom),
                    },
                );
                if (graphic) {
                    gameState.setWorldSelectionGraphic(graphic);
                    return;
                }
            }
            origSetRing(gameState, buildingId);
        });
    };

    const ensureTooltipHook = () => {
        if (tooltipHooked) return;
        const tooltipMod = game.requireModule("BUILDING_TOOLTIP_UI");
        const jsxMod = game.requireModule("REACT_JSX");
        if (!tooltipMod || typeof tooltipMod.BuildingTypeTooltip !== "function" || !jsxMod?.jsx) return;
        tooltipHooked = true;
        const origTooltip = tooltipMod.BuildingTypeTooltip;
        overrideExport(tooltipMod, "BuildingTypeTooltip", (/** @type {{ buildingDefinition: TrafficityBuildingDefinition }} */ props) => {
            const el = /** @type {{ props?: { children?: unknown } } | null} */ (origTooltip(props));
            const bType = props?.buildingDefinition?.type;
            const entries = bType ? buildingTooltipLines.get(bType) : null;
            if (!entries || entries.length === 0 || !el?.props) return el;
            const extraLines = [];
            for (let i = 0; i < entries.length; i++) {
                const entry = entries[i];
                const text = typeof entry.textOrProvider === "function"
                    ? entry.textOrProvider(props.buildingDefinition)
                    : entry.textOrProvider;
                if (!text) continue;
                extraLines.push(
                    jsxMod.jsx("div", {
                        className: "building-type-tooltip-line",
                        style: entry.style ?? { maxWidth: "220px", whiteSpace: "normal", lineHeight: "1.3", opacity: "0.85" },
                        children: text,
                    }, `tmod-tip-${bType}-${i}`),
                );
            }
            if (extraLines.length === 0) return el;
            const prevChildren = Array.isArray(el.props.children) ? el.props.children : [el.props.children];
            return { ...el, props: { ...el.props, children: [...prevChildren, ...extraLines] } };
        });
    };

    const ensureBuildingViewPanelHook = () => {
        if (buildingViewPanelHooked) return;
        const panelMod = game.requireModule("BUILDING_VIEW_PANEL_UI");
        const jsxMod = game.requireModule("REACT_JSX");
        if (!panelMod || typeof panelMod.BuildingViewPanel !== "function" || !jsxMod?.jsx) return;
        buildingViewPanelHooked = true;
        const origPanel = panelMod.BuildingViewPanel;
        overrideExport(panelMod, "BuildingViewPanel", (/** @type {{ gameState: TrafficityGameState }} */ props) => {
            const el = /** @type {{ props?: { children?: unknown } } | null} */ (origPanel(props));
            if (!el?.props || buildingViewPanelProviders.size === 0) return el;
            const gameState = props?.gameState;
            const saveState = gameState?.saveState;
            const rawId = gameState?.uiMode?.mode === "building viewing"
                ? gameState.uiMode.buildingId
                : gameState?.worldSelection?.buildingId;
            const building = rawId !== undefined && rawId !== null ? saveState?.buildings?.[String(rawId)] : null;
            if (!building || !saveState) return el;

            const buildingDefinition = game.getBuildingDefinition(building.type);
            /** @type {TrafficityBuildingViewPanelSection[]} */
            const sections = [];
            for (const provider of buildingViewPanelProviders) {
                try {
                    const out = provider({ building, buildingDefinition, saveState, gameState });
                    if (!out) continue;
                    const items = Array.isArray(out) ? out : [out];
                    for (const item of items) {
                        if (typeof item === "string" && item) sections.push({ text: item });
                        else if (
                            item &&
                            typeof item === "object" &&
                            ((typeof item.text === "string" && item.text) || (Array.isArray(item.rows) && item.rows.length > 0))
                        ) {
                            sections.push(item);
                        }
                    }
                } catch (err) {
                    console.error("[TrafficityMods] Error in addBuildingViewPanelSection provider:", err);
                }
            }
            if (sections.length === 0) return el;

            const rootChildren = Array.isArray(el.props.children) ? [...el.props.children] : [el.props.children];
            const leftCol = /** @type {{ props?: { className?: string, children?: unknown } } | null} */ (rootChildren[0]);
            if (!leftCol?.props || leftCol.props.className !== "building-view-left") return el;
            const leftChildren = Array.isArray(leftCol.props.children) ? leftCol.props.children : [leftCol.props.children];
            const extraEls = sections.map((sec, i) => {
                if (Array.isArray(sec.rows) && sec.rows.length > 0) {
                    const children = [];
                    if (sec.title) {
                        children.push(
                            jsxMod.jsx("div", {
                                style: { fontWeight: "700", fontSize: "11px", letterSpacing: "0.04em", textTransform: "uppercase", opacity: "0.8", marginBottom: "4px" },
                                children: sec.title,
                            }, "title"),
                        );
                    }
                    for (let rIdx = 0; rIdx < sec.rows.length; rIdx++) {
                        const row = sec.rows[rIdx];
                        const barWidth = typeof row.progress === "number" ? `${Math.max(0, Math.min(1, row.progress)) * 100}%` : null;
                        const rowColor = row.color || "#38bdf8";
                        children.push(
                            jsxMod.jsx("div", {
                                style: { display: "flex", alignItems: "center", gap: "6px", fontSize: "11px", lineHeight: "1.35", marginTop: "2px", fontVariantNumeric: "tabular-nums" },
                                children: [
                                    jsxMod.jsx("span", { style: { flex: "1 1 auto", opacity: "0.88", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }, children: row.label }, "lbl"),
                                    barWidth !== null
                                        ? jsxMod.jsx("span", {
                                              style: { width: "44px", height: "5px", borderRadius: "999px", background: "rgba(255,255,255,0.12)", overflow: "hidden", flexShrink: "0" },
                                              children: jsxMod.jsx("span", {
                                                  style: { display: "block", width: barWidth, height: "100%", background: rowColor },
                                              }, "fill"),
                                          }, "bar")
                                        : null,
                                    jsxMod.jsx("span", { style: { fontWeight: "700", color: rowColor, minWidth: "40px", textAlign: "right" }, children: row.value }, "val"),
                                    row.target ? jsxMod.jsx("span", { style: { opacity: "0.68", fontSize: "10px", minWidth: "46px", textAlign: "right" }, children: row.target }, "tgt") : null,
                                    row.delta ? jsxMod.jsx("span", { style: { opacity: "0.85", fontSize: "10px", minWidth: "42px", textAlign: "right", color: rowColor }, children: row.delta }, "dlt") : null,
                                ],
                            }, `row-${rIdx}`),
                        );
                    }
                    return jsxMod.jsx("div", {
                        className: "building-view-panel-mod-section",
                        style: sec.style ?? { marginTop: "8px", paddingTop: "6px", borderTop: "1px solid rgba(255,255,255,0.12)" },
                        children,
                    }, `tmod-bvp-${building.id}-${i}`);
                }
                return jsxMod.jsx("div", {
                    className: "building-view-panel-mod-line",
                    style: sec.style ?? { marginTop: "6px", fontSize: "12px", lineHeight: "1.3", opacity: "0.9" },
                    children: sec.text,
                }, `tmod-bvp-${building.id}-${i}`);
            });
            rootChildren[0] = { ...leftCol, props: { ...leftCol.props, children: [...leftChildren, ...extraEls] } };
            const prevStyle = /** @type {Record<string, unknown> | undefined} */ (/** @type {{ style?: unknown }} */ (el.props).style);
            const nextStyle = prevStyle && typeof prevStyle.height === "number"
                ? { ...prevStyle, minHeight: prevStyle.height, height: "auto" }
                : prevStyle;
            return { ...el, props: { ...el.props, ...(nextStyle ? { style: nextStyle } : {}), children: rootChildren } };
        });
    };

    /** @type {WeakMap<TrafficityPollutionGrid, Float32Array>} */
    const rawPollutionBuffers = new WeakMap();

    /** @param {TrafficityPollutionGrid} pollutionGrid */
    const runPollutionDiffusionHandlers = (pollutionGrid) => {
        const saveState = g.__trafficityGameState?.saveState;
        if (!saveState || pollutionGrid !== saveState.pollutionGrid) return;
        const { cellSize } = game.getPollutionConfig();
        const rawValues = rawPollutionBuffers.get(pollutionGrid) || null;
        for (const handler of pollutionDiffusionHandlers) {
            handler(pollutionGrid, {
                saveState,
                cellSize,
                getBuildingDefinition: game.getBuildingDefinition,
                rawValues,
            });
        }
    };

    const ensurePollutionDiffusionHook = () => {
        if (pollutionDiffusionHooked) return;
        const difMod = game.requireModule("POLLUTION_DIFFUSION");
        if (!difMod || typeof difMod.updatePollutionDiffusion !== "function") return;
        pollutionDiffusionHooked = true;
        const origDiffuse = difMod.updatePollutionDiffusion;
        overrideExport(difMod, "updatePollutionDiffusion", (/** @type {TrafficityPollutionGrid} */ pollutionGrid) => {
            const values = pollutionGrid?.pollutionValues;
            if (values && pollutionDiffusionHandlers.size > 0) {
                const prevRaw = rawPollutionBuffers.get(pollutionGrid);
                if (prevRaw && prevRaw.length === values.length) {
                    for (let i = 0; i < values.length; i++) {
                        if (prevRaw[i] > values[i]) {
                            values[i] = prevRaw[i];
                        }
                    }
                }
            }
            origDiffuse(pollutionGrid);
            if (values) {
                let raw = rawPollutionBuffers.get(pollutionGrid);
                if (!raw || raw.length !== values.length) {
                    raw = new Float32Array(values.length);
                    rawPollutionBuffers.set(pollutionGrid, raw);
                }
                raw.set(values);
            }
            runPollutionDiffusionHandlers(pollutionGrid);
        });
    };

    /** Official map of Trafficity map-overlay view mode identifiers (`saveState.viewMode`). */
    const VIEWS = Object.freeze({
        NORMAL: "normal",
        POLLUTION: "pollution",
        CAR_NOISE: "car-noise",
        STREET_NOISE: "street-noise",
        HIGHWAY_NOISE: "highway-noise",
        TRAFFIC_JAM_NOISE: "traffic-jam-noise",
        TRAFFIC_FLOW: "traffic-flow",
        HAPPINESS: "happiness",
        AWAITING_FIRST_TRIP: "awaiting-first-trip",
    });

    /** Official map of human-readable module names to Trafficity Parcel module IDs (main thread). */
    const ROUTER_MODULES = Object.freeze({
        // Buildings
        BUILDING_DEFINITIONS: "4nkf2",
        BUILDING_DISPLAY_NAMES: "aUbb1",
        BUILDING_VEHICLE_SPECS: "fFJcz",
        BUILDING_VISITED_NEEDS: "jnB0a",
        BUILDING_SATISFACTION_WEIGHTS: "2cbpn",
        BUILDING_PLACEMENT: "6whda",
        BUILDING_DELETION: "gh1Od",
        BUILDING_GRAPHICS: "XfMqf",
        BUILDING_PREVIEW_UI: "iPOHp",
        BUILDING_TOOLTIP_UI: "eAKuV",
        BUILDING_VIEW_PANEL_UI: "aelWA",
        BUILDING_HAPPINESS: "5JbRC",
        // Roads & Snapping
        ROAD_CONSTANTS: "bTgKI",
        ROAD_SNAP: "aYVZj",
        ROAD_PLACEMENT: "hkRbw",
        ROAD_CONSTRUCTION: "h0N8S",
        ROAD_CONFIRM: "6l6Hv",
        CONSTRUCTION_OVERLAPS: "WppSZ",
        JUNCTION_PATHS: "5yd7K",
        CROSSABLE_LOCKS: "5sqN2",
        CAR_CONSTANTS: "23yKB",
        KEEP_CLEAR_CLASSIFY: "iJKGE",
        ROUNDABOUT_PLACEMENT: "8lnVn",
        // Traffic Lights & Intersections
        INTERSECTION_METADATA: "5TAGW",
        TRAFFIC_LIGHT_HELPERS: "dcoVe",
        INTERSECTION_CONNECTIONS: "cC9cU",
        INTERSECTION_GRAPHICS: "gm1Xv",
        INTERSECTION_PATHS: "hC3Yz",
        INTERSECTION_TOOLBAR: "6zlnf",
        INTERSECTION_SVG: "cJPTI",
        INTERSECTION_SHAPE_SVG: "1V65Q",
        LANE_PATH_SVG: "3Pn9L",
        CONNECT_DIRECTED_POINTS: "7HeVp",
        GENERATE_PATH_POINTS: "881G1",
        // Environment & Progression
        POLLUTION_FROM_BUILDINGS: "5x7Vi",
        POLLUTION_GRID: "d9GJQ",
        POLLUTION_DIFFUSION: "gs8fX",
        POLLUTION_RADIUS_UI: "eqevD",
        POLLUTION_OVERLAY_CONFIG: "7VBKL",
        LEVEL_PROGRESSION: "aigC5",
        SCENARIOS: "a3oY4",
        DIFFICULTY_MODES: "9colC",
        // Camera, Audio, Graphics & UI Frameworks
        CAMERA: "cghJ1",
        UI_SFX: "lVhdV",
        SOUND_LIBRARY: "8thuK",
        MUSIC_CONTROLLER: "1JlYf",
        I18N: "9nNmt",
        PIXI_CONTAINER: "eicwU",
        PIXI_GRAPHICS: "3cebA",
        PIXI_SPRITE: "4rhnu",
        PIXI_TEXTURE: "bLlTJ",
        PIXI_CANVAS_SOURCE: "8xl7d",
        REACT: "acw62",
        REACT_JSX: "ayMG0",
        RENDER_COLORS: "CRTJF",
        THEME: "dD8nW",
        DIFFICULTY: "9colC",
        JOURNEY_TRACE_HISTORY: "dDz4x",
        JOURNEY_METRICS: "dARG3",
        JOURNEY_CONSTANTS: "9M4sb",
    });

    /** Official map of Trafficity CSS custom properties (`:root` / `html.dark-mode`). */
    const CSS_VARS = Object.freeze({
        FONT_FAMILY: "--font-family",
        TEXT_COLOR: "--ui-text-color",
        FROST_BG: "--ui-frost-bg",
        FROST_BG_STRONG: "--ui-frost-bg-strong",
        TOOLTIP_BG: "--ui-tooltip-bg",
        CHROME_BORDER: "--ui-chrome-border",
        CHROME_SHADOW: "--ui-chrome-shadow",
        DIALOG_SHADOW: "--ui-dialog-shadow",
        BORDER_GRAY: "--border-gray",
        HOVER_BG: "--hover-background",
        SELECTED_FILL: "--selected-fill",
        SELECTED_OUTLINE: "--selected-outline",
        SELECTED_ACCENT: "--selected-accent",
        BLOCKED_COLOR: "--ui-blocked-color",
        MULTI_BUTTON_BG: "--ui-multi-button-bg",
        MULTI_BUTTON_DIVIDER: "--ui-multi-button-divider",
        MULTI_BUTTON_HOVER: "--ui-multi-button-hover",
        WORLD_BG: "--world-loading-bg",
    });

    /** Official map of reusable native Trafficity UI shell and control CSS classes. */
    const UI_CLASSES = Object.freeze({
        CHROME_SHELL: "top-pack-progress-inner top-chrome-control-shell road-toolbar-chrome",
        INTERSECTION_WINDOW: "top-pack-progress-inner top-chrome-control-shell road-toolbar-chrome intersection-editing-window",
        INTERSECTION_DIVIDER: "intersection-editing-divider",
        PHASE_CARD: "phase-display",
        PHASE_CONTAINER: "phase-display-container",
        PHASE_CONTROL_BTN: "phase-control-button",
        DURATION_ARROW_BTN: "duration-arrow-button",
        MULTI_BUTTON: "game-multi-button",
        MULTI_BUTTON_OPTION: "game-multi-button-option",
    });

    /** Official map of human-readable HUD/UI container slot names to Trafficity DOM selectors. */
    const UI_CONTAINERS = Object.freeze({
        "top-right": ".top-right-controls",
        "top-left": ".top-left-overlays-control",
        "top-center": ".top-pack-progress-center-stack",
        "toolbar": ".toolbar-container",
        "pill-dock": "#tmod-pill-dock",
        "map": "#pixi",
    });

    /** Official map of Trafficity Parcel module IDs inside simulation Web Workers. */
    const WORKER_MODULES = Object.freeze({
        BOOT: "fHJ87",
        BUILDING_DEFINITIONS: "aS4Aq",
        BUILDING_VISITED_NEEDS: "6hect",
        BUILDING_VEHICLE_SPECS: "3baQI",
    });

    const hookRoadSnapImpl = createComposableExportHook(
        () => g.__trafficitySnapModule || game.requireModule("ROAD_SNAP"),
        "getNearestLaneCreationPoint",
    );
    const hookRoundaboutPlacementImpl = createComposableExportHook(
        () => game.requireModule("ROUNDABOUT_PLACEMENT"),
        "getPlaceRoundaboutResultForSize",
    );
    const hookRoadPlacementImpl = createComposableExportHook(
        () => game.requireModule("ROAD_PLACEMENT"),
        "getRoadConstructionActionWithPlacement",
    );
    const hookUndoImpl = createComposableExportHook(
        () => /** @type {Record<string, unknown> | null} */ (/** @type {unknown} */ (g.__trafficityUndoModule || null)),
        "undoLastAction",
    );
    /** @type {Map<string, (wrapperFactory: (orig: (...args: unknown[]) => unknown) => ((...args: unknown[]) => unknown)) => () => void>} */
    const moduleExportHooks = new Map();

    /** @type {TrafficityGameFacade} */
    const game = {
        MODULES: ROUTER_MODULES,
        UI_CONTAINERS,
        VIEWS,
        CSS_VARS,
        UI_CLASSES,
        getThemeTokens: () => {
            /** @type {Record<string, string>} */
            const out = {};
            const style = typeof document !== "undefined" && typeof getComputedStyle === "function" && document.documentElement
                ? getComputedStyle(document.documentElement)
                : null;
            for (const [key, cssVar] of Object.entries(CSS_VARS)) {
                out[key] = style ? style.getPropertyValue(cssVar).trim() : "";
            }
            return out;
        },
        getUiContainer: (slot) => {
            if (typeof document === "undefined" || typeof document.querySelector !== "function") return null;
            if (typeof slot !== "string" || !slot.trim()) return null;
            const key = slot.trim();
            const selector = /** @type {Record<string, string>} */ (UI_CONTAINERS)[key] || key;
            try {
                return /** @type {HTMLElement | null} */ (document.querySelector(selector));
            } catch {
                return null;
            }
        },
        getViewMode: () => {
            const vm = g.__trafficityGameState?.saveState?.viewMode;
            return typeof vm === "string" ? vm : null;
        },
        getEditingIntersection: () => {
            const gs = g.__trafficityGameState;
            if (!gs || gs.uiMode?.mode !== "intersection editing") return null;
            const id = gs.uiMode.intersectionId;
            return (typeof id === "number" && gs.saveState?.intersections?.[id]) || null;
        },
        getTrafficLightStatus: (intersectionId) => {
            const ss = g.__trafficityGameState?.saveState;
            const intersection = ss?.intersections?.[intersectionId];
            const meta = ss?.intersectionMetadata;
            if (!intersection || !meta) return null;
            const currentPhaseId = meta.getCurrentPhaseId(intersection.id);
            const phaseIds = Array.isArray(intersection.phaseIds) ? intersection.phaseIds : [];
            const curIdx = phaseIds.indexOf(currentPhaseId);
            const nextPhaseId = phaseIds.length > 0 ? phaseIds[(Math.max(0, curIdx) + 1) % phaseIds.length] : currentPhaseId;
            const areAmberLightsShowing = Boolean(meta.getAreAmberLightsShowing(intersection.id));
            const timeRemainingSeconds = meta.getTimeRemainingInPhase(intersection.id);
            const helpers = game.requireModule("TRAFFIC_LIGHT_HELPERS");
            /** @type {Record<number, "green" | "amber" | "red">} */
            const laneStates = {};
            const roadEnds = Array.isArray(intersection.roadEnds) ? intersection.roadEnds : [];
            for (const re of roadEnds) {
                for (const le of re.laneEnds || []) {
                    if (le.lanePointLocator?.pointIndex > 0) {
                        const lid = le.lanePointLocator.laneSectionId;
                        const isAmber = helpers && typeof helpers.shouldLaneShowAmber === "function"
                            ? Boolean(helpers.shouldLaneShowAmber(intersection, lid, meta))
                            : false;
                        const isGreen = helpers && typeof helpers.canSourceLaneProceedThroughIntersection === "function"
                            ? Boolean(helpers.canSourceLaneProceedThroughIntersection(intersection, lid, meta))
                            : Boolean(intersection.phases?.[currentPhaseId]?.laneEndsWithGreenLight?.includes(lid) && !isAmber);
                        laneStates[lid] = isAmber ? "amber" : isGreen ? "green" : "red";
                    }
                }
            }
            const carsPassedThrough = meta.carsPassedThrough?.[intersection.id] ?? 0;
            return {
                intersectionId: intersection.id,
                currentPhaseId,
                nextPhaseId,
                timeRemainingSeconds,
                areAmberLightsShowing,
                laneStates,
                carsPassedThrough,
            };
        },
        setTrafficLightPhase: (intersectionId, phaseId, options = {}) => {
            const gs = g.__trafficityGameState;
            const ss = gs?.saveState;
            const intersection = ss?.intersections?.[intersectionId];
            const meta = ss?.intersectionMetadata;
            const phase = intersection?.phases?.[phaseId];
            if (!gs || !intersection || !meta || !phase) return false;
            const amberOnly = Boolean(options.amberOnly);
            if (amberOnly) {
                meta.setAreAmberLightsShowing(intersection.id, true);
                meta.setTimeRemainingInPhase(intersection.id, typeof options.durationSeconds === "number" ? options.durationSeconds : 1.5);
            } else {
                meta.setCurrentPhaseId(intersection.id, phaseId);
                meta.setTimeRemainingInPhase(
                    intersection.id,
                    typeof options.durationSeconds === "number" ? options.durationSeconds : phase.durationSeconds,
                );
                meta.setAreAmberLightsShowing(intersection.id, false);
            }
            const gfxMod = game.requireModule("INTERSECTION_GRAPHICS");
            if (gfxMod && typeof gfxMod.updateIntersectionTrafficLightCircles === "function") {
                gfxMod.updateIntersectionTrafficLightCircles(gs, intersection);
            }
            return true;
        },
        refreshTrafficLightCircles: (intersectionId) => {
            const gs = g.__trafficityGameState;
            const intersection = gs?.saveState?.intersections?.[intersectionId];
            if (!gs || !intersection) return false;
            const gfxMod = game.requireModule("INTERSECTION_GRAPHICS");
            if (gfxMod && typeof gfxMod.updateIntersectionTrafficLightCircles === "function") {
                gfxMod.updateIntersectionTrafficLightCircles(gs, intersection);
                return true;
            }
            return false;
        },
        allocateIntersectionPhaseId: () => {
            const gs = g.__trafficityGameState;
            const id = gs?.saveState?.allocateIntersectionPhaseId?.();
            return typeof id === "number" ? id : null;
        },
        syncIntersectionWorld: (intersectionId) => {
            const gs = g.__trafficityGameState;
            const ss = gs?.saveState;
            const intersection = ss?.intersections?.[intersectionId];
            if (!gs || !ss || !intersection) return false;
            const pathsMod = game.requireModule("INTERSECTION_PATHS");
            if (pathsMod && typeof pathsMod.updateIntersectionConnectionPaths === "function") {
                pathsMod.updateIntersectionConnectionPaths(ss.laneSections, intersection, gs);
            }
            game.refreshTrafficLightCircles(intersectionId);
            if (typeof ss.updateWorldState === "function") {
                ss.updateWorldState(ss.laneSections, ss.junctions, ss.intersections);
            }
            return true;
        },
        on: /** @type {TrafficityGameFacade["on"]} */ (() => () => {}),
        requireRouterModule: /** @type {TrafficityGameFacade["requireRouterModule"]} */ ((/** @type {string} */ id) => {
            try {
                return typeof g.__trafficityRouterRequire === "function"
                    ? g.__trafficityRouterRequire(id)
                    : null;
            } catch {
                return null;
            }
        }),
        requireModule: (/** @type {string} */ nameOrId) => {
            const resolved = /** @type {Record<string, string>} */ (ROUTER_MODULES)[nameOrId] || nameOrId;
            return game.requireRouterModule(resolved);
        },
        pressButton: (target) => {
            const el = document.querySelector(`[data-tutorial-target="${target}"]`);
            const btn = resolveClickable(el);
            if (btn && typeof btn.click === "function") {
                btn.click();
                return true;
            }
            return false;
        },
        isButtonSelected: (target) => {
            const el = document.querySelector(`[data-tutorial-target="${target}"]`);
            const btn = resolveClickable(el);
            return Boolean(btn && btn.classList && btn.classList.contains("game-multi-button-option-selected"));
        },
        getToolbeltSlots,
        selectToolbeltSlot: (index) => {
            const slots = getToolbeltSlots();
            if (slots[index] && typeof slots[index].click === "function") {
                slots[index].click();
                return true;
            }
            return false;
        },
        cycleToolbeltSlot: (delta) => {
            const slots = getToolbeltSlots();
            if (slots.length === 0) return false;
            /** @param {HTMLButtonElement | null | undefined} btn */
            const isSlotAvailable = (btn) => {
                if (!btn || btn.disabled) return false;
                const host = typeof btn.closest === "function" ? btn.closest(".game-multi-button") : null;
                if (host && host.classList && host.classList.contains("building-toolbar-button--exhausted")) {
                    return false;
                }
                if (btn.classList && btn.classList.contains("building-toolbar-button--exhausted")) {
                    return false;
                }
                return true;
            };
            const currentIdx = slots.findIndex(
                (btn) => btn.classList && btn.classList.contains("game-multi-button-option-selected"),
            );
            const step = delta >= 0 ? 1 : -1;
            let idx = currentIdx === -1 ? (step > 0 ? -1 : 0) : currentIdx;
            for (let tries = 0; tries < slots.length; tries++) {
                idx = (idx + step + slots.length) % slots.length;
                if (isSlotAvailable(slots[idx]) && typeof slots[idx].click === "function") {
                    slots[idx].click();
                    return true;
                }
            }
            return false;
        },
        getCursorMode: () => {
            const gs = g.__trafficityGameState;
            return gs && gs.cursorMode ? gs.cursorMode.mode : null;
        },
        getCursorState: () => {
            const gs = g.__trafficityGameState;
            return gs && gs.cursorMode ? gs.cursorMode : null;
        },
        isIdle: () => {
            const gs = g.__trafficityGameState;
            if (gs && gs.cursorMode) {
                return gs.cursorMode.mode === "default";
            }
            return !document.querySelector(".road-toolbar-buttons-row .game-multi-button-option-selected");
        },
        sendSyntheticMouse: (type, init = {}) => {
            const target = document.querySelector("#pixi canvas") || document.body || window;
            const ev = /** @type {MouseEvent & Record<string, unknown>} */ (
                /** @type {unknown} */ (
                    new MouseEvent(type, {
                        bubbles: true,
                        cancelable: true,
                        view: window,
                        ...init,
                    })
                )
            );
            ev[SYNTHETIC_FLAG] = true;
            target.dispatchEvent(ev);
        },
        sendSyntheticWheel: (init = {}) => {
            const target = document.querySelector("#pixi canvas") || document.body || window;
            const ev = /** @type {WheelEvent & Record<string, unknown>} */ (
                /** @type {unknown} */ (
                    new WheelEvent("wheel", {
                        bubbles: true,
                        cancelable: true,
                        view: window,
                        ...init,
                    })
                )
            );
            ev[SYNTHETIC_FLAG] = true;
            target.dispatchEvent(ev);
        },
        watchToolbelt: (callback) => {
            if (typeof callback !== "function") return () => {};
            let rafPending = false;
            const run = () => {
                callback(getToolbeltSlots());
            };
            const schedule = () => {
                if (rafPending) return;
                rafPending = true;
                requestAnimationFrame(() => {
                    rafPending = false;
                    run();
                });
            };
            const start = () => {
                run();
                const observer = new MutationObserver(schedule);
                observer.observe(document.body, { childList: true, subtree: true });
                return () => observer.disconnect();
            };
            if (document.body) {
                return start();
            }
            let stopFn = () => {};
            window.addEventListener(
                "DOMContentLoaded",
                () => {
                    stopFn = start();
                },
                { once: true },
            );
            return () => stopFn();
        },
        addSlotBadge: (slotBtn, label) => {
            if (!slotBtn) return;
            const host = /** @type {HTMLElement} */ (
                (typeof slotBtn.closest === "function" && slotBtn.closest(".game-multi-button")) || slotBtn
            );
            if (typeof getComputedStyle === "function" && getComputedStyle(host).position === "static") {
                host.style.position = "relative";
            }
            let badge = host.querySelector(":scope > .tmod-slot-badge");
            if (!badge) {
                badge = document.createElement("span");
                badge.className = "tmod-slot-badge";
                host.appendChild(badge);
            }
            if (badge.textContent !== String(label)) {
                badge.textContent = String(label);
            }
        },
        addButtonHint: (target, label) => {
            const el = /** @type {HTMLElement | null} */ (document.querySelector(`[data-tutorial-target="${target}"]`));
            if (!el) return;
            if (typeof getComputedStyle === "function" && getComputedStyle(el).position === "static") {
                el.style.position = "relative";
            }
            let hint = el.querySelector(":scope > .tmod-hint-badge");
            if (!hint) {
                hint = document.createElement("span");
                hint.className = "tmod-hint-badge";
                el.appendChild(hint);
            }
            if (hint.textContent !== String(label)) {
                hint.textContent = String(label);
            }
        },
        playSfx: (name) => {
            if (typeof g.__trafficityPlayUiSfx === "function") {
                g.__trafficityPlayUiSfx(name);
                return true;
            }
            const sfxMod = game.requireModule("UI_SFX");
            if (sfxMod && typeof sfxMod.playUiSfx === "function") {
                sfxMod.playUiSfx(name);
                return true;
            }
            return false;
        },
        setSpeed: (mode) => {
            if (mode === "pause" || mode === "stop") {
                dispatchSyntheticKey("Space", { key: " ", keyCode: 32 });
            } else if (mode === "normal") {
                dispatchSyntheticKey("Digit1", { key: "1", keyCode: 49 });
            } else if (mode === "fast") {
                dispatchSyntheticKey("Digit2", { key: "2", keyCode: 50 });
            }
        },
        undo: () => {
            dispatchSyntheticKey("KeyZ", { key: "z", keyCode: 90 }, { ctrlKey: true });
        },
        cancel: () => {
            dispatchSyntheticKey("Escape", { key: "Escape", keyCode: 27 });
        },
        getUndoApi: () => ({
            undoModule: g.__trafficityUndoModule || null,
            undoHistory: g.__trafficityUndoHistory || null,
            gameState: g.__trafficityGameState || null,
            undoDeps: g.__trafficityUndoDeps || null,
        }),
        getSnapApi: () => ({
            snapModule: g.__trafficitySnapModule || game.requireModule("ROAD_SNAP") || null,
        }),
        configureSnapSearch: ({ maxSteps, stride, suppressLog } = {}) => {
            if (typeof maxSteps === "number") g.__trafficityMaxSnapSearchSteps = maxSteps;
            if (typeof stride === "number") g.__trafficitySnapSearchStride = stride;
            if (typeof suppressLog === "boolean") g.__trafficitySuppressSnapLog = suppressLog;
            return {
                maxSteps: g.__trafficityMaxSnapSearchSteps ?? 30,
                stride: g.__trafficitySnapSearchStride ?? 1,
                suppressLog: Boolean(g.__trafficitySuppressSnapLog),
            };
        },
        getCameraState: () => {
            const gameState = g.__trafficityGameState;
            if (!gameState || !gameState.mapContainer || !gameState.saveState) return null;
            return {
                x: gameState.mapContainer.position.x,
                y: gameState.mapContainer.position.y,
                zoom: gameState.saveState.cameraZoom,
                width: gameState.renderer?.screen?.width || window.innerWidth,
                height: gameState.renderer?.screen?.height || window.innerHeight,
            };
        },
        worldToScreen: (worldX, worldY) => {
            const camera = game.getCameraState();
            if (!camera || !camera.zoom) return null;
            return {
                x: worldX * camera.zoom + camera.x,
                y: worldY * camera.zoom + camera.y,
            };
        },
        screenToWorld: (screenX, screenY) => {
            const camera = game.getCameraState();
            if (!camera || !camera.zoom) return null;
            return {
                x: (screenX - camera.x) / camera.zoom,
                y: (screenY - camera.y) / camera.zoom,
            };
        },
        getConstants: () => {
            const constantsModule = game.requireModule("ROAD_CONSTANTS");
            return {
                laneWidth: constantsModule && typeof constantsModule.LANE_WIDTH === "number" ? constantsModule.LANE_WIDTH : 20,
                lanePointSpacing:
                    constantsModule && typeof constantsModule.LANE_POINT_SPACING === "number"
                        ? constantsModule.LANE_POINT_SPACING
                        : 3,
            };
        },
        getZoomAwareStrokeWidth: (zoom) => {
            const z = typeof zoom === "number" ? zoom : (g.__trafficityGameState?.saveState?.cameraZoom ?? 1);
            const camMod = game.requireModule("CAMERA");
            return camMod && typeof camMod.getZoomAwareStrokeWidth === "function"
                ? camMod.getZoomAwareStrokeWidth(z)
                : 2;
        },
        createDashedCircle: (cx, cy, radius, options = {}) => {
            const gfxMod = game.requireModule("PIXI_GRAPHICS");
            if (!gfxMod?.Graphics) return null;
            const gObj = new gfxMod.Graphics();
            const dashLen = options.dashLength ?? 28;
            const gapLen = options.gapLength ?? 18;
            const circumference = 2 * Math.PI * radius;
            let dist = 0;
            let draw = true;
            while (dist < circumference) {
                const next = Math.min(dist + (draw ? dashLen : gapLen), circumference);
                if (draw) {
                    const a0 = dist / radius;
                    const a1 = next / radius;
                    const steps = Math.max(2, Math.ceil(((a1 - a0) * radius) / 6));
                    for (let i = 0; i <= steps; i++) {
                        const a = a0 + (i / steps) * (a1 - a0);
                        const x = cx + Math.cos(a) * radius;
                        const y = cy + Math.sin(a) * radius;
                        if (i === 0) gObj.moveTo(x, y);
                        else gObj.lineTo(x, y);
                    }
                }
                dist = next;
                draw = !draw;
            }
            const strokeWidth = options.strokeWidth ?? game.getZoomAwareStrokeWidth();
            gObj.stroke({ width: strokeWidth, color: options.color ?? 0x00e5ff, alpha: options.alpha ?? 0.85 });
            return gObj;
        },
        getBuildingDefinition: (type) => {
            const defsMod = game.requireModule("BUILDING_DEFINITIONS");
            if (!defsMod || typeof defsMod.getBuildingDefinition !== "function") return null;
            try {
                return defsMod.getBuildingDefinition(type);
            } catch {
                return null;
            }
        },
        getPollutionConfig: () => {
            const gridMod = game.requireModule("POLLUTION_GRID");
            const cfgMod = game.requireModule("POLLUTION_OVERLAY_CONFIG");
            const renderCfg = /** @type {{ derivedStartCutoff?: number, derivedFullCutoff?: number, maxOpacity?: number } | undefined} */ (
                cfgMod?.pollutionOverlayRenderConfig
            );
            return {
                cellSize: gridMod && typeof gridMod.POLLUTION_CELL_SIZE === "number" ? gridMod.POLLUTION_CELL_SIZE : 40,
                startCutoff: typeof renderCfg?.derivedStartCutoff === "number" ? renderCfg.derivedStartCutoff : 0.2,
                fullCutoff: typeof renderCfg?.derivedFullCutoff === "number" ? renderCfg.derivedFullCutoff : 0.4,
                maxOpacity: typeof renderCfg?.maxOpacity === "number" ? renderCfg.maxOpacity : 0.7,
            };
        },
        getPollutionGrid: () => {
            const grid = g.__trafficityGameState?.saveState?.pollutionGrid;
            if (!grid || !grid.pollutionValues) return null;
            const width = typeof grid.getGridWidth === "function" ? grid.getGridWidth() : 0;
            const height = typeof grid.getGridHeight === "function" ? grid.getGridHeight() : 0;
            return {
                grid,
                values: grid.pollutionValues,
                width,
                height,
                cellSize: game.getPollutionConfig().cellSize,
            };
        },
        isPaused: () => Boolean(
            /** @type {{ pauseStateBuffer?: Int32Array } | undefined} */ (g.__trafficityGameState?.saveState)?.pauseStateBuffer?.[0] === 1,
        ),
        isModalOpen: () => Boolean(g.__trafficityGameState?.isModalDialogOpen),
        isUiTarget: (target) => {
            const el = /** @type {Element | null} */ (target);
            if (!el || typeof el.closest !== "function") return false;
            return Boolean(
                el.closest(
                    '.toolbar-container, #trafficity-mod-manager-root, [id^="tmod-overlay-"], .ui-wheel-scroll, .intersection-editing-window, .intersection-editing-panel, button, input, textarea, select',
                ),
            );
        },
        setSelectionRadiusRing: (buildingType, options) => {
            if (!buildingType || !options || !(options.radius > 0)) return;
            selectionRadiusRings.set(buildingType, { ...options });
            game.on("ready", ensureSelectionRadiusHook);
        },
        addBuildingTooltipLine: (buildingType, textOrProvider, style) => {
            if (!buildingType || !textOrProvider) return;
            const existing = buildingTooltipLines.get(buildingType) || [];
            existing.push({ textOrProvider, style });
            buildingTooltipLines.set(buildingType, existing);
            game.on("ready", ensureTooltipHook);
        },
        addBuildingViewPanelSection: (provider) => {
            if (typeof provider !== "function") return () => {};
            buildingViewPanelProviders.add(provider);
            game.on("ready", ensureBuildingViewPanelHook);
            return () => buildingViewPanelProviders.delete(provider);
        },
        getBuildingSatisfaction: (buildingId, saveState) => {
            const ss = saveState || g.__trafficityGameState?.saveState;
            const b = ss?.buildings?.[String(buildingId)];
            const meta = /** @type {Record<string, unknown> | undefined} */ (
                /** @type {Record<string, unknown> | undefined} */ (ss)?.buildingHappinessMetadata
            );
            if (!b || !meta) return null;
            const satMod = game.requireModule("BUILDING_HAPPINESS");
            let overall = null;
            if (satMod && typeof satMod.getOverallHappinessForBuilding === "function") {
                try {
                    overall = satMod.getOverallHappinessForBuilding(meta, buildingId, b.type);
                } catch {
                    overall = null;
                }
            }
            /** @type {Record<string, TrafficityHappinessFactor>} */
            const factors = {};
            const factorGetters = [
                ["airQuality", "getHappinessAirQuality"],
                ["quietness", "getHappinessQuietness"],
                ["commercial", "getHappinessCommercial"],
                ["industrial", "getHappinessIndustrial"],
                ["acrossMap", "getHappinessAcrossMap"],
                ["visitorAccess", "getHappinessVisitorAccess"],
            ];
            for (const [key, method] of factorGetters) {
                const fn = meta[method];
                if (typeof fn !== "function") continue;
                try {
                    const reading = /** @type {{ currentValue?: number, targetValue?: number, velocity?: number } | null} */ (
                        fn.call(meta, buildingId)
                    );
                    if (reading && typeof reading.currentValue === "number") {
                        factors[key] = {
                            current: reading.currentValue,
                            target: typeof reading.targetValue === "number" ? reading.targetValue : reading.currentValue,
                            velocity: typeof reading.velocity === "number" ? reading.velocity : 0,
                        };
                    }
                } catch {
                    // ignore unavailable factor
                }
            }
            return { overall, factors };
        },
        createGraphics: () => {
            const gfxMod = game.requireModule("PIXI_GRAPHICS");
            return gfxMod?.Graphics ? new gfxMod.Graphics() : null;
        },
        createGridOverlaySprite: (gridWidth, gridHeight, cellSize) => {
            const spriteMod = /** @type {{ Sprite?: { from?: (src: HTMLCanvasElement) => TrafficityPixiContainer & { destroyed?: boolean, x: number, y: number, width: number, height: number, texture?: { source?: { scaleMode?: string, update?: () => void } } } } } | null} */ (
                game.requireModule("PIXI_SPRITE")
            );
            if (!spriteMod?.Sprite?.from || !(gridWidth > 0) || !(gridHeight > 0) || !(cellSize > 0)) return null;
            const canvas = document.createElement("canvas");
            canvas.width = gridWidth;
            canvas.height = gridHeight;
            const context = canvas.getContext("2d");
            if (!context) return null;
            const imageData = context.createImageData(gridWidth, gridHeight);
            const sprite = spriteMod.Sprite.from(canvas);
            if (sprite?.texture?.source) {
                sprite.texture.source.scaleMode = "linear";
            }
            sprite.x = 0;
            sprite.y = 0;
            sprite.width = gridWidth * cellSize;
            sprite.height = gridHeight * cellSize;
            return {
                canvas,
                context,
                imageData,
                sprite,
                update: () => {
                    context.putImageData(imageData, 0, 0);
                    sprite?.texture?.source?.update?.();
                },
            };
        },
        getGameState: () => g.__trafficityGameState || null,
        isDarkMode: () => {
            if (typeof document !== "undefined" && document.documentElement?.classList?.contains("dark-mode")) {
                return true;
            }
            const themeMod = /** @type {{ getIsDarkMode?: () => boolean } | null} */ (game.requireModule("THEME"));
            return Boolean(themeMod && typeof themeMod.getIsDarkMode === "function" && themeMod.getIsDarkMode());
        },
        onThemeChange: (handler) => {
            if (typeof handler !== "function") return () => {};
            let last = game.isDarkMode();
            const notify = () => {
                const next = game.isDarkMode();
                if (next !== last) {
                    last = next;
                    try {
                        handler(next);
                    } catch (err) {
                        console.error("[TrafficityMods] Error in game.onThemeChange handler:", err);
                    }
                }
            };
            /** @type {MutationObserver | null} */
            let obs = null;
            if (typeof MutationObserver === "function" && typeof document !== "undefined" && document.documentElement) {
                obs = new MutationObserver(notify);
                obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
            }
            return () => {
                if (obs) obs.disconnect();
            };
        },
        refreshPollutionOverlay: () => {
            const gs = /** @type {(TrafficityGameState & { pollutionOverlayBitmap?: { context: CanvasRenderingContext2D, imageData: ImageData, sprite: { texture: { source: { update(): void } } } } | null }) | null} */ (g.__trafficityGameState || null);
            const bmp = gs?.pollutionOverlayBitmap;
            const grid = gs?.saveState?.pollutionGrid;
            if (!bmp || !grid || typeof grid.getCellCount !== "function" || typeof grid.getDrivedATMapPoint !== "function") return;
            const cfgMod = game.requireModule("POLLUTION_OVERLAY_CONFIG");
            const cfg = /** @type {{ derivedStartCutoff?: number, derivedFullCutoff?: number, maxOpacity?: number } | undefined} */ (cfgMod?.pollutionOverlayRenderConfig);
            const startCutoff = cfg?.derivedStartCutoff ?? 0.2;
            const fullCutoff = cfg?.derivedFullCutoff ?? 0.4;
            const maxOpacity = cfg?.maxOpacity ?? 0.7;
            const { cellSize } = game.getPollutionConfig();
            const count = grid.getCellCount();
            const data = bmp.imageData.data;
            for (let i = 0; i < count; i++) {
                const cx = grid.getCellXFromIndex(i);
                const cy = grid.getCellYFromIndex(i);
                const a = grid.getDrivedATMapPoint(cx * cellSize, cy * cellSize, startCutoff, fullCutoff);
                data[4 * i + 3] = Math.round(a * maxOpacity * 255);
            }
            bmp.context.putImageData(bmp.imageData, 0, 0);
            bmp.sprite?.texture?.source?.update?.();
        },
        reapplyPollutionMitigation: () => {
            const grid = g.__trafficityGameState?.saveState?.pollutionGrid;
            const values = grid?.pollutionValues;
            if (!grid || !values) return;
            let raw = rawPollutionBuffers.get(grid);
            if (!raw || raw.length !== values.length) {
                raw = new Float32Array(values);
                rawPollutionBuffers.set(grid, raw);
            } else {
                for (let i = 0; i < values.length; i++) {
                    if (values[i] > raw[i]) {
                        raw[i] = values[i];
                    }
                }
                values.set(raw);
            }
            runPollutionDiffusionHandlers(grid);
            game.refreshPollutionOverlay();
        },
        getMoney: () => {
            const m = g.__trafficityGameState?.saveState?.money;
            return typeof m === "number" ? m : null;
        },
        addMoney: (amount, options = {}) => {
            const ss = g.__trafficityGameState?.saveState;
            if (!ss || typeof ss.money !== "number" || !Number.isFinite(amount)) return null;
            if (!options.force) {
                const diffMod = /** @type {{ hasUnlimitedMoney?: (mode?: string) => boolean } | null} */ (game.requireModule("DIFFICULTY"));
                if (diffMod && typeof diffMod.hasUnlimitedMoney === "function" && diffMod.hasUnlimitedMoney(ss.difficultyMode)) {
                    return ss.money;
                }
            }
            ss.money += amount;
            g.__trafficityGameState?.requestUiRefresh?.();
            return ss.money;
        },
        getJourneyCarType: (journeyOrResident) => {
            if (journeyOrResident == null) return null;
            if (typeof journeyOrResident === "object") {
                if ("vehicleType" in journeyOrResident && typeof journeyOrResident.vehicleType === "string") {
                    return journeyOrResident.vehicleType;
                }
                const carId = "residentCarId" in journeyOrResident
                    ? journeyOrResident.residentCarId
                    : ("residentId" in journeyOrResident ? journeyOrResident.residentId : null);
                if (carId !== null && carId !== undefined) {
                    const res = g.__trafficityGameState?.saveState?.residents?.[String(carId)];
                    return typeof res?.vehicleType === "string" ? res.vehicleType : null;
                }
                return null;
            }
            const res = g.__trafficityGameState?.saveState?.residents?.[String(journeyOrResident)];
            return typeof res?.vehicleType === "string" ? res.vehicleType : null;
        },
        getAllJourneys: (filter) => {
            const ss = g.__trafficityGameState?.saveState;
            if (!ss?.buildings) return [];
            const opts = typeof filter === "string" ? { type: filter } : (filter || {});
            const statusFilter = opts.status || "all";
            const typeFilter = opts.type ? String(opts.type).toLowerCase() : "";
            const metricsMod = /** @type {TrafficityModuleMap["JOURNEY_METRICS"] | null} */ (game.requireModule("JOURNEY_METRICS"));
            /** @type {TrafficityJourneyInfo[]} */
            const results = [];

            /** @param {number} jt */
            const toCategory = (jt) => {
                if (jt === 0) return "commercial";
                if (jt === 1) return "industrial";
                if (jt === 2) return "acrossMap";
                if (jt === 3) return "goodsDelivery";
                return "unknown";
            };

            /**
             * @param {TrafficityBuildingRecord} b
             * @param {TrafficityJourneyTrace} trace
             * @param {"active" | "completed"} status
             */
            const pushTrace = (b, trace, status) => {
                if (!trace || typeof trace !== "object") return;
                if (opts.buildingId !== undefined && b.id !== opts.buildingId) return;
                const resident = ss.residents?.[String(trace.residentCarId)] || null;
                const vehicleType = typeof resident?.vehicleType === "string" ? resident.vehicleType : null;
                const resourceType = typeof resident?.resourceType === "string" ? resident.resourceType : null;
                const journeyCategory = toCategory(trace.journeyType);

                if (opts.vehicleType && vehicleType !== opts.vehicleType) return;
                if (opts.resourceType && resourceType !== opts.resourceType) return;
                if (typeFilter) {
                    const catAlias =
                        (typeFilter === "shop" && journeyCategory === "commercial") ||
                        ((typeFilter === "workplace" || typeFilter === "office") && journeyCategory === "industrial") ||
                        (typeFilter === "goods" && journeyCategory === "goodsDelivery") ||
                        journeyCategory.toLowerCase() === typeFilter ||
                        (resourceType && resourceType.toLowerCase() === typeFilter);
                    if (!catAlias) return;
                }

                const roundTripSeconds = metricsMod && typeof metricsMod.getJourneyRoundTripDrivingTime === "function"
                    ? metricsMod.getJourneyRoundTripDrivingTime(trace)
                    : (trace.return?.endTimestamp > 0 && trace.out?.startTimestamp >= 0
                        ? Math.max(0, trace.return.endTimestamp - trace.out.startTimestamp)
                        : null);
                const satisfaction = metricsMod && typeof metricsMod.computeJourneySatisfaction === "function"
                    ? metricsMod.computeJourneySatisfaction(trace)
                    : null;

                results.push({
                    buildingId: b.id,
                    buildingType: b.type,
                    residentCarId: trace.residentCarId,
                    vehicleType,
                    resourceType,
                    journeyType: trace.journeyType,
                    journeyCategory,
                    status,
                    targetTimeSeconds: trace.targetTimeSeconds ?? 0,
                    roundTripSeconds,
                    satisfaction,
                    trace,
                });
            };

            for (const b of Object.values(ss.buildings)) {
                if (!b) continue;
                const bRec = /** @type {TrafficityBuildingRecord & { activeJourneys?: TrafficityJourneyTrace[], journeyTraceHistory?: TrafficityJourneyTrace[] }} */ (b);
                if (statusFilter === "all" || statusFilter === "active") {
                    if (Array.isArray(bRec.activeJourneys)) {
                        for (const t of bRec.activeJourneys) pushTrace(bRec, t, "active");
                    }
                }
                if (statusFilter === "all" || statusFilter === "completed") {
                    if (Array.isArray(bRec.journeyTraceHistory)) {
                        for (const t of bRec.journeyTraceHistory) pushTrace(bRec, t, "completed");
                    }
                }
            }
            return results;
        },
        onJourneyComplete: (handler) => {
            if (typeof handler !== "function") return () => {};
            journeyCompleteHandlers.add(handler);
            game.on("ready", () => {
                if (journeyCompleteHooked) return;
                const histMod = game.requireModule("JOURNEY_TRACE_HISTORY");
                if (!histMod || typeof histMod.appendBuildingJourneyTraceHistory !== "function") return;
                journeyCompleteHooked = true;
                const origAppend = histMod.appendBuildingJourneyTraceHistory;
                overrideExport(histMod, "appendBuildingJourneyTraceHistory", (/** @type {TrafficityBuildingRecord} */ building, /** @type {TrafficityJourneyTrace} */ journeyTrace) => {
                    origAppend(building, journeyTrace);
                    const ss = g.__trafficityGameState?.saveState;
                    if (!ss || !building || !journeyTrace) return;
                    const resident = ss.residents?.[String(journeyTrace.residentCarId)] || null;
                    const vehicleType = typeof resident?.vehicleType === "string" ? resident.vehicleType : null;
                    const resourceType = typeof resident?.resourceType === "string" ? resident.resourceType : null;
                    const jt = journeyTrace.journeyType;
                    const journeyCategory = jt === 0 ? "commercial" : jt === 1 ? "industrial" : jt === 2 ? "acrossMap" : jt === 3 ? "goodsDelivery" : "unknown";
                    const metricsMod = game.requireModule("JOURNEY_METRICS");
                    const roundTripSeconds = metricsMod && typeof metricsMod.getJourneyRoundTripDrivingTime === "function"
                        ? metricsMod.getJourneyRoundTripDrivingTime(journeyTrace)
                        : null;
                    const satisfaction = metricsMod && typeof metricsMod.computeJourneySatisfaction === "function"
                        ? metricsMod.computeJourneySatisfaction(journeyTrace)
                        : null;
                    const buildingDefinition = game.getBuildingDefinition(building.type);
                    for (const fn of [...journeyCompleteHandlers]) {
                        try {
                            fn({
                                building,
                                buildingDefinition,
                                resident,
                                vehicleType,
                                resourceType,
                                journeyCategory,
                                journeyTrace,
                                roundTripSeconds,
                                satisfaction,
                                saveState: ss,
                            });
                        } catch (err) {
                            console.error("[TrafficityMods] Error in game.onJourneyComplete handler:", err);
                        }
                    }
                });
            });
            return () => journeyCompleteHandlers.delete(handler);
        },
        onPollutionDiffusion: (handler) => {
            if (typeof handler !== "function") return () => {};
            pollutionDiffusionHandlers.add(handler);
            game.on("ready", ensurePollutionDiffusionHook);
            return () => pollutionDiffusionHandlers.delete(handler);
        },
        hookRoadSnap: /** @type {TrafficityGameFacade["hookRoadSnap"]} */ (/** @type {unknown} */ (hookRoadSnapImpl)),
        hookRoundaboutPlacement: /** @type {TrafficityGameFacade["hookRoundaboutPlacement"]} */ (/** @type {unknown} */ (hookRoundaboutPlacementImpl)),
        hookRoadPlacement: /** @type {TrafficityGameFacade["hookRoadPlacement"]} */ (/** @type {unknown} */ (hookRoadPlacementImpl)),
        hookUndo: /** @type {TrafficityGameFacade["hookUndo"]} */ (/** @type {unknown} */ (hookUndoImpl)),
        hookModuleExport: (moduleKey, exportName, wrapperFactory) => {
            if (!moduleKey || !exportName || typeof wrapperFactory !== "function") return () => {};
            const cacheKey = `${moduleKey}:${exportName}`;
            let hookFn = moduleExportHooks.get(cacheKey);
            if (!hookFn) {
                hookFn = createComposableExportHook(
                    () => /** @type {Record<string, unknown> | null} */ (/** @type {unknown} */ (game.requireModule(moduleKey))),
                    exportName,
                );
                moduleExportHooks.set(cacheKey, hookFn);
            }
            return hookFn(
                /** @type {(orig: (...args: unknown[]) => unknown) => (...args: unknown[]) => unknown} */ (
                    /** @type {unknown} */ (wrapperFactory)
                ),
            );
        },
        getGameRelease: () => catalog.gameRelease || null,
    };

    /** @type {Map<string, Set<(...args: unknown[]) => void>>} */
    const gameListeners = new Map();
    let readyEmitted = Boolean(g.__trafficityUndoModule && g.__trafficityGameState);
    /** @type {string | null} */
    let lastCursorMode = null;
    /** @type {string | null} */
    let lastViewMode = null;
    /** @type {number | null} */
    let lastWorldRevision = null;
    /** @type {number | null} */
    let lastUndoLen = null;
    /** @type {TrafficitySaveState | null} */
    let lastSaveState = null;
    /** @type {number | null} */
    let eventRafId = null;

    /**
     * @param {string} name
     * @param {...unknown} args
     */
    const emitGameEvent = (name, ...args) => {
        const set = gameListeners.get(name);
        if (!set) return;
        for (const fn of [...set]) {
            try {
                fn(...args);
            } catch (err) {
                console.error(`[TrafficityMods] Error in game.on("${name}") handler:`, err);
            }
        }
    };

    const hasWatchedStateListeners = () =>
        ["cursorModeChange", "viewChange", "worldChange", "worldLoad", "roadPlaced"].some((k) => {
            const set = gameListeners.get(k);
            return Boolean(set && set.size > 0);
        });

    const pollGameEvents = () => {
        eventRafId = null;
        if (!hasWatchedStateListeners()) return;

        const gs = g.__trafficityGameState;
        if (gs) {
            const ss = gs.saveState || null;
            if (ss && ss !== lastSaveState) {
                lastSaveState = ss;
                emitGameEvent("worldLoad", ss);
            } else if (!ss) {
                lastSaveState = null;
            }
            const mode = gs.cursorMode ? gs.cursorMode.mode : null;
            if (lastCursorMode !== null && mode !== lastCursorMode) {
                emitGameEvent("cursorModeChange", mode, lastCursorMode);
            }
            lastCursorMode = mode;

            const viewMode = gs.saveState && typeof gs.saveState.viewMode === "string" ? gs.saveState.viewMode : null;
            if (lastViewMode !== null && viewMode !== null && viewMode !== lastViewMode) {
                emitGameEvent("viewChange", viewMode, lastViewMode);
            }
            if (viewMode !== null) lastViewMode = viewMode;

            const rev = gs.saveState && typeof gs.saveState.worldRevision === "number" ? gs.saveState.worldRevision : null;
            if (lastWorldRevision !== null && rev !== null && rev !== lastWorldRevision) {
                emitGameEvent("worldChange", rev, lastWorldRevision);
            }
            if (rev !== null) lastWorldRevision = rev;

            const undoHist = g.__trafficityUndoHistory;
            if (gs.saveState && undoHist && typeof undoHist.getUndoHistory === "function") {
                const hist = undoHist.getUndoHistory(gs.saveState);
                const len = hist && Array.isArray(hist.entries) ? hist.entries.length : null;
                if (lastUndoLen !== null && len !== null && len > lastUndoLen) {
                    emitGameEvent("roadPlaced", { entriesCount: len, worldRevision: rev });
                }
                if (len !== null) lastUndoLen = len;
            }
        }

        if (typeof requestAnimationFrame === "function") {
            eventRafId = requestAnimationFrame(pollGameEvents);
        }
    };

    const ensureReady = () => {
        if (readyEmitted) return;
        if (g.__trafficityUndoModule || g.__trafficityGameState) {
            readyEmitted = true;
            emitGameEvent("ready");
        }
    };
    window.addEventListener("trafficity:undo-ready", ensureReady, { once: true });
    window.addEventListener("load", ensureReady, { once: true });

    game.on = /** @type {TrafficityGameFacade["on"]} */ ((/** @type {string} */ event, /** @type {(...args: unknown[]) => void} */ handler) => {
        if (!event || typeof handler !== "function") return () => {};
        let set = gameListeners.get(event);
        if (!set) {
            set = new Set();
            gameListeners.set(event, set);
        }
        set.add(handler);
        if (event === "ready") {
            ensureReady();
            if (readyEmitted) queueMicrotask(() => set.has(handler) && handler());
        } else {
            if (event === "worldLoad") {
                const currentSave = g.__trafficityGameState?.saveState || null;
                if (currentSave) {
                    lastSaveState = currentSave;
                    queueMicrotask(() => set.has(handler) && handler(currentSave));
                }
            }
            if (eventRafId === null && typeof requestAnimationFrame === "function") {
                eventRafId = requestAnimationFrame(pollGameEvents);
            }
        }
        return () => {
            set.delete(handler);
            if (!hasWatchedStateListeners() && eventRafId !== null && typeof cancelAnimationFrame === "function") {
                cancelAnimationFrame(eventRafId);
                eventRafId = null;
            }
        };
    });

    const BUILDING_CATEGORIES = new Set(["residential", "commercial", "office", "industrial"]);
    const BUILDING_POLLUTION_LEVELS = new Set(["none", "low", "medium", "high"]);
    const BUILDING_RESOURCES = new Set(["food", "copper", "iron", "steel", "cpg"]);
    const BUILDING_TERRAINS = new Set(["water", "land", "mountain", "void", "sand", "grass", "wasteland", "deepwasteland"]);
    /** @type {Record<string, string>} */
    const BUILDING_CATEGORY_COLORS = { residential: "#78CC51", commercial: "#3997e4", office: "#9b59d0", industrial: "#e8bd2c" };

    /**
     * @param {object} mod
     * @param {string} key
     * @param {unknown} value
     */
    const overrideExport = (mod, key, value) => {
        if (!mod || typeof mod !== "object") return;
        Object.defineProperty(mod, key, { value, writable: true, configurable: true, enumerable: true });
    };

    /** Declarative definition and lifecycle hooks for a custom Trafficity building type. */
    class CustomBuilding {
        /** @param {TrafficityCustomBuildingConfig} config */
        constructor(config) {
            if (!config || typeof config.type !== "string" || !config.type.trim()) {
                throw new Error("CustomBuilding requires a non-empty `type` string.");
            }
            if (!BUILDING_CATEGORIES.has(config.buildingCategory)) {
                throw new Error(`Invalid buildingCategory "${config.buildingCategory}".`);
            }
            const pollutionOutput = config.pollutionOutput ?? "none";
            if (!BUILDING_POLLUTION_LEVELS.has(pollutionOutput)) {
                throw new Error(`Invalid pollutionOutput "${pollutionOutput}".`);
            }
            const width = Number(config.width ?? 110);
            const depth = Number(config.depth ?? 90);
            if (!(width > 0 && depth > 0)) {
                throw new Error("Building `width` and `depth` must be positive numbers.");
            }
            if (config.requiredTerrain && !BUILDING_TERRAINS.has(config.requiredTerrain)) {
                throw new Error(`Invalid requiredTerrain "${config.requiredTerrain}".`);
            }
            if (config.forbiddenTerrain && !BUILDING_TERRAINS.has(config.forbiddenTerrain)) {
                throw new Error(`Invalid forbiddenTerrain "${config.forbiddenTerrain}".`);
            }
            if (config.mineTerrain && config.mineTerrain !== "mountain" && config.mineTerrain !== "water") {
                throw new Error(`Invalid mineTerrain "${config.mineTerrain}".`);
            }
            const inputs = [...(config.inputs ?? [])];
            const outputs = [...(config.outputs ?? [])];
            for (const r of [...inputs, ...outputs]) {
                if (!BUILDING_RESOURCES.has(r)) throw new Error(`Invalid resource "${r}".`);
            }
            if (config.garage && (typeof config.garage.entrance !== "number" || typeof config.garage.exit !== "number" || !(config.garage.effectiveCapacity > 0))) {
                throw new Error("`garage` requires numeric `{ entrance, exit, effectiveCapacity > 0 }`.");
            }

            this.type = config.type.trim();
            this.name = config.name ?? this.type;
            this.localizedNames = config.localizedNames ?? null;
            this.buildingCategory = config.buildingCategory;
            this.buildingColors = Array.isArray(config.buildingColors) && config.buildingColors.length > 0
                ? [...config.buildingColors]
                : [BUILDING_CATEGORY_COLORS[this.buildingCategory]];
            this.width = width;
            this.depth = depth;
            this.pollutionOutput = pollutionOutput;
            this.pollutionAffectsHappiness = Boolean(config.pollutionAffectsHappiness ?? this.buildingCategory === "residential");
            this.garage = config.garage ? { ...config.garage } : null;
            this.parkingSpaces = this.garage
                ? []
                : Array.isArray(config.parkingSpaces) ? [...config.parkingSpaces] : [Math.round(width / 2)];
            this.inputs = inputs;
            this.outputs = outputs;
            this.vanCapacity = typeof config.vanCapacity === "number" ? config.vanCapacity : undefined;
            this.truckCapacity = config.truckCapacity ? { ...config.truckCapacity } : undefined;
            this.requiredTerrain = config.requiredTerrain;
            this.forbiddenTerrain = config.forbiddenTerrain;
            this.mineTerrain = config.mineTerrain;
            this.labelY = config.labelY;
            this.vehicles = config.vehicles ?? null;
            this.needsVisited = typeof config.needsVisited === "boolean" ? config.needsVisited : this.buildingCategory !== "residential";
            this.satisfactionWeight = typeof config.satisfactionWeight === "number"
                ? config.satisfactionWeight
                : this.buildingCategory === "industrial" ? 20 : 15;
            this.defaultQuota = typeof config.defaultQuota === "number" ? config.defaultQuota : 0;
            this._extrusionFactory = typeof config.getExtrusions === "function"
                ? config.getExtrusions
                : (/** @type {number} */ w, /** @type {number} */ d) => [{
                    points: [
                        { x: 4, y: Math.min(20, d * 0.25), height: config.extrusionHeight ?? 35 },
                        { x: 4, y: d - 4, height: config.extrusionHeight ?? 35 },
                        { x: w - 4, y: d - 4, height: config.extrusionHeight ?? 35 },
                        { x: w - 4, y: Math.min(20, d * 0.25), height: config.extrusionHeight ?? 35 },
                    ],
                    roofDarkness: 0,
                }];
            this._hooks = {
                onPlace: config.onPlace ?? null,
                onDelete: config.onDelete ?? null,
                onSelect: config.onSelect ?? null,
                onRenderWorld: config.onRenderWorld ?? null,
            };
        }

        toWorkerSafeDefinition() {
            /** @type {Record<string, unknown>} */
            const def = {
                type: this.type,
                buildingCategory: this.buildingCategory,
                buildingColors: [...this.buildingColors],
                pollutionOutput: this.pollutionOutput,
                width: this.width,
                depth: this.depth,
                parkingSpaces: [...this.parkingSpaces],
                inputs: [...this.inputs],
                outputs: [...this.outputs],
            };
            if (this.pollutionAffectsHappiness) def.pollutionAffectsHappiness = true;
            if (this.garage) {
                def.parkingGarageEntrance = this.garage.entrance;
                def.parkingGarageExit = this.garage.exit;
                def.parkingGarageEffectiveCapacity = this.garage.effectiveCapacity;
            }
            if (this.vanCapacity !== undefined) def.vanCapacity = this.vanCapacity;
            if (this.truckCapacity !== undefined) def.truckCapacity = { ...this.truckCapacity };
            if (this.requiredTerrain !== undefined) def.requiredTerrain = this.requiredTerrain;
            if (this.forbiddenTerrain !== undefined) def.forbiddenTerrain = this.forbiddenTerrain;
            if (this.mineTerrain !== undefined) def.mineTerrain = this.mineTerrain;
            if (this.labelY !== undefined) def.labelY = this.labelY;
            return def;
        }

        toMainDefinition() {
            return { ...this.toWorkerSafeDefinition(), getExtrusions: (/** @type {number} */ w, /** @type {number} */ d) => this._extrusionFactory(w, d, this) };
        }

        getDisplayName(lang = "en") {
            return this.localizedNames ? (this.localizedNames[lang] ?? this.localizedNames.en ?? this.name) : this.name;
        }

        getTotalVehicleCount() {
            if (!this.vehicles) return 0;
            if ("cars" in this.vehicles) return this.vehicles.cars || 0;
            let total = 0;
            const v = /** @type {{ trucks?: Record<string, number>, vans?: Record<string, number> }} */ (this.vehicles);
            for (const map of [v.trucks, v.vans]) {
                if (map) for (const n of Object.values(map)) total += n;
            }
            return total;
        }
    }

    /** @type {Map<string, CustomBuilding>} */
    const customBuildings = new Map();
    let buildingHooksAttached = false;
    let workerHookInstalled = false;
    /** @type {number | null} */
    let lastSelectedBuildingId = null;

    /**
     * @param {string} source
     * @param {Array<{ def: Record<string, unknown>, vehicles: unknown, needsVisited: boolean }>} entries
     */
    const injectBuildingsIntoWorkerSource = (source, entries) => {
        const bootAnchor = `,l(${JSON.stringify(WORKER_MODULES.BOOT)})`;
        const idx = source.lastIndexOf(bootAnchor);
        if (idx === -1) return source;
        const injection = `,(() => {
            const entries = ${JSON.stringify(entries)};
            const byType = new Map(entries.map((x) => [x.def.type, x]));
            const setExp = (m, k, v) => Object.defineProperty(m, k, { value: v, writable: true, configurable: true, enumerable: true });
            const defMod = l(${JSON.stringify(WORKER_MODULES.BUILDING_DEFINITIONS)});
            const origGetDef = defMod.getBuildingDefinition;
            setExp(defMod, "getBuildingDefinition", (t) => byType.has(t) ? byType.get(t).def : origGetDef(t));
            try {
                const visMod = l(${JSON.stringify(WORKER_MODULES.BUILDING_VISITED_NEEDS)});
                const origVis = visMod.buildingHasGetVisitedNeed;
                setExp(visMod, "buildingHasGetVisitedNeed", (t) => byType.has(t) ? Boolean(byType.get(t).needsVisited) : origVis(t));
            } catch {}
            try {
                const carMod = l(${JSON.stringify(WORKER_MODULES.BUILDING_VEHICLE_SPECS)});
                if (carMod && typeof carMod.getBuildingCarCountSpec === "function") {
                    const oSpec = carMod.getBuildingCarCountSpec;
                    const oRes = carMod.getResidentCarCountForResidentialBuildingType;
                    const oTot = carMod.getTotalVehicleCountForBuildingType;
                    setExp(carMod, "getBuildingCarCountSpec", (t) => byType.has(t) ? byType.get(t).vehicles : oSpec(t));
                    setExp(carMod, "getResidentCarCountForResidentialBuildingType", (t) => {
                        const hit = byType.get(t);
                        return hit ? (hit.vehicles && "cars" in hit.vehicles ? hit.vehicles.cars : 0) : oRes(t);
                    });
                    setExp(carMod, "getTotalVehicleCountForBuildingType", (t) => {
                        const hit = byType.get(t);
                        if (!hit) return oTot(t);
                        const v = hit.vehicles;
                        if (!v) return 0;
                        if ("cars" in v) return v.cars || 0;
                        let n = 0;
                        for (const o of [v.trucks, v.vans]) if (o) for (const c of Object.values(o)) n += c;
                        return n;
                    });
                }
            } catch {}
        })()`;
        return source.slice(0, idx) + injection + source.slice(idx);
    };

    /**
     * Injects per-turn phase gating (`phase.allowedTurns[sourceLaneId]`) into `car-worker`'s
     * `isBidEligibleForEntity(crossable, comingFromId, carId)` without hardcoding minified names.
     * @param {string} source
     */
    const injectTurnPhaseFilterIntoCarWorker = (source) => {
        const re = /isBidEligibleForEntity\(([A-Za-z_$][\w$]*),([A-Za-z_$][\w$]*),([A-Za-z_$][\w$]*)\)\{/;
        if (!re.test(source)) return source;
        return source.replace(re, (match, cArg, srcArg, carArg) => {
            return `${match}try{const _tmodInter=this.roadNetwork&&this.roadNetwork.intersections&&this.roadNetwork.intersections[${cArg}.id];if(_tmodInter&&this.intersectionMetadata&&!this.carHasCommittedToIntersectionCrossing(${carArg},${cArg}.id)){const _tmodPid=this.intersectionMetadata.getCurrentPhaseId(_tmodInter.id);const _tmodPh=_tmodInter.phases&&_tmodInter.phases[_tmodPid];const _tmodAllowed=_tmodPh&&_tmodPh.allowedTurns&&_tmodPh.allowedTurns[String(${srcArg})];if(Array.isArray(_tmodAllowed)){const _tmodCar=this.partitionCars&&this.partitionCars[${carArg}];if(_tmodCar&&_tmodCar.path){let _tmodTgt=null;const _tmodLen=Math.min(_tmodCar.path.length,48);for(let _k=0;_k<_tmodLen;_k++){const _pt=_tmodCar.path.get(_k);if(_pt&&_pt.crossableId===${cArg}.id){if(typeof _pt.headingToId==="number"){_tmodTgt=_pt.headingToId;break}if(typeof _pt.emergingFromIntersectionLaneSectionId==="number"){_tmodTgt=_pt.emergingFromIntersectionLaneSectionId;break}}}if(_tmodTgt!==null&&!_tmodAllowed.includes(_tmodTgt))return false;}}}}catch(_e){}`;
        });
    };

    const installWorkerBuildingHook = () => {
        if (workerHookInstalled || typeof window.Worker !== "function") return;
        workerHookInstalled = true;
        const NativeWorker = window.Worker;
        /**
         * @param {string | URL} scriptURL
         * @param {WorkerOptions} [options]
         */
        function PatchedTrafficityWorker(scriptURL, options) {
            const urlStr = String(scriptURL);
            const isCarWorker = !options?.type && urlStr.includes("car-worker");
            const isGameWorker = isCarWorker || (!options?.type && (
                urlStr.includes("happiness-worker") || urlStr.includes("pathfinding-worker")
            ));
            if (!isGameWorker || (customBuildings.size === 0 && !isCarWorker) || typeof XMLHttpRequest !== "function") {
                return new NativeWorker(scriptURL, options);
            }
            try {
                const xhr = new XMLHttpRequest();
                xhr.open("GET", urlStr, false);
                xhr.send(null);
                if (xhr.status >= 200 && xhr.status < 300) {
                    let patched = xhr.responseText;
                    if (customBuildings.size > 0) {
                        const payload = [...customBuildings.values()].map((b) => ({
                            def: b.toWorkerSafeDefinition(),
                            vehicles: b.vehicles,
                            needsVisited: b.needsVisited,
                        }));
                        patched = injectBuildingsIntoWorkerSource(patched, payload);
                    }
                    if (isCarWorker) {
                        patched = injectTurnPhaseFilterIntoCarWorker(patched);
                    }
                    const blobUrl = URL.createObjectURL(new Blob([patched], { type: "application/javascript" }));
                    return new NativeWorker(blobUrl, options);
                }
            } catch (err) {
                console.warn("[TrafficityMods] Worker patch fallback:", err);
            }
            return new NativeWorker(scriptURL, options);
        }
        PatchedTrafficityWorker.prototype = NativeWorker.prototype;
        window.Worker = /** @type {typeof Worker} */ (/** @type {unknown} */ (PatchedTrafficityWorker));
    };
    installWorkerBuildingHook();

    const attachMainBuildingHooks = () => {
        if (buildingHooksAttached || customBuildings.size === 0) return;
        const defsMod = game.requireModule("BUILDING_DEFINITIONS");
        if (!defsMod || !Array.isArray(defsMod.BUILDING_DEFINITIONS)) return;
        buildingHooksAttached = true;

        /** @param {CustomBuilding} b */
        const upsertMain = (b) => {
            const def = /** @type {TrafficityBuildingDefinition} */ (/** @type {unknown} */ (b.toMainDefinition()));
            const idx = defsMod.BUILDING_DEFINITIONS.findIndex((d) => d.type === b.type);
            if (idx !== -1) defsMod.BUILDING_DEFINITIONS[idx] = def;
            else defsMod.BUILDING_DEFINITIONS.push(def);
        };
        for (const b of customBuildings.values()) upsertMain(b);

        const origGetDef = defsMod.getBuildingDefinition;
        const origGetColor = defsMod.getBuildingDefaultColor;
        overrideExport(defsMod, "getBuildingDefinition", (/** @type {string} */ t) => {
            const b = customBuildings.get(t);
            return b ? b.toMainDefinition() : origGetDef(t);
        });
        overrideExport(defsMod, "getBuildingDefaultColor", (/** @type {string} */ t) => {
            const b = customBuildings.get(t);
            return b ? b.buildingColors[0] : origGetColor(t);
        });

        const displayMod = game.requireModule("BUILDING_DISPLAY_NAMES");
        const i18nMod = game.requireModule("I18N");
        if (displayMod?.buildingDisplayName) {
            const origName = displayMod.buildingDisplayName;
            overrideExport(displayMod, "buildingDisplayName", (/** @type {string} */ t) => {
                const b = customBuildings.get(t);
                if (!b) return origName(t);
                const lang = typeof i18nMod?.getLocalisationLanguage === "function" ? i18nMod.getLocalisationLanguage() : "en";
                return b.getDisplayName(lang);
            });
        }

        const carSpecMod = game.requireModule("BUILDING_VEHICLE_SPECS");
        if (carSpecMod) {
            const oSpec = carSpecMod.getBuildingCarCountSpec;
            const oRes = carSpecMod.getResidentCarCountForResidentialBuildingType;
            const oTot = carSpecMod.getTotalVehicleCountForBuildingType;
            overrideExport(carSpecMod, "getBuildingCarCountSpec", (/** @type {string} */ t) => {
                const b = customBuildings.get(t);
                return b ? b.vehicles : oSpec(t);
            });
            overrideExport(carSpecMod, "getResidentCarCountForResidentialBuildingType", (/** @type {string} */ t) => {
                const b = customBuildings.get(t);
                return b ? (b.vehicles && "cars" in b.vehicles ? b.vehicles.cars : 0) : oRes(t);
            });
            overrideExport(carSpecMod, "getTotalVehicleCountForBuildingType", (/** @type {string} */ t) => {
                const b = customBuildings.get(t);
                return b ? b.getTotalVehicleCount() : oTot(t);
            });
        }

        const visitedMod = game.requireModule("BUILDING_VISITED_NEEDS");
        if (visitedMod?.buildingHasGetVisitedNeed) {
            const oVis = visitedMod.buildingHasGetVisitedNeed;
            overrideExport(visitedMod, "buildingHasGetVisitedNeed", (/** @type {string} */ t) => {
                const b = customBuildings.get(t);
                return b ? b.needsVisited : oVis(t);
            });
        }

        const satMod = game.requireModule("BUILDING_SATISFACTION_WEIGHTS");
        if (satMod?.getSatisfactionWeightForBuildingType) {
            const oSat = satMod.getSatisfactionWeightForBuildingType;
            overrideExport(satMod, "getSatisfactionWeightForBuildingType", (/** @type {string} */ t) => {
                const b = customBuildings.get(t);
                return b ? b.satisfactionWeight : oSat(t);
            });
        }

        const placeMod = game.requireModule("BUILDING_PLACEMENT");
        if (placeMod) {
            /**
             * @param {TrafficityGameState} st
             * @param {Set<string>} prevIds
             * @param {Record<string, unknown>} deps
             */
            const finalizePlaced = (st, prevIds, deps) => {
                for (const [id, rec] of Object.entries(st.saveState?.buildings || {})) {
                    if (prevIds.has(id)) continue;
                    const b = customBuildings.get(rec.type);
                    if (!b) continue;
                    if (b.buildingCategory === "residential" && b.vehicles && "cars" in b.vehicles && b.vehicles.cars > 0) {
                        if (!b.garage) {
                            const spawn = deps && typeof deps.spawnOutdoorResidentialCar === "function"
                                ? /** @type {(...args: unknown[]) => void} */ (deps.spawnOutdoorResidentialCar)
                                : null;
                            for (let i = 0; i < Math.min(b.vehicles.cars, b.parkingSpaces.length); i++) {
                                spawn?.(rec.id, rec.type, rec.footprint, i, st);
                            }
                        }
                    }
                    b._hooks.onPlace?.(st, rec, { placementDeps: deps }, b);
                }
            };
            const oPlace = placeMod.placeBuildingsFromFootprints;
            const oRestore = placeMod.restoreBuildingsAtFootprints;
            overrideExport(placeMod, "placeBuildingsFromFootprints", (/** @type {TrafficityGameState} */ st, /** @type {string} */ typeName, /** @type {TrafficityBuildingFootprint[]} */ fps, /** @type {Record<string, unknown>} */ deps, /** @type {boolean | undefined} */ sfx) => {
                const prev = new Set(Object.keys(st.saveState?.buildings || {}));
                const res = oPlace(st, typeName, fps, deps, sfx);
                finalizePlaced(st, prev, deps);
                return res;
            });
            overrideExport(placeMod, "restoreBuildingsAtFootprints", (/** @type {TrafficityGameState} */ st, /** @type {Array<{ definition: TrafficityBuildingDefinition, footprint: TrafficityBuildingFootprint }>} */ items, /** @type {Record<string, unknown>} */ deps) => {
                const prev = new Set(Object.keys(st.saveState?.buildings || {}));
                const res = oRestore(st, items, deps);
                finalizePlaced(st, prev, deps);
                return res;
            });
        }

        const delMod = game.requireModule("BUILDING_DELETION");
        if (delMod?.deleteBuildingsFromGameState) {
            const oDel = delMod.deleteBuildingsFromGameState;
            overrideExport(delMod, "deleteBuildingsFromGameState", (/** @type {TrafficityGameState} */ st, /** @type {number[]} */ ids) => {
                /** @type {Array<[TrafficityBuildingRecord, CustomBuilding]>} */
                const deleting = [];
                for (const id of ids) {
                    const rec = st.saveState?.buildings?.[String(id)];
                    const b = rec ? customBuildings.get(rec.type) : null;
                    if (rec && b) deleting.push([rec, b]);
                }
                const res = oDel(st, ids);
                for (const [rec, b] of deleting) b._hooks.onDelete?.(st, rec, b);
                return res;
            });
        }

        const gfxMod = game.requireModule("BUILDING_GRAPHICS");
        if (gfxMod) {
            const pixi = {
                Container: game.requireModule("PIXI_CONTAINER")?.Container,
                Graphics: game.requireModule("PIXI_GRAPHICS")?.Graphics,
                Sprite: game.requireModule("PIXI_SPRITE")?.Sprite,
                Texture: game.requireModule("PIXI_TEXTURE")?.Texture,
                CanvasSource: game.requireModule("PIXI_CANVAS_SOURCE")?.CanvasSource,
            };
            const oCreate = gfxMod.createBuildingGraphicsParts;
            const oUpdate = gfxMod.updateBuildingGraphics;
            overrideExport(gfxMod, "createBuildingGraphicsParts", (/** @type {TrafficityGameState} */ st, /** @type {TrafficityBuildingRecord} */ rec, /** @type {Record<string, unknown> | undefined} */ opts) => {
                const parts = oCreate(st, rec, opts);
                const b = customBuildings.get(rec.type);
                const isPreview = Boolean(
                    st.cursorMode?.mode === "building placement" &&
                    st.cursorMode?.buildingDefinitionName === rec.type &&
                    !st.saveState?.buildings?.[rec.id],
                );
                b?._hooks.onRenderWorld?.(parts, rec, st, pixi, b, { isPreview, isUpdate: false });
                return parts;
            });
            overrideExport(gfxMod, "updateBuildingGraphics", (/** @type {TrafficityGameState} */ st, /** @type {TrafficityBuildingRecord} */ rec, /** @type {Record<string, unknown> | undefined} */ opts) => {
                oUpdate(st, rec, opts);
                const b = customBuildings.get(rec.type);
                if (!b?._hooks.onRenderWorld) return;
                const obj = st.buildingGraphics?.object?.get(rec.id);
                if (obj) {
                    const parts = /** @type {TrafficityBuildingGraphicsParts} */ ({
                        object: obj,
                        ground: st.buildingGraphics?.ground?.get(rec.id),
                        groundSidewalk: st.buildingGraphics?.groundSidewalk?.get(rec.id),
                        shadow: st.buildingGraphics?.shadow?.get(rec.id),
                    });
                    const isPreview = Boolean(
                        st.cursorMode?.mode === "building placement" &&
                        st.cursorMode?.buildingDefinitionName === rec.type &&
                        !st.saveState?.buildings?.[rec.id],
                    );
                    b._hooks.onRenderWorld(parts, rec, st, pixi, b, { isPreview, isUpdate: true });
                }
            });
        }

        window.addEventListener("click", () => queueMicrotask(() => {
            const st = g.__trafficityGameState;
            if (!st?.worldSelection) return;
            const selId = st.worldSelection.type === "building" && typeof st.worldSelection.buildingId === "number"
                ? st.worldSelection.buildingId
                : null;
            if (selId === lastSelectedBuildingId) return;
            lastSelectedBuildingId = selId;
            if (selId !== null) {
                const rec = st.saveState?.buildings?.[String(selId)];
                const b = rec ? customBuildings.get(rec.type) : null;
                b?._hooks.onSelect?.(st, rec, b);
            }
        }), true);

        const seedQuotas = () => {
            const st = g.__trafficityGameState;
            if (!st?.saveState?.cumulativeBuildingCount) return;
            let changed = false;
            for (const b of customBuildings.values()) {
                if (b.defaultQuota > 0 && st.saveState.cumulativeBuildingCount[b.type] === undefined) {
                    st.saveState.cumulativeBuildingCount[b.type] = b.defaultQuota;
                    changed = true;
                }
            }
            if (changed) st.requestUiRefresh?.();
        };
        game.on("worldChange", seedQuotas);
        seedQuotas();
    };

    /** @type {TrafficityBuildingsApi} */
    const buildingsApi = {
        CustomBuilding,
        register: (configOrInstance) => {
            const b = configOrInstance instanceof CustomBuilding
                ? configOrInstance
                : new CustomBuilding(/** @type {TrafficityCustomBuildingConfig} */ (configOrInstance));
            customBuildings.set(b.type, b);
            if (buildingHooksAttached) {
                const defsMod = game.requireModule("BUILDING_DEFINITIONS");
                if (defsMod?.BUILDING_DEFINITIONS) {
                    const idx = defsMod.BUILDING_DEFINITIONS.findIndex((d) => d.type === b.type);
                    const def = /** @type {TrafficityBuildingDefinition} */ (/** @type {unknown} */ (b.toMainDefinition()));
                    if (idx !== -1) defsMod.BUILDING_DEFINITIONS[idx] = def;
                    else defsMod.BUILDING_DEFINITIONS.push(def);
                }
            } else {
                game.on("ready", attachMainBuildingHooks);
            }
            return b;
        },
        get: (type) => customBuildings.get(type) || null,
        list: () => [...customBuildings.values()],
    };

    const UI_ISOLATION_EVENTS = [
        "mousedown",
        "mouseup",
        "pointerdown",
        "pointerup",
        "click",
        "dblclick",
        "contextmenu",
        "wheel",
    ];

    /** @param {HTMLElement} el */
    const isolateUiElement = (el) => {
        if (!el || typeof el.addEventListener !== "function") return;
        for (const type of UI_ISOLATION_EVENTS) {
            el.addEventListener(type, (e) => {
                e.stopPropagation();
            });
        }
    };

    /** @type {Map<string, { host: HTMLDivElement, slot: string }>} */
    const slottedOverlays = new Map();
    /** @type {MutationObserver | null} */
    let slotObserver = null;

    const syncSlottedOverlays = () => {
        for (const entry of slottedOverlays.values()) {
            const container = game.getUiContainer(entry.slot);
            if (container && entry.host.parentElement !== container) {
                container.appendChild(entry.host);
            }
        }
    };

    const ensureSlotObserver = () => {
        if (slotObserver || typeof MutationObserver !== "function" || !document.body) return;
        slotObserver = new MutationObserver(() => {
            if (slottedOverlays.size > 0) syncSlottedOverlays();
        });
        slotObserver.observe(document.body, { childList: true, subtree: true });
    };

    /** @type {TrafficityModsApi} */
    const api = {
        get version() {
            return modloaderVersion;
        },
        game,
        buildings: buildingsApi,
        extendGame: /** @type {TrafficityModsApi["extendGame"]} */ ((/** @type {Record<string, unknown>} */ methods) => {
            if (methods && typeof methods === "object") {
                Object.assign(game, methods);
            }
            return game;
        }),
        getMods: () => catalog.mods.slice(),
        getModsDir: () => catalog.modsDir,
        provide: (/** @type {string} */ name, /** @type {unknown} */ serviceApi) => {
            if (name) services.set(name, serviceApi);
        },
        use: /** @type {TrafficityModsApi["use"]} */ ((/** @type {string} */ name) => services.get(name) || null),
        bindKey: (combo, handler, options) => {
            if (typeof handler !== "function") return () => {};
            const entry = {
                combo,
                spec: parseCombo(combo),
                handler,
                ignoreModals: Boolean(options && options.ignoreModals),
            };
            keyBindings.push(entry);
            return () => {
                const idx = keyBindings.indexOf(entry);
                if (idx !== -1) keyBindings.splice(idx, 1);
            };
        },
        sendSyntheticKey: (code, key, keyCode, modifiers) => {
            dispatchSyntheticKey(code, key ? { key, keyCode: keyCode || 0 } : null, modifiers);
        },
        onMouse: /** @type {TrafficityModsApi["onMouse"]} */ ((/** @type {string} */ type, /** @type {(event: Event) => void} */ handler, /** @type {boolean | TrafficityMouseOptions} */ options = {}) => {
            if (typeof handler !== "function") return () => {};
            const ignoreModals = Boolean(typeof options === "object" && options && options.ignoreModals);
            const ignoreUi = Boolean(typeof options === "object" && options && options.ignoreUi);
            /** @type {EventListener} */
            const wrapped = (event) => {
                if (event && /** @type {Event & Record<string, unknown>} */ (/** @type {unknown} */ (event))[SYNTHETIC_FLAG]) return;
                if (ignoreModals && game.isModalOpen()) return;
                if (ignoreUi && game.isUiTarget(event?.target || null)) return;
                handler(event);
            };
            let listenerOpts;
            if (typeof options === "boolean") {
                listenerOpts = true;
            } else {
                const { ignoreModals: _im, ignoreUi: _iu, ...domOpts } = options || {};
                listenerOpts = { ...domOpts, capture: true };
            }
            const entry = { type, wrapped, listenerOpts };
            mouseBindings.push(entry);
            window.addEventListener(type, wrapped, listenerOpts);
            return () => {
                window.removeEventListener(type, wrapped, listenerOpts);
                const idx = mouseBindings.indexOf(entry);
                if (idx !== -1) mouseBindings.splice(idx, 1);
            };
        }),
        getConfig: /** @type {TrafficityModsApi["getConfig"]} */ ((/** @type {string} */ modId, /** @type {Record<string, unknown>} */ defaults = {}) => {
            const modEntry = catalog.mods.find((entry) => entry.id === modId);
            const savedConfig = modEntry && modEntry.config ? modEntry.config : {};
            return { ...defaults, ...savedConfig };
        }),
        defineMod: (setupMod) => setupMod,
        setConfig: async (modId, config) => {
            const mod = catalog.mods.find((m) => m.id === modId);
            if (mod) {
                mod.config = { ...config };
            }
            await fetch("/api/mods/config", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ id: modId, config }),
            });
        },
        addOverlay: (id, content, options) => {
            const targetSlot = options && typeof options.slot === "string" && options.slot.trim()
                ? options.slot.trim()
                : (options && options.dock ? "pill-dock" : null);
            const mount = () => {
                const tracked = slottedOverlays.get(id);
                let host = (tracked && tracked.host)
                    || /** @type {HTMLDivElement | null} */ (document.getElementById(`tmod-overlay-${id}`));
                if (!host) {
                    host = document.createElement("div");
                    host.id = `tmod-overlay-${id}`;
                    isolateUiElement(host);
                }
                if (targetSlot) {
                    host.setAttribute("data-tmod-slot", targetSlot);
                    if (targetSlot === "pill-dock") {
                        host.setAttribute("data-tmod-dock", "pill");
                    }
                    if (targetSlot === "map") {
                        host.style.position = "absolute";
                        host.style.inset = "0";
                        host.style.pointerEvents = "none";
                    } else {
                        host.style.pointerEvents = "auto";
                    }
                    slottedOverlays.set(id, { host, slot: targetSlot });
                    const container = game.getUiContainer(targetSlot);
                    if (container) {
                        if (host.parentElement !== container) {
                            container.appendChild(host);
                        }
                    } else if (targetSlot === "pill-dock" && !host.parentElement) {
                        document.body.appendChild(host);
                    }
                    ensureSlotObserver();
                } else {
                    slottedOverlays.delete(id);
                    if (!host.parentElement) {
                        document.body.appendChild(host);
                    }
                }
                if (typeof content === "string") {
                    host.innerHTML = content;
                } else if (typeof Node !== "undefined" && content instanceof Node) {
                    host.replaceChildren(content);
                }
                return host;
            };
            if (document.body) return mount();
            window.addEventListener("DOMContentLoaded", () => { mount(); }, { once: true });
            return null;
        },
    };

    window.TrafficityMods = api;

    // Fetch catalog synchronously before game module executes so keybindings apply immediately
    try {
        const xhr = new XMLHttpRequest();
        xhr.open("GET", "/api/mods", false);
        xhr.send(null);
        if (xhr.status >= 200 && xhr.status < 300) {
            catalog = JSON.parse(xhr.responseText);
            if (typeof catalog.modloaderVersion === "string" && catalog.modloaderVersion.trim()) {
                modloaderVersion = catalog.modloaderVersion.trim();
            }
        }
    } catch (err) {
        console.warn("[TrafficityMods] Failed to load mod catalog:", err);
    }

    /** @param {TrafficityCatalogMod[]} mods */
    const resolveModLoadOrder = (mods) => {
        const byId = new Map(mods.map((m) => [m.id, m]));
        /** @type {Map<string, string>} */
        const warnings = new Map();
        /** @type {TrafficityCatalogMod[]} */
        const ordered = [];
        /** @type {Map<string, number>} */
        const state = new Map(); // 0=unvisited, 1=visiting, 2=visited

        /** @param {TrafficityCatalogMod} mod */
        const visit = (mod) => {
            const st = state.get(mod.id) || 0;
            if (st === 2) return true;
            if (st === 1) {
                warnings.set(mod.id, "Circular dependency detected");
                return false;
            }
            state.set(mod.id, 1);

            const missing = [];
            for (const depId of mod.dependencies || []) {
                const dep = byId.get(depId);
                if (!dep) {
                    missing.push(depId);
                } else if (!visit(dep)) {
                    missing.push(depId);
                }
            }
            if (missing.length > 0) {
                warnings.set(mod.id, `Missing required dependency: ${missing.join(", ")}`);
                state.set(mod.id, 2);
                return false;
            }

            for (const optId of mod.optionalDependencies || []) {
                const opt = byId.get(optId);
                if (opt && (state.get(opt.id) || 0) === 0) {
                    visit(opt);
                }
            }

            state.set(mod.id, 2);
            ordered.push(mod);
            return true;
        };

        for (const mod of mods) {
            if ((state.get(mod.id) || 0) === 0) {
                visit(mod);
            }
        }
        return { ordered, warnings };
    };

    const enabledMods = (catalog.mods || []).filter((m) => m.enabled && !m.error);
    const resolved = resolveModLoadOrder(enabledMods);
    dependencyWarnings = resolved.warnings;

    const loadModAssets = async () => {
        for (const mod of resolved.ordered) {
            const base = `/mods-runtime/mods/${encodeURIComponent(mod.folder)}`;
            for (const stylePath of mod.styles || []) {
                const link = document.createElement("link");
                link.rel = "stylesheet";
                link.href = `${base}/${stylePath.replace(/^\/+/, "")}`;
                document.head.appendChild(link);
            }
            if (mod.entry) {
                try {
                    const modModule = await import(`${base}/${mod.entry.replace(/^\/+/, "")}`);
                    if (modModule && typeof modModule.default === "function") {
                        await modModule.default(api, game);
                    }
                } catch (error) {
                    console.error(`[TrafficityMods] Failed to load mod ${mod.id}:`, error);
                }
            }
        }
    };

    let drawerOpen = false;
    const initialEnabledById = new Map((catalog.mods || []).map((entry) => [entry.id, Boolean(entry.enabled)]));
    const hasPendingModToggle = () =>
        (catalog.mods || []).some((entry) => Boolean(entry.enabled) !== Boolean(initialEnabledById.get(entry.id)));

    /** @param {unknown} str */
    const escapeHtml = (str) =>
        String(str)
            .replaceAll("&", "&amp;")
            .replaceAll("<", "&lt;")
            .replaceAll(">", "&gt;")
            .replaceAll('"', "&quot;");

    const renderUpdateNotice = () => {
        const hasLoaderUpdate = Boolean(updateStatus && updateStatus.updateAvailable && updateStatus.latestVersion);
        const modUpdateCount = modUpdates.length;
        const hasModUpdates = modUpdateCount > 0;
        const hasAnyUpdate = hasLoaderUpdate || hasModUpdates;
        const loaderMessage = hasLoaderUpdate
            ? `Modloader v${updateStatus?.latestVersion} is available (running v${updateStatus?.currentVersion || "?"}). Close Trafficity and click Update Now in the Mod Manager.`
            : "";
        const modSummary = hasModUpdates
            ? modUpdates.map((u) => `${u.name || u.id} v${u.currentVersion} → v${u.latestVersion}`).join(", ")
            : "";
        const modMessage = hasModUpdates
            ? `${modUpdateCount} mod update${modUpdateCount === 1 ? "" : "s"} available in the Mod Manager Registry tab: ${modSummary}.`
            : "";
        const bannerMessage = [loaderMessage, modMessage].filter(Boolean).join(" ");

        const root = document.getElementById("trafficity-mod-manager-root");
        if (root) {
            const pill = /** @type {HTMLElement | null} */ (root.querySelector("#tmod-pill"));
            if (pill) {
                if (hasLoaderUpdate && hasModUpdates) {
                    pill.title = `Open Mod Manager (F9) - Modloader v${updateStatus?.latestVersion} and ${modUpdateCount} mod update${modUpdateCount === 1 ? "" : "s"} available`;
                } else if (hasLoaderUpdate) {
                    pill.title = `Open Mod Manager (F9) - Modloader v${updateStatus?.latestVersion} available`;
                } else if (hasModUpdates) {
                    pill.title = `Open Mod Manager (F9) - ${modUpdateCount} mod update${modUpdateCount === 1 ? "" : "s"} available`;
                } else {
                    pill.title = "Open Mod Manager (F9)";
                }
                if (pill.classList && typeof pill.classList.toggle === "function") {
                    pill.classList.toggle("tmod-has-update", hasAnyUpdate);
                }
            }
            const pillTrack = /** @type {HTMLElement | null} */ (root.querySelector("#tmod-pill-track"));
            if (pillTrack) {
                if (hasAnyUpdate) {
                    const beltLabel = hasLoaderUpdate && hasModUpdates
                        ? `Mods (${enabledMods.length}) • Update v${updateStatus?.latestVersion} + ${modUpdateCount} mod${modUpdateCount === 1 ? "" : "s"}`
                        : hasLoaderUpdate
                            ? `Mods (${enabledMods.length}) • Update v${updateStatus?.latestVersion}`
                            : `Mods (${enabledMods.length}) • ${modUpdateCount} mod update${modUpdateCount === 1 ? "" : "s"}`;
                    const escaped = escapeHtml(beltLabel);
                    pillTrack.innerHTML = `<span class="tmod-pill-copy">${escaped}</span><span class="tmod-pill-copy" aria-hidden="true">${escaped}</span>`;
                } else {
                    pillTrack.textContent = `Mods (${enabledMods.length})`;
                }
            }
            const banner = /** @type {HTMLElement | null} */ (root.querySelector("#tmod-update-banner"));
            if (banner) {
                banner.textContent = bannerMessage;
                banner.style.display = hasAnyUpdate ? "block" : "none";
            }
        }

        const vmn = document.getElementById("tmod-version-mismatch-notice");
        if (vmn) {
            const hint = /** @type {HTMLElement | null} */ (vmn.querySelector("#tmod-vmn-update-hint"));
            if (hint) {
                hint.textContent = loaderMessage;
                hint.style.display = hasLoaderUpdate ? "block" : "none";
            }
        }
    };

    /** @param {boolean} [forceRefresh] */
    const fetchModUpdates = async (forceRefresh = false) => {
        if (typeof fetch !== "function") return;
        try {
            const res = await fetch(forceRefresh ? "/api/mod-updates?refresh=1" : "/api/mod-updates");
            if (!res || !res.ok) return;
            const data = await res.json();
            if (data && data.ok === true && Array.isArray(data.updates)) {
                modUpdates = data.updates;
                renderManager();
            }
        } catch {
            // Offline or registry unreachable; keep UI quiet.
        }
    };

    const renderManager = () => {
        const root = document.getElementById("trafficity-mod-manager-root");
        if (!root) return;

        renderUpdateNotice();

        const drawer = /** @type {HTMLElement | null} */ (root.querySelector("#tmod-drawer"));
        if (!drawer) return;
        drawer.style.display = drawerOpen ? "flex" : "none";

        const list = /** @type {HTMLElement | null} */ (root.querySelector("#tmod-list"));
        const restartBanner = /** @type {HTMLElement | null} */ (root.querySelector("#tmod-restart-banner"));
        if (!list || !restartBanner) return;
        restartBanner.style.display = hasPendingModToggle() ? "flex" : "none";

        if (!catalog.mods || catalog.mods.length === 0) {
            list.innerHTML = `<div class="tmod-empty">No mods found in:<br><code>${escapeHtml(catalog.modsDir || "")}</code><br><br>Drop a mod folder containing <code>mod.json</code> there and click Reload.</div>`;
            return;
        }

        list.innerHTML = catalog.mods
            .map((mod) => {
                const warn = dependencyWarnings.get(mod.id);
                const modUpdate = modUpdates.find((entry) => entry.id === mod.id);
                const updateBadge = modUpdate
                    ? `<span class="tmod-badge tmod-badge-update">Update v${escapeHtml(modUpdate.latestVersion)}</span>`
                    : "";
                const deps = [...(mod.dependencies || []), ...(mod.optionalDependencies || [])];
                const depBadge = deps.length > 0 ? `<span class="tmod-badge">${deps.length} dep${deps.length === 1 ? "" : "s"}</span>` : "";
                const loaderBadge = mod.modloaderVersion
                    ? `<span class="tmod-badge">Loader ${escapeHtml(mod.modloaderVersion)}</span>`
                    : "";
                return `
                    <div class="tmod-item ${mod.error || warn ? "tmod-error" : ""}">
                        <div class="tmod-item-info" style="flex:1;min-width:0;">
                            <div class="tmod-item-title">
                                <strong>${escapeHtml(mod.name)}</strong>
                                <span class="tmod-ver">v${escapeHtml(mod.version)}</span>
                                ${updateBadge}
                                ${loaderBadge}
                                ${depBadge}
                            </div>
                            ${mod.author ? `<div class="tmod-author">by ${escapeHtml(mod.author)}</div>` : ""}
                            ${mod.forkedFrom ? `<div class="tmod-author" style="color:#93c5fd">Forked from ${escapeHtml(mod.forkedFrom.name || mod.forkedFrom.id)} v${escapeHtml(mod.forkedFrom.version || "1.0.0")}</div>` : ""}
                            ${mod.description ? `<div class="tmod-desc">${escapeHtml(mod.description)}</div>` : ""}
                            ${warn ? `<div class="tmod-desc" style="color:#fca5a5">${escapeHtml(warn)}</div>` : ""}
                        </div>
                        <label class="tmod-switch">
                            <input type="checkbox" data-mod-id="${escapeHtml(mod.id)}" ${mod.enabled ? "checked" : ""} ${mod.error ? "disabled" : ""}>
                            <span class="tmod-slider"></span>
                        </label>
                    </div>
                `;
            })
            .join("");

        for (const checkbox of list.querySelectorAll("input[type='checkbox'][data-mod-id]")) {
            checkbox.addEventListener("change", async (event) => {
                const input = /** @type {HTMLInputElement | null} */ (event.target);
                if (!input) return;
                const id = input.getAttribute("data-mod-id");
                const enabled = input.checked;
                await fetch("/api/mods/toggle", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ id, enabled }),
                });
                const target = catalog.mods.find((entry) => entry.id === id);
                if (target) target.enabled = enabled;
                renderManager();
            });
        }
    };

    const toggleManagerDrawer = () => {
        drawerOpen = !drawerOpen;
        renderManager();
    };

    const mountManagerUi = () => {
        if (document.getElementById("trafficity-mod-manager-root")) return;

        const style = document.createElement("style");
        style.textContent = `
            #trafficity-mod-manager-root { position: fixed; inset: 0; pointer-events: none; font-family: system-ui, -apple-system, sans-serif; }
            #tmod-pill-dock { position: fixed; right: 14px; bottom: 14px; z-index: 999990; display: flex; flex-direction: row-reverse; align-items: center; gap: 8px; pointer-events: none; }
            #tmod-pill { pointer-events: auto; position: relative; flex-shrink: 0; background: rgba(18, 22, 30, 0.88); color: #f3f6fc; border: 1px solid rgba(255,255,255,0.16); border-radius: 999px; padding: 6px 12px; font-size: 12px; font-weight: 600; cursor: pointer; backdrop-filter: blur(8px); box-shadow: 0 4px 16px rgba(0,0,0,0.35); display: inline-flex; align-items: center; }
            #tmod-pill:hover { background: rgba(34, 42, 58, 0.96); }
            #tmod-pill.tmod-has-update { background: rgba(6, 95, 70, 0.92); border-color: #10b981; color: #ecfdf5; animation: tmod-update-aura 2.4s ease-out infinite; }
            #tmod-pill.tmod-has-update:hover { background: rgba(4, 120, 87, 0.96); }
            .tmod-pill-viewport { display: inline-block; overflow: hidden; white-space: nowrap; max-width: 56px; vertical-align: bottom; }
            .tmod-pill-track { display: inline-flex; align-items: center; white-space: nowrap; }
            #tmod-pill.tmod-has-update .tmod-pill-track { animation: tmod-pill-belt 6s linear infinite; }
            .tmod-pill-copy { display: inline-block; padding-right: 18px; }
            @keyframes tmod-update-aura {
                0% { box-shadow: 0 0 0 0 rgba(16, 185, 129, 0.7), 0 4px 16px rgba(0,0,0,0.35); }
                70% { box-shadow: 0 0 0 8px rgba(16, 185, 129, 0), 0 4px 16px rgba(0,0,0,0.35); }
                100% { box-shadow: 0 0 0 0 rgba(16, 185, 129, 0), 0 4px 16px rgba(0,0,0,0.35); }
            }
            @keyframes tmod-pill-belt {
                0%, 33.33% { transform: translateX(0); }
                100% { transform: translateX(-50%); }
            }
            #tmod-drawer { pointer-events: auto; position: fixed; right: 14px; bottom: 52px; z-index: 999999; width: 380px; max-height: 72vh; background: rgba(18, 22, 30, 0.96); color: #f3f6fc; border: 1px solid rgba(255,255,255,0.16); border-radius: 12px; display: none; flex-direction: column; overflow: hidden; box-shadow: 0 16px 40px rgba(0,0,0,0.55); backdrop-filter: blur(12px); }
            .tmod-header { flex-shrink: 0; display: flex; align-items: center; justify-content: space-between; padding: 12px 14px; border-bottom: 1px solid rgba(255,255,255,0.1); }
            .tmod-header h3 { margin: 0; font-size: 14px; font-weight: 700; }
            .tmod-actions { flex-shrink: 0; display: flex; gap: 6px; padding: 10px 14px; border-bottom: 1px solid rgba(255,255,255,0.08); }
            .tmod-btn { background: rgba(255,255,255,0.1); color: #f3f6fc; border: 1px solid rgba(255,255,255,0.14); border-radius: 6px; padding: 6px 10px; font-size: 12px; cursor: pointer; }
            .tmod-btn:hover { background: rgba(255,255,255,0.18); }
            .tmod-btn-primary { background: #3b82f6; border-color: #3b82f6; color: #fff; font-weight: 600; }
            .tmod-btn-primary:hover { background: #2563eb; }
            #tmod-restart-banner { flex-shrink: 0; display: none; align-items: center; justify-content: space-between; padding: 8px 14px; background: rgba(245, 158, 11, 0.18); border-bottom: 1px solid rgba(245, 158, 11, 0.35); font-size: 12px; color: #fde68a; }
            #tmod-update-banner { flex-shrink: 0; display: none; padding: 8px 14px; background: rgba(16, 185, 129, 0.16); border-bottom: 1px solid rgba(16, 185, 129, 0.35); font-size: 11px; line-height: 1.4; color: #a7f3d0; }
            #tmod-path-banner { flex-shrink: 0; display: none; flex-direction: column; gap: 6px; padding: 8px 14px; background: rgba(59, 130, 246, 0.14); border-bottom: 1px solid rgba(59, 130, 246, 0.3); font-size: 11px; color: #dbeafe; }
            #tmod-path-banner code { background: rgba(0,0,0,0.35); padding: 3px 6px; border-radius: 4px; word-break: break-all; user-select: text; }
            #tmod-list { flex: 1 1 auto; min-height: 0; overflow-y: auto; scrollbar-gutter: stable; padding: 10px 14px; display: flex; flex-direction: column; gap: 10px; }
            #tmod-list::-webkit-scrollbar { width: 8px; }
            #tmod-list::-webkit-scrollbar-track { background: rgba(255,255,255,0.04); border-radius: 4px; }
            #tmod-list::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.24); border-radius: 4px; }
            #tmod-list::-webkit-scrollbar-thumb:hover { background: rgba(255,255,255,0.38); }
            .tmod-empty { font-size: 12px; color: #94a3b8; line-height: 1.5; }
            .tmod-empty code { background: rgba(255,255,255,0.08); padding: 1px 4px; border-radius: 4px; word-break: break-all; }
            .tmod-item { flex-shrink: 0; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px; border-radius: 8px; background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.08); }
            .tmod-item.tmod-error { border-color: rgba(239, 68, 68, 0.5); }
            .tmod-item-title { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: 13px; }
            .tmod-ver, .tmod-author { font-size: 11px; color: #94a3b8; }
            .tmod-desc { font-size: 12px; color: #cbd5e1; margin-top: 4px; }
            .tmod-badge { font-size: 10px; background: rgba(59, 130, 246, 0.25); color: #93c5fd; padding: 1px 6px; border-radius: 999px; }
            .tmod-badge-update { background: rgba(16, 185, 129, 0.22); color: #6ee7b7; border: 1px solid rgba(16, 185, 129, 0.45); }
            .tmod-switch { position: relative; display: inline-block; width: 38px; height: 22px; flex-shrink: 0; }
            .tmod-switch input { opacity: 0; width: 0; height: 0; }
            .tmod-slider { position: absolute; cursor: pointer; inset: 0; background: #475569; border-radius: 22px; transition: 0.15s; }
            .tmod-slider:before { content: ""; position: absolute; height: 16px; width: 16px; left: 3px; bottom: 3px; background: white; border-radius: 50%; transition: 0.15s; }
            .tmod-switch input:checked + .tmod-slider { background: #3b82f6; }
            .tmod-switch input:checked + .tmod-slider:before { transform: translateX(16px); }
            .tmod-slot-badge { position: absolute; top: 3px; left: 4px; pointer-events: none; z-index: 2; font-size: 10px; font-weight: 700; line-height: 1; padding: 1px 4px; border-radius: 4px; background: rgba(18, 22, 30, 0.78); color: #f8fafc; }
            .tmod-hint-badge { position: absolute; bottom: 2px; right: 3px; pointer-events: none; z-index: 2; font-size: 9px; font-weight: 600; line-height: 1; padding: 1px 3px; border-radius: 3px; background: rgba(18, 22, 30, 0.72); color: #e2e8f0; }
        `;
        document.head.appendChild(style);

        const root = document.createElement("div");
        root.id = "trafficity-mod-manager-root";
        isolateUiElement(root);
        root.innerHTML = `
            <div id="tmod-pill-dock">
                <button id="tmod-pill" title="Open Mod Manager (F9)"><span class="tmod-pill-viewport"><span class="tmod-pill-track" id="tmod-pill-track">Mods (${enabledMods.length})</span></span></button>
            </div>
            <div id="tmod-drawer">
                <div class="tmod-header">
                    <h3>Trafficity Mod Manager</h3>
                    <button class="tmod-btn" id="tmod-close">Close (F9)</button>
                </div>
                <div class="tmod-actions">
                    <button class="tmod-btn" id="tmod-open-folder">Open Mods Folder</button>
                    <button class="tmod-btn" id="tmod-refresh">Refresh</button>
                    <button class="tmod-btn tmod-btn-primary" id="tmod-reload">Reload Game</button>
                </div>
                <div id="tmod-restart-banner">
                    <span>Mod changes apply after reload.</span>
                    <button class="tmod-btn tmod-btn-primary" id="tmod-reload-banner">Reload Now</button>
                </div>
                <div id="tmod-update-banner"></div>
                <div id="tmod-path-banner">
                    <span id="tmod-path-label">Mods folder:</span>
                    <code id="tmod-path-value"></code>
                    <div><button class="tmod-btn" id="tmod-copy-path">Copy Path</button></div>
                </div>
                <div id="tmod-list"></div>
            </div>
        `;
        document.body.appendChild(root);

        const pillDock = root.querySelector("#tmod-pill-dock");
        if (pillDock && typeof document.querySelectorAll === "function") {
            for (const docked of document.querySelectorAll('[data-tmod-dock="pill"]')) {
                if (docked.parentElement !== pillDock) {
                    pillDock.appendChild(docked);
                }
            }
        }

        root.querySelector("#tmod-pill")?.addEventListener("click", toggleManagerDrawer);
        root.querySelector("#tmod-close")?.addEventListener("click", toggleManagerDrawer);
        /**
         * @param {string} label
         * @param {string} targetPath
         */
        const showPathBanner = (label, targetPath) => {
            const banner = /** @type {HTMLElement | null} */ (root.querySelector("#tmod-path-banner"));
            const labelEl = root.querySelector("#tmod-path-label");
            const valueEl = root.querySelector("#tmod-path-value");
            if (labelEl) labelEl.textContent = label;
            if (valueEl) valueEl.textContent = targetPath;
            if (banner) banner.style.display = "flex";
        };
        root.querySelector("#tmod-copy-path")?.addEventListener("click", async () => {
            const val = root.querySelector("#tmod-path-value")?.textContent;
            if (val && navigator.clipboard) {
                await navigator.clipboard.writeText(val);
            }
        });
        root.querySelector("#tmod-open-folder")?.addEventListener("click", async () => {
            if (window.trafficityDesktop && typeof window.trafficityDesktop.openModsFolder === "function") {
                const res = await window.trafficityDesktop.openModsFolder();
                if (res && typeof res === "object" && !res.ok) {
                    const targetPath = res.hostPath || res.modsDir || catalog.modsDir;
                    const label = res.wine
                        ? "Proton/Wine cannot open Linux file manager directly. Mods folder:"
                        : `Could not open folder (${res.error || "unknown error"}). Path:`;
                    showPathBanner(label, targetPath);
                }
            } else if (catalog.modsDir) {
                showPathBanner("Mods folder:", catalog.modsDir);
            }
        });
        root.querySelector("#tmod-refresh")?.addEventListener("click", async () => {
            const res = await fetch("/api/mods");
            if (res.ok) {
                catalog = await res.json();
                renderManager();
            }
            await fetchModUpdates(true);
        });
        const doReload = () => {
            if (window.trafficityDesktop && typeof window.trafficityDesktop.reloadGame === "function") {
                window.trafficityDesktop.reloadGame();
            } else {
                window.location.reload();
            }
        };
        root.querySelector("#tmod-reload")?.addEventListener("click", doReload);
        root.querySelector("#tmod-reload-banner")?.addEventListener("click", doReload);

        renderManager();
        maybeShowGameVersionNotice();
        if (typeof fetch === "function") {
            fetch("/api/update-status")
                .then((res) => (res && res.ok ? res.json() : null))
                .then((data) => {
                    if (data && typeof data === "object") {
                        updateStatus = data;
                        renderUpdateNotice();
                    }
                })
                .catch(() => {});
            fetchModUpdates(false);
        }
    };

    const maybeShowGameVersionNotice = () => {
        const running = typeof catalog.gameRelease === "string" ? catalog.gameRelease.trim() : "";
        const tested =
            typeof catalog.testedGameRelease === "string" && catalog.testedGameRelease.trim()
                ? catalog.testedGameRelease.trim()
                : TESTED_GAME_RELEASE;
        if (!running || running === tested) return;
        if (!document.body || document.getElementById("tmod-version-mismatch-notice")) return;

        const dismissKey = `tmod-dismissed-game-release:${running}`;
        try {
            if (typeof localStorage !== "undefined" && localStorage.getItem(dismissKey) === "1") {
                return;
            }
        } catch {
            // Ignore storage access errors
        }

        if (!document.getElementById("tmod-vmn-style")) {
            const st = document.createElement("style");
            st.id = "tmod-vmn-style";
            st.textContent = `
                #tmod-version-mismatch-notice {
                    --vmn-bg: #eab808;
                    --vmn-fg: #0b0b0b;
                    --vmn-fg-muted: rgba(11, 11, 11, 0.82);
                    --vmn-border: #0b0b0b;
                    --vmn-btn-bg: #0b0b0b;
                    --vmn-btn-fg: #eab808;
                    --vmn-modal-bg: #111111;
                    --vmn-modal-fg: #fef9c3;
                    position: fixed;
                    inset: 0;
                    z-index: 2147483647;
                    display: flex;
                    align-items: center;
                    justify-content: center;
                    background: var(--vmn-bg);
                    color: var(--vmn-fg);
                    font-family: var(--font-family, "Lexend", "Geologica", sans-serif);
                    border-radius: 0;
                    box-sizing: border-box;
                    overflow: hidden;
                }
                html.dark-mode #tmod-version-mismatch-notice {
                    --vmn-bg: #4e3f07;
                    --vmn-fg: #fef9c3;
                    --vmn-fg-muted: rgba(254, 249, 195, 0.84);
                    --vmn-border: #fef08a;
                    --vmn-btn-bg: #fef08a;
                    --vmn-btn-fg: #1a1503;
                    --vmn-modal-bg: #231c03;
                    --vmn-modal-fg: #fef9c3;
                }
                #tmod-version-mismatch-notice button {
                    font-family: var(--font-family, "Lexend", "Geologica", sans-serif);
                    border-radius: 0;
                }
            `;
            document.head.appendChild(st);
        }

        const overlay = document.createElement("div");
        overlay.id = "tmod-version-mismatch-notice";
        isolateUiElement(overlay);
        overlay.innerHTML = `
            <div style="position:fixed;top:28px;right:36px;text-align:right;font-size:18px;line-height:1.45;border-right:4px solid var(--vmn-border);padding-right:16px;font-family:ui-monospace,SFMono-Regular,Consolas,monospace;">
                <div style="font-weight:800;letter-spacing:0.06em;text-transform:uppercase;font-size:14px;color:var(--vmn-fg-muted);">VERSION MISMATCH</div>
                <div>RUNNING: <strong id="tmod-vmn-running"></strong></div>
                <div>VERIFIED: <strong id="tmod-vmn-tested"></strong></div>
            </div>
            <div style="width:45vw;min-width:620px;max-width:960px;height:55vh;min-height:440px;transform:translate(-2vw,-2vh);display:flex;flex-direction:column;justify-content:space-between;align-items:flex-start;text-align:left;box-sizing:border-box;">
                <div>
                    <h1 style="margin:0 0 24px 0;font-size:72px;line-height:0.95;font-weight:700;letter-spacing:-0.03em;color:var(--vmn-fg);border-radius:0;">
                        Modloader Version Mismatch
                    </h1>
                    <p style="margin:0;font-size:21px;line-height:1.5;max-width:680px;color:var(--vmn-fg-muted);font-weight:400;">
                        Trafficity is running a game update that this modloader patch was not verified for.
                        Mods may behave unexpectedly, break UI panels, or fail to load until the modloader is updated for this game build.
                        Check for a Trafficity Mod Manager update or restore vanilla if you run into issues.
                    </p>
                    <div id="tmod-vmn-update-hint" style="display:none;margin-top:14px;font-size:16px;font-weight:600;border-left:4px solid var(--vmn-border);padding-left:12px;"></div>
                </div>
                <div style="align-self:flex-end;display:flex;gap:16px;align-items:center;margin-top:28px;">
                    <button type="button" id="tmod-vmn-close-game" style="background:transparent;color:var(--vmn-fg);border:3px solid var(--vmn-border);padding:14px 26px;font-size:32px;font-weight:700;letter-spacing:-0.02em;cursor:pointer;line-height:1.05;">
                        Close Game
                    </button>
                    <button type="button" id="tmod-vmn-continue" style="background:var(--vmn-btn-bg);color:var(--vmn-btn-fg);border:3px solid var(--vmn-border);padding:14px 28px;font-size:36px;font-weight:700;letter-spacing:-0.02em;cursor:pointer;line-height:1.05;">
                        Continue Anyway
                    </button>
                </div>
            </div>
            <div id="tmod-vmn-confirm" style="display:none;position:fixed;inset:0;background:rgba(0,0,0,0.72);align-items:center;justify-content:center;z-index:2;">
                <div style="background:var(--vmn-modal-bg);color:var(--vmn-modal-fg);border:3px solid var(--vmn-border);border-radius:0;padding:32px 36px;max-width:540px;width:90%;box-sizing:border-box;">
                    <div style="font-size:34px;font-weight:700;letter-spacing:-0.02em;margin-bottom:12px;">Continue on unverified build?</div>
                    <p style="margin:0 0 22px 0;font-size:18px;line-height:1.45;color:rgba(254,249,195,0.85);">
                        Some mods or hooks may misbehave until updated for this Trafficity version.
                    </p>
                    <label style="display:flex;align-items:center;gap:12px;font-size:18px;margin-bottom:28px;cursor:pointer;user-select:none;">
                        <input type="checkbox" id="tmod-vmn-dont-show" style="width:22px;height:22px;accent-color:#eab808;border-radius:0;" />
                        I'm sure, don't show again for this game build
                    </label>
                    <div style="display:flex;gap:12px;justify-content:flex-end;">
                        <button type="button" id="tmod-vmn-confirm-cancel" style="background:transparent;color:var(--vmn-modal-fg);border:2px solid var(--vmn-modal-fg);padding:12px 22px;font-size:22px;font-weight:600;cursor:pointer;">
                            Back
                        </button>
                        <button type="button" id="tmod-vmn-confirm-ok" style="background:#eab808;color:#0b0b0b;border:2px solid #eab808;padding:12px 26px;font-size:22px;font-weight:700;cursor:pointer;">
                            Continue
                        </button>
                    </div>
                </div>
            </div>
        `;
        const runEl = overlay.querySelector("#tmod-vmn-running");
        const testedEl = overlay.querySelector("#tmod-vmn-tested");
        if (runEl) runEl.textContent = running;
        if (testedEl) testedEl.textContent = tested;
        renderUpdateNotice();

        const confirmModal = /** @type {HTMLElement | null} */ (overlay.querySelector("#tmod-vmn-confirm"));

        const dismiss = () => {
            const cb = /** @type {HTMLInputElement | null} */ (overlay.querySelector("#tmod-vmn-dont-show"));
            if (cb && cb.checked) {
                try {
                    if (typeof localStorage !== "undefined") localStorage.setItem(dismissKey, "1");
                } catch {
                    // Ignore storage access errors
                }
            }
            overlay.remove();
        };

        overlay.querySelector("#tmod-vmn-continue")?.addEventListener("click", () => {
            if (confirmModal) confirmModal.style.display = "flex";
        });
        overlay.querySelector("#tmod-vmn-confirm-cancel")?.addEventListener("click", () => {
            if (confirmModal) confirmModal.style.display = "none";
        });
        overlay.querySelector("#tmod-vmn-confirm-ok")?.addEventListener("click", () => dismiss());
        overlay.querySelector("#tmod-vmn-close-game")?.addEventListener("click", () => {
            window.close();
        });
        document.body.appendChild(overlay);
    };

    if (document.readyState === "loading") {
        window.addEventListener("DOMContentLoaded", () => {
            loadModAssets();
            mountManagerUi();
        }, { once: true });
    } else {
        loadModAssets();
        mountManagerUi();
    }
})();
