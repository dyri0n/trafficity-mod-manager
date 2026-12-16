const MOD_ID = "dev-bridge";

const DEFAULTS = {
    capture_console: true,
    allow_eval: true,
    poll_interval_ms: 250,
};

/**
 * Safely converts arbitrary JS values (including circular objects, Errors, TypedArrays, and DOM nodes)
 * into a JSON-serializable representation.
 * @param {unknown} value
 * @param {number} [maxDepth]
 * @returns {unknown}
 */
export const toJsonSafe = (value, maxDepth = 4) => {
    const seen = new WeakSet();
    /**
     * @param {unknown} val
     * @param {number} depth
     * @returns {unknown}
     */
    const walk = (val, depth) => {
        if (val === null || val === undefined) return val;
        const t = typeof val;
        if (t === "string" || t === "number" || t === "boolean") return val;
        if (t === "bigint") return `${val}n`;
        if (t === "symbol") return String(val);
        if (t === "function") return `[Function: ${/** @type {{ name?: string }} */ (val).name || "anonymous"}]`;
        if (val instanceof Error) {
            return { name: val.name, message: val.message, stack: val.stack };
        }
        if (ArrayBuffer.isView(val)) {
            const arr = /** @type {ArrayLike<number>} */ (/** @type {unknown} */ (val));
            return `[${val.constructor?.name || "TypedArray"}(${arr.length})]`;
        }
        if (typeof Element !== "undefined" && val instanceof Element) {
            return `<${val.tagName.toLowerCase()}${val.id ? `#${val.id}` : ""}>`;
        }
        if (depth >= maxDepth) {
            return Array.isArray(val) ? `[Array(${val.length})]` : "[Object]";
        }
        if (typeof val === "object") {
            if (seen.has(val)) return "[Circular]";
            seen.add(val);
            if (Array.isArray(val)) {
                return val.slice(0, 100).map((item) => walk(item, depth + 1));
            }
            if (val instanceof Map) {
                return `[Map(${val.size})]`;
            }
            if (val instanceof Set) {
                return `[Set(${val.size})]`;
            }
            /** @type {Record<string, unknown>} */
            const out = {};
            const keys = Object.keys(val);
            for (let i = 0; i < Math.min(keys.length, 60); i++) {
                const k = keys[i];
                try {
                    out[k] = walk(/** @type {Record<string, unknown>} */ (val)[k], depth + 1);
                } catch {
                    out[k] = "[Unreadable]";
                }
            }
            if (keys.length > 60) out.__truncatedKeys = keys.length - 60;
            return out;
        }
        return String(val);
    };
    return walk(value, 0);
};

/**
 * Formats console arguments into a single readable string.
 * @param {unknown[]} args
 * @returns {string}
 */
export const formatConsoleArgs = (args) =>
    args
        .map((arg) => {
            if (typeof arg === "string") return arg;
            const safe = toJsonSafe(arg);
            try {
                return JSON.stringify(safe);
            } catch {
                return String(arg);
            }
        })
        .join(" ");

const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;

/**
 * Evaluates a JS expression or statement block with `(mods, game)` in scope.
 * @param {string} code
 * @param {TrafficityModsApi} mods
 * @param {TrafficityGameFacade} game
 * @returns {Promise<{ ok: boolean, result?: unknown, error?: string }>}
 */
export const evaluateSnippet = async (code, mods, game) => {
    try {
        /** @type {((mods: TrafficityModsApi, game: TrafficityGameFacade) => Promise<unknown>)} */
        let fn;
        try {
            fn = new AsyncFunction("mods", "game", `"use strict"; return (${code});`);
        } catch {
            fn = new AsyncFunction("mods", "game", `"use strict"; ${code}`);
        }
        const raw = await fn(mods, game);
        return { ok: true, result: toJsonSafe(raw) };
    } catch (err) {
        return {
            ok: false,
            error: err instanceof Error ? `${err.name}: ${err.message}` : String(err),
        };
    }
};

/**
 * @param {TrafficityModsApi} mods
 * @param {TrafficityGameFacade} game
 */
export default function setupDevBridge(mods, game) {
    const cfg = mods.getConfig(MOD_ID, DEFAULTS);
    const captureConsole = cfg.capture_console !== false;
    const allowEval = cfg.allow_eval !== false;
    const pollIntervalMs = Math.max(50, Math.min(2000, Number(cfg.poll_interval_ms) || DEFAULTS.poll_interval_ms));

    let polling = false;

    /**
     * Announces bridge readiness to the local mod server.
     * Note: `runtime/loader.js` already captures console/window errors passively (`passive: true`);
     * omitting `passive: true` here tells `src/mod-api.cjs` to write `dev-bridge.json` for CLI/MCP tools.
     */
    const announceBridge = async () => {
        if (typeof fetch !== "function") return;
        try {
            await fetch("/api/dev/console/push", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    entries: [
                        {
                            ts: Date.now(),
                            level: "info",
                            text: formatConsoleArgs(["[dev-bridge] Active", { captureConsole, allowEval, pollIntervalMs }]),
                        },
                    ],
                }),
            });
        } catch {
            // Ignore transient startup disconnects
        }
    };

    const pollEval = async () => {
        if (!allowEval || polling || typeof fetch !== "function") return;
        polling = true;
        try {
            const res = await fetch("/api/dev/eval/poll");
            if (!res.ok) return;
            const data = /** @type {{ items?: Array<{ id: string, code: string }> }} */ (await res.json());
            for (const item of data.items || []) {
                const outcome = await evaluateSnippet(item.code, mods, game);
                await fetch("/api/dev/eval/result", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ id: item.id, ...outcome }),
                });
            }
        } catch {
            // ignore transient poll errors
        } finally {
            polling = false;
        }
    };

    void announceBridge();

    if (typeof setInterval === "function") {
        const timer = /** @type {number | { unref?: () => void }} */ (
            setInterval(() => {
                void pollEval();
            }, pollIntervalMs)
        );
        if (timer && typeof timer === "object" && typeof timer.unref === "function") {
            timer.unref();
        }
        if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
            window.addEventListener("beforeunload", () => clearInterval(/** @type {number} */ (timer)));
        }
    }
}
