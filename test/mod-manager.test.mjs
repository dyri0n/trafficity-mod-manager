import assert from "node:assert/strict";
import fs from "node:fs";
import fsp from "node:fs/promises";
import http from "node:http";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import asar from "@electron/asar";
import { inspectAsarStatus, patchAsar, patchMainSource, patchRouterSource, resolveDefaultAsarPath, restoreAsar, verifyRouterHooks } from "../src/patch.mjs";

const require = createRequire(import.meta.url);
const { createModRequestHandler } = require("../src/mod-api.cjs");

test("patchAsar patches mock app.asar idempotently and restoreAsar reverts it", async () => {
    const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), "tmod-patch-test-"));
    try {
        const srcDir = path.join(tmp, "src-asar");
        await fsp.mkdir(path.join(srcDir, "electron"), { recursive: true });
        await fsp.mkdir(path.join(srcDir, "dist"), { recursive: true });
        await fsp.mkdir(path.join(srcDir, "player-saves"), { recursive: true });

        await fsp.writeFile(
            path.join(srcDir, "electron", "static-server.js"),
            [
                'const http = require("node:http");',
                "const createRequestListener = (rootDir) => {",
                "    return async (req, res) => {",
                '        const url = new URL(req.url || "/", "http://127.0.0.1");',
                '        if (url.pathname.startsWith("/dev-saves/")) {',
                "            return;",
                "        }",
                "    };",
                "};",
            ].join("\n"),
        );

        await fsp.writeFile(
            path.join(srcDir, "electron", "preload.js"),
            [
                'contextBridge.exposeInMainWorld("trafficityDesktop", {',
                "    clearSteamAchievements: (names) => {",
                '        ipcRenderer.send("steam-clear-achievements", names);',
                "    },",
                "});",
            ].join("\n"),
        );

        await fsp.writeFile(
            path.join(srcDir, "electron", "main.js"),
            [
                'const { app, ipcMain, shell } = require("electron");',
                "const { getPlayerSavesDir } = require(\"../player-saves/store\");",
                "let mainWindow = null;",
                "const main = async () => {};",
                "main();",
            ].join("\n"),
        );

        await fsp.writeFile(
            path.join(srcDir, "dist", "index.html"),
            '<!DOCTYPE html><html><head></head><body><script type="module" src="/transit-city-game.abc.js"></script></body></html>',
        );

        const asarPath = path.join(tmp, "app.asar");
        await asar.createPackage(srcDir, asarPath);
        const origBytes = await fsp.readFile(asarPath);

        await patchAsar(asarPath);
        assert.equal(fs.existsSync(`${asarPath}.bak`), true);

        // Idempotent second run
        await patchAsar(asarPath);

        const verifyDir = path.join(tmp, "verify-asar");
        asar.extractAll(asarPath, verifyDir);

        const html = await fsp.readFile(path.join(verifyDir, "dist", "index.html"), "utf-8");
        assert.match(html, /<script src="\/mods-runtime\/loader\.js"><\/script>\s*<script type="module"/);
        assert.equal(fs.existsSync(path.join(verifyDir, "electron", "mod-api.cjs")), true);
        assert.equal(fs.existsSync(path.join(verifyDir, "electron", "mod-loader.js")), true);
        const modloaderVer = JSON.parse(
            await fsp.readFile(path.join(verifyDir, "electron", "modloader-version.json"), "utf-8"),
        );
        const rootPkg = JSON.parse(await fsp.readFile(path.resolve("package.json"), "utf-8"));
        assert.equal(modloaderVer.version, rootPkg.version);

        await restoreAsar(asarPath);
        const restoredBytes = await fsp.readFile(asarPath);
        assert.deepEqual(restoredBytes, origBytes);
    } finally {
        await fsp.rm(tmp, { recursive: true, force: true });
    }
});

test("mod-api serves mod catalog, toggles state, and blocks path traversal", async () => {
    const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), "tmod-api-test-"));
    const prevEnv = process.env.TRAFFICITY_MODS_DIR;
    const modsDir = path.join(tmp, "userData", "mods");
    process.env.TRAFFICITY_MODS_DIR = modsDir;

    try {
        const rootDir = path.join(tmp, "app");
        await fsp.mkdir(path.join(rootDir, "electron"), { recursive: true });
        await fsp.mkdir(path.join(rootDir, "dist"), { recursive: true });
        await fsp.writeFile(path.join(rootDir, "electron", "mod-loader.js"), "console.log('loader');");
        await fsp.writeFile(
            path.join(rootDir, "dist", "error-reporting.json"),
            JSON.stringify({ release: "trafficity@1.0.0+a7671b7e7a" }),
        );

        const modFolder = path.join(modsDir, "arrow-pan-mod");
        await fsp.mkdir(modFolder, { recursive: true });
        await fsp.writeFile(
            path.join(modFolder, "mod.json"),
            JSON.stringify({
                id: "arrow-pan-mod",
                name: "Arrow Pan",
                version: "1.0.0",
                entry: "mod.js",
            }),
        );
        await fsp.writeFile(path.join(modFolder, "mod.js"), "console.log('mod loaded');");
        await fsp.writeFile(
            path.join(modFolder, "settings.toml"),
            '# Keep comment\n[speed]\nlabel = "Speed"\ntype = "number"\nvalue = 2\n',
        );

        const handler = createModRequestHandler({
            rootDir,
            getPlayerSavesDir: async () => path.join(tmp, "userData", "saves"),
        });

        const server = http.createServer(async (req, res) => {
            const url = new URL(req.url || "/", "http://127.0.0.1");
            const handled = await handler(req, res, url);
            if (!handled) {
                res.statusCode = 404;
                res.end("not handled");
            }
        });

        await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
        const { port } = server.address();
        const baseUrl = `http://127.0.0.1:${port}`;

        try {
            // 1. Initial list (disabled by default) + gameRelease
            const listRes = await fetch(`${baseUrl}/api/mods`);
            assert.equal(listRes.status, 200);
            const listJson = await listRes.json();
            assert.equal(listJson.mods.length, 1);
            assert.equal(listJson.mods[0].enabled, false);
            assert.equal(listJson.mods[0].hasSettings, true);
            assert.equal(listJson.mods[0].config.speed, 2);
            assert.equal(listJson.gameRelease, "trafficity@1.0.0+a7671b7e7a");

            // 1b. Update settings.toml via POST /api/mods/config
            const cfgRes = await fetch(`${baseUrl}/api/mods/config`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ id: "arrow-pan-mod", config: { speed: 5 } }),
            });
            assert.equal(cfgRes.status, 200);
            const rawToml = await fsp.readFile(path.join(modFolder, "settings.toml"), "utf-8");
            assert.match(rawToml, /^# Keep comment/m);
            assert.match(rawToml, /^value = 5$/m);

            // 2. Toggle on (same-origin allowed, cross-origin blocked)
            const evilOriginRes = await fetch(`${baseUrl}/api/mods/toggle`, {
                method: "POST",
                headers: { "Content-Type": "application/json", Origin: "https://evil.example" },
                body: JSON.stringify({ id: "arrow-pan-mod", enabled: true }),
            });
            assert.equal(evilOriginRes.status, 403);

            const sameOriginRes = await fetch(`${baseUrl}/api/mods/toggle`, {
                method: "POST",
                headers: { "Content-Type": "application/json", Origin: baseUrl },
                body: JSON.stringify({ id: "arrow-pan-mod", enabled: true }),
            });
            assert.equal(sameOriginRes.status, 200);

            const toggleRes = await fetch(`${baseUrl}/api/mods/toggle`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ id: "arrow-pan-mod", enabled: true }),
            });
            assert.equal(toggleRes.status, 200);

            // 3. Enabled filter returns it
            const enabledRes = await fetch(`${baseUrl}/api/mods?enabled=1`);
            const enabledJson = await enabledRes.json();
            assert.equal(enabledJson.mods.length, 1);
            assert.equal(enabledJson.mods[0].id, "arrow-pan-mod");

            // 4. Loader & mod file served with COOP/COEP + Cache-Control: no-store headers
            const loaderRes = await fetch(`${baseUrl}/mods-runtime/loader.js`);
            assert.equal(loaderRes.status, 200);
            assert.equal(loaderRes.headers.get("cross-origin-embedder-policy"), "require-corp");
            assert.equal(loaderRes.headers.get("cache-control"), "no-store");

            const modJsRes = await fetch(`${baseUrl}/mods-runtime/mods/arrow-pan-mod/mod.js`);
            assert.equal(modJsRes.status, 200);
            assert.equal(modJsRes.headers.get("cache-control"), "no-store");
            assert.match(await modJsRes.text(), /mod loaded/);

            // 4b. Expanded MIME types (.wasm)
            await fsp.writeFile(path.join(modFolder, "helper.wasm"), Buffer.from([0x00, 0x61, 0x73, 0x6d]));
            const wasmRes = await fetch(`${baseUrl}/mods-runtime/mods/arrow-pan-mod/helper.wasm`);
            assert.equal(wasmRes.status, 200);
            assert.equal(wasmRes.headers.get("content-type"), "application/wasm");

            // 4c. Malformed JSON returns 400 JSON instead of unhandled exception
            const badJsonRes = await fetch(`${baseUrl}/api/mods/toggle`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: "{bad json",
            });
            assert.equal(badJsonRes.status, 400);
            const badJsonBody = await badJsonRes.json();
            assert.match(badJsonBody.error, /Invalid JSON/i);

            // 4d. Broken mod.json reports string `error` matching TrafficityCatalogMod
            const brokenDir = path.join(modsDir, "broken-mod");
            await fsp.mkdir(brokenDir, { recursive: true });
            await fsp.writeFile(path.join(brokenDir, "mod.json"), "{not-json");
            const brokenList = await (await fetch(`${baseUrl}/api/mods`)).json();
            const brokenEntry = brokenList.mods.find((m) => m.id === "broken-mod");
            assert.equal(typeof brokenEntry.error, "string");
            assert.match(brokenEntry.error, /Invalid mod\.json/);

            // 5. Path traversal blocked
            const traversalRes = await fetch(`${baseUrl}/mods-runtime/mods/arrow-pan-mod/../../mods-config.json`);
            assert.equal(traversalRes.status, 404);
        } finally {
            server.closeAllConnections?.();
            server.close();
        }
    } finally {
        if (prevEnv === undefined) delete process.env.TRAFFICITY_MODS_DIR;
        else process.env.TRAFFICITY_MODS_DIR = prevEnv;
        await fsp.rm(tmp, { recursive: true, force: true });
    }
});

test("loader cycleToolbeltSlot skips exhausted and disabled slots", async () => {
    const clicks = [];
    const makeBtn = (id, { selected = false, exhausted = false, disabled = false } = {}) => {
        const hostClasses = new Set(exhausted ? ["game-multi-button", "building-toolbar-button--exhausted"] : ["game-multi-button"]);
        const btnClasses = new Set(selected ? ["game-multi-button-option", "game-multi-button-option-selected"] : ["game-multi-button-option"]);
        const host = {
            classList: { contains: (c) => hostClasses.has(c) },
        };
        return {
            tagName: "BUTTON",
            disabled,
            classList: { contains: (c) => btnClasses.has(c) },
            closest: (sel) => (sel === ".game-multi-button" ? host : null),
            click: () => clicks.push(id),
        };
    };

    const slots = [
        makeBtn("road-1", { selected: true }),
        makeBtn("house-0", { exhausted: true }),
        makeBtn("mine-0", { disabled: true }),
        makeBtn("grid"),
    ];

    const row = {
        children: slots.map((btn) => ({
            tagName: "DIV",
            classList: { contains: () => false },
            querySelectorAll: () => [btn],
        })),
    };

    globalThis.XMLHttpRequest = class {
        open() {}
        send() {
            this.status = 200;
            this.responseText = JSON.stringify({ modsDir: "", mods: [] });
        }
    };
    globalThis.document = {
        readyState: "loading",
        querySelector: (sel) => (sel === ".road-toolbar-buttons-row" ? row : null),
    };
    globalThis.window = {
        addEventListener() {},
    };

    try {
        await import(`../runtime/loader.js?t=${Date.now()}`);
        const { game } = globalThis.window.TrafficityMods;
        const modApi = globalThis.window.TrafficityMods;

        assert.deepEqual(modApi.getConfig("nonexistent", { speed: 3, enabled: true }), { speed: 3, enabled: true });
        assert.equal(typeof modApi.defineMod((api) => api), "function");
        assert.equal(game.cycleToolbeltSlot(1), true);
        assert.deepEqual(clicks, ["grid"]);
    } finally {
        delete globalThis.window;
        delete globalThis.document;
        delete globalThis.XMLHttpRequest;
    }
});

test("patchRouterSource matches renamed minified identifiers across all required Router hooks", () => {
    const mockRouter = [
        "var g=globalThis,req=g.parcelRequireabcd,reg=req.register;",
        'r("lVhdV",function(m,ex){e(m.exports,"playUiSfx",()=>playFn);});',
        'r("f5Ojv",function(m,ex){e(m.exports,"rollBackLastConfirmInOpenGroup",()=>rbFn),e(m.exports,"undoLastAction",()=>undoFn);var p=i("c5qGK"),uh=i("duUfw");let valFn=(e,t,sub)=>"confirm"===sub.kind?1:0,appFn=(e,t,sub,d)=>{"confirm"===sub.kind?1:0};});',
        'fnQ=gs=>{gs.mouseIsDown||gs.isModalDialogOpen||(clr(gs),"undone"===(0,um.undoLastAction)(gs,depBag))};',
        'fn5=(ev,gs)=>{if(fn1(ev,gs),(0,wp.shouldBlockWorldPointer)(gs))return;if(1===ev.button){}};',
        'fn1=(ev,gs)=>{ev.shiftKey?gs.keysPressed.add("shift"):gs.keysPressed.delete("shift")};',
        'fnUdp=gs=>{q1=q2;try{innerUdp(gs)}catch(err){console.log("Failed to update draft lane preview:",err)}};',
        'r("aYVZj",function(m,ex){e(m.exports,"getIntersectionCenterFromRoadEnds",()=>icFn),e(m.exports,"getNearestLaneCreationPoint",()=>gnFn);',
        'return console.log("junction midpoint snap",{a:1});',
        "for(let k=1;k<=30;k++){if(prev&&(prev=(0,pt.getPreviousPoint)(ls,prev)),prev){let k=mk(gs,prev,ptObj.lanesWide,0);if(k&&okFn(gs,sp,k))return k}if(nxt&&(nxt=(0,pt.getNextPoint)(ls,nxt)),nxt){let k=mk(gs,nxt,ptObj.lanesWide,0);if(k&&okFn(gs,sp,k))return k}}});",
    ].join("\n");

    const patched = patchRouterSource(mockRouter);
    const check = verifyRouterHooks(patched);
    assert.equal(check.ok, true, `Missing hooks: ${check.missing.join(", ")}`);
    assert.equal(patched.includes("()=>appFn"), true);
    assert.equal(patched.includes("()=>valFn"), true);
    assert.equal(patched.includes("()=>undoFn"), true);
    assert.equal(patched.includes("globalThis.__trafficityRouterRequire=req;"), true);
    assert.equal(patched.includes("globalThis.__trafficityUndoDeps=depBag;"), true);
    assert.equal(patchRouterSource(patched), patched);
});

test("loader addOverlay isolates click/mousedown/wheel propagation", async () => {
    const elements = [];
    const fakeEl = () => {
        const el = {
            id: "",
            style: {},
            innerHTML: "",
            attached: new Map(),
            addEventListener(type, fn) {
                el.attached.set(type, fn);
            },
            querySelector: () => fakeEl(),
            querySelectorAll: () => [],
        };
        elements.push(el);
        return el;
    };
    globalThis.window = { addEventListener() {} };
    globalThis.document = {
        head: { appendChild() {} },
        body: { appendChild() {} },
        getElementById: () => null,
        createElement: () => fakeEl(),
    };
    globalThis.XMLHttpRequest = class {
        open() {}
        send() {
            this.status = 200;
            this.responseText = JSON.stringify({ mods: [], modsDir: "/tmp/mods" });
        }
    };

    try {
        await import(`../runtime/loader.js?t=${Date.now()}`);
        globalThis.window.TrafficityMods.addOverlay("iso-test", "<button>Hi</button>");
        const overlayHost = elements.find((e) => e.id === "tmod-overlay-iso-test");
        assert.ok(overlayHost);
        for (const evType of ["mousedown", "click", "wheel"]) {
            let stopped = false;
            overlayHost.attached.get(evType)({ stopPropagation() { stopped = true; } });
            assert.equal(stopped, true, `${evType} must stopPropagation`);
        }
    } finally {
        delete globalThis.window;
        delete globalThis.document;
        delete globalThis.XMLHttpRequest;
    }
});

test("loader game.UI_CONTAINERS, getUiContainer, and addOverlay({ slot }) mount and re-attach on remount", async () => {
    const makeEl = (tag = "div") => {
        const el = {
            tag,
            id: "",
            style: {},
            innerHTML: "",
            attrs: new Map(),
            children: [],
            parentElement: null,
            setAttribute(k, v) { this.attrs.set(k, String(v)); },
            getAttribute(k) { return this.attrs.get(k) ?? null; },
            addEventListener() {},
            querySelector: () => makeEl("div"),
            querySelectorAll: () => [],
            appendChild(child) {
                if (child.parentElement && Array.isArray(child.parentElement.children)) {
                    const idx = child.parentElement.children.indexOf(child);
                    if (idx !== -1) child.parentElement.children.splice(idx, 1);
                }
                child.parentElement = this;
                this.children.push(child);
                return child;
            },
        };
        return el;
    };

    let topRightContainer = null;
    let observerCallback = null;
    const body = makeEl("body");

    globalThis.window = { addEventListener() {} };
    globalThis.MutationObserver = class {
        constructor(cb) { observerCallback = cb; }
        observe() {}
        disconnect() {}
    };
    globalThis.document = {
        head: makeEl("head"),
        body,
        getElementById: () => null,
        querySelector: (sel) => (sel === ".top-right-controls" ? topRightContainer : null),
        createElement: (tag) => makeEl(tag),
    };
    globalThis.XMLHttpRequest = class {
        open() {}
        send() {
            this.status = 200;
            this.responseText = JSON.stringify({ mods: [], modsDir: "/tmp/mods" });
        }
    };

    try {
        await import(`../runtime/loader.js?t=${Date.now()}-slots`);
        const mods = globalThis.window.TrafficityMods;
        assert.equal(mods.game.UI_CONTAINERS["top-right"], ".top-right-controls");
        assert.equal(mods.game.getUiContainer("top-right"), null);

        // Mounted before .top-right-controls exists: stays detached (not dumped on body)
        const host = mods.addOverlay("slot-card", "<div>Card</div>", { slot: "top-right" });
        assert.ok(host);
        assert.equal(host.getAttribute("data-tmod-slot"), "top-right");
        assert.equal(host.style.pointerEvents, "auto");
        assert.equal(host.parentElement, null);
        assert.equal(body.children.includes(host), false);

        // Once React mounts .top-right-controls, MutationObserver attaches the overlay
        topRightContainer = makeEl("div");
        assert.equal(mods.game.getUiContainer("top-right"), topRightContainer);
        observerCallback();
        assert.equal(host.parentElement, topRightContainer);
        assert.equal(topRightContainer.children.includes(host), true);

        // If .top-right-controls remounts (e.g. menu -> new save), overlay re-attaches automatically
        const nextTopRight = makeEl("div");
        topRightContainer = nextTopRight;
        observerCallback();
        assert.equal(host.parentElement, nextTopRight);
        assert.equal(nextTopRight.children.includes(host), true);
    } finally {
        delete globalThis.window;
        delete globalThis.document;
        delete globalThis.XMLHttpRequest;
        delete globalThis.MutationObserver;
    }
});

const liveAsar = resolveDefaultAsarPath();
test("loader game.on emits ready, cursorModeChange, worldChange, and roadPlaced and unsubscribes cleanly", async () => {
    const winHandlers = new Map();
    let rafCallback = null;
    let cancelledRaf = false;
    const fakeEl = () => ({
        style: {},
        innerHTML: "",
        addEventListener() {},
        querySelector: () => fakeEl(),
        querySelectorAll: () => [],
    });

    globalThis.requestAnimationFrame = (cb) => {
        rafCallback = cb;
        return 42;
    };
    globalThis.cancelAnimationFrame = () => {
        cancelledRaf = true;
    };
    globalThis.window = {
        addEventListener(type, fn) {
            winHandlers.set(type, fn);
        },
    };
    globalThis.document = {
        head: { appendChild() {} },
        body: { appendChild() {} },
        getElementById: () => null,
        createElement: () => fakeEl(),
    };
    globalThis.XMLHttpRequest = class {
        open() {}
        send() {
            this.status = 200;
            this.responseText = JSON.stringify({ mods: [], modsDir: "/tmp/mods" });
        }
    };

    try {
        await import(`../runtime/loader.js?t=${Date.now()}`);
        const { game } = globalThis.window.TrafficityMods;
        const modApi = globalThis.window.TrafficityMods;

        assert.deepEqual(modApi.getConfig("nonexistent", { speed: 3, enabled: true }), { speed: 3, enabled: true });
        assert.equal(typeof modApi.defineMod((api) => api), "function");

        let readyCount = 0;
        const modes = [];
        const revs = [];
        const placed = [];

        const offReady = game.on("ready", () => { readyCount += 1; });
        const offMode = game.on("cursorModeChange", (m, prev) => modes.push([m, prev]));
        const offWorld = game.on("worldChange", (r, prev) => revs.push([r, prev]));
        const offPlaced = game.on("roadPlaced", (info) => placed.push(info));

        const entries = [];
        globalThis.__trafficityUndoModule = {};
        globalThis.__trafficityUndoHistory = { getUndoHistory: () => ({ entries }) };
        globalThis.__trafficityGameState = {
            cursorMode: { mode: "default" },
            saveState: { worldRevision: 1, cameraZoom: 2 },
            mapContainer: { position: { x: 100, y: 50 } },
        };

        assert.deepEqual(game.worldToScreen(10, 20), { x: 120, y: 90 });
        assert.deepEqual(game.screenToWorld(120, 90), { x: 10, y: 20 });

        winHandlers.get("trafficity:undo-ready")();
        assert.equal(readyCount, 1);

        // Late ready listener fires via microtask
        let lateReady = 0;
        game.on("ready", () => { lateReady += 1; });
        await new Promise((r) => setTimeout(r, 0));
        assert.equal(lateReady, 1);

        // Frame 1: baseline capture
        rafCallback();
        assert.deepEqual(modes, []);

        // Frame 2: mutate cursorMode, worldRevision, undo entries
        globalThis.__trafficityGameState.cursorMode.mode = "road placement";
        globalThis.__trafficityGameState.saveState.worldRevision = 2;
        entries.push({ subRecords: [] });
        rafCallback();

        assert.deepEqual(modes, [["road placement", "default"]]);
        assert.deepEqual(revs, [[2, 1]]);
        assert.deepEqual(placed, [{ entriesCount: 1, worldRevision: 2 }]);

        offReady();
        offMode();
        offWorld();
        offPlaced();
        assert.equal(cancelledRaf, true);
    } finally {
        delete globalThis.window;
        delete globalThis.document;
        delete globalThis.XMLHttpRequest;
        delete globalThis.requestAnimationFrame;
        delete globalThis.cancelAnimationFrame;
        delete globalThis.__trafficityUndoModule;
        delete globalThis.__trafficityUndoHistory;
        delete globalThis.__trafficityGameState;
    }
});

test("live Steam app.asar passes Router hook verification when installed", { skip: !fs.existsSync(liveAsar) }, () => {
    const status = inspectAsarStatus(liveAsar);
    assert.equal(status.found, true);
    assert.ok(status.routerFile);
    if (status.patched) {
        assert.equal(status.hooksOk, true, `Missing hooks: ${status.missingHooks.join(", ")}`);
    } else {
        const routerSrc = asar.extractFile(liveAsar, status.routerFile).toString("utf-8");
        const check = verifyRouterHooks(patchRouterSource(routerSrc));
        assert.equal(check.ok, true, `Missing hooks: ${check.missing.join(", ")}`);
    }
});

test("loader buildings.register wires CustomBuilding into Parcel definition/simulation modules", () => {
    const loaderSource = fs.readFileSync(path.resolve("runtime", "loader.js"), "utf-8");
    const defs = [];
    const routerModules = {
        "4nkf2": { BUILDING_DEFINITIONS: defs, getBuildingDefinition: (t) => { throw new Error(`missing ${t}`); }, getBuildingDefaultColor: () => "#888888" },
        aUbb1: { buildingDisplayName: (t) => t },
        "9nNmt": { getLocalisationLanguage: () => "en" },
        fFJcz: { getBuildingCarCountSpec: () => null, getResidentCarCountForResidentialBuildingType: () => 0, getTotalVehicleCountForBuildingType: () => 0 },
        jnB0a: { buildingHasGetVisitedNeed: () => false },
        "2cbpn": { getSatisfactionWeightForBuildingType: () => 15 },
    };
    const fakeWindow = {
        addEventListener: () => {},
        dispatchEvent: () => {},
        location: { origin: "http://127.0.0.1:1234" },
    };
    const fakeDoc = {
        readyState: "loading",
        head: { appendChild: () => {} },
        body: { appendChild: () => {} },
        getElementById: () => null,
        createElement: () => ({ style: {}, addEventListener: () => {}, querySelector: () => null, querySelectorAll: () => [] }),
    };
    class FakeXhr {
        open() {}
        send() { this.status = 200; this.responseText = JSON.stringify({ modsDir: "/tmp/mods", mods: [] }); }
    }
    const fn = new Function(
        "window",
        "document",
        "globalThis",
        "XMLHttpRequest",
        "Node",
        "requestAnimationFrame",
        "cancelAnimationFrame",
        loaderSource,
    );
    const fakeGlobal = {
        __trafficityUndoModule: {},
        __trafficityRouterRequire: (id) => routerModules[id] || null,
        dispatchEvent: () => {},
    };
    fn(fakeWindow, fakeDoc, fakeGlobal, FakeXhr, function FakeNode() {}, () => 1, () => {});

    const api = fakeWindow.TrafficityMods;
    assert.ok(api.buildings && typeof api.buildings.CustomBuilding === "function");
    assert.throws(() => new api.buildings.CustomBuilding({ type: "bad", buildingCategory: "spaceship" }), /Invalid buildingCategory/);

    const registered = api.buildings.register({
        type: "mod:test-tower",
        name: "Test Tower",
        buildingCategory: "office",
        width: 120,
        depth: 100,
        satisfactionWeight: 25,
    });
    assert.equal(registered.type, "mod:test-tower");
    assert.equal(defs.length, 1);
    assert.equal(routerModules["4nkf2"].getBuildingDefinition("mod:test-tower").width, 120);
    assert.equal(routerModules.aUbb1.buildingDisplayName("mod:test-tower"), "Test Tower");
    assert.equal(routerModules.jnB0a.buildingHasGetVisitedNeed("mod:test-tower"), true);
    assert.equal(routerModules["2cbpn"].getSatisfactionWeightForBuildingType("mod:test-tower"), 25);
    assert.equal(api.game.MODULES.BUILDING_DEFINITIONS, "4nkf2");
    assert.equal(api.game.requireModule("BUILDING_DEFINITIONS"), routerModules["4nkf2"]);
});

test("loader composable hooks, stacked tooltips, getCursorState, bindKey/onMouse unsubscribe, and addOverlay host return", async () => {
    const loaderSource = await fsp.readFile(path.resolve("runtime", "loader.js"), "utf-8");
    const winListeners = new Map();
    const fakeWindow = {
        addEventListener(type, fn) {
            if (!winListeners.has(type)) winListeners.set(type, new Set());
            winListeners.get(type).add(fn);
        },
        removeEventListener(type, fn) {
            winListeners.get(type)?.delete(fn);
        },
    };
    const elementsById = new Map();
    const fakeDoc = {
        readyState: "complete",
        head: { appendChild() {} },
        body: {
            appendChild(el) {
                if (el.id) elementsById.set(el.id, el);
            },
        },
        getElementById: (id) => elementsById.get(id) || null,
        createElement: (tag) => ({
            tagName: tag.toUpperCase(),
            id: "",
            style: {},
            innerHTML: "",
            addEventListener() {},
            replaceChildren() {},
            querySelector: () => ({ addEventListener() {}, style: {}, textContent: "" }),
            querySelectorAll: () => [],
        }),
    };
    class FakeXhr {
        open() {}
        send() {
            this.status = 200;
            this.responseText = JSON.stringify({ modsDir: "/tmp/mods", mods: [] });
        }
    }

    const snapMod = {
        getNearestLaneCreationPoint: (_gs, x, y) => ({ type: "absolute", x, y }),
    };
    const placementMod = {
        getRoadConstructionActionWithPlacement: (_gs, s, e) => ({ calls: ["base"], s, e }),
    };
    const tooltipMod = {
        BuildingTypeTooltip: (props) => ({ props: { children: [props.buildingDefinition.type] } }),
    };
    const jsxMod = {
        jsx: (type, props, key) => ({ type, props, key }),
    };
    const routerModules = {
        aYVZj: snapMod,
        hkRbw: placementMod,
        eAKuV: tooltipMod,
        ayMG0: jsxMod,
    };

    const fn = new Function(
        "window",
        "document",
        "globalThis",
        "XMLHttpRequest",
        "Node",
        "requestAnimationFrame",
        "cancelAnimationFrame",
        loaderSource,
    );
    const fakeGlobal = {
        __trafficityUndoModule: {},
        __trafficityGameState: { cursorMode: { mode: "road placement", startPoint: null } },
        __trafficityRouterRequire: (id) => routerModules[id] || null,
        dispatchEvent: () => {},
    };
    fn(fakeWindow, fakeDoc, fakeGlobal, FakeXhr, function FakeNode() {}, () => 1, () => {});

    const api = fakeWindow.TrafficityMods;
    const { game } = api;

    // 1. getCursorState
    assert.deepEqual(game.getCursorState(), { mode: "road placement", startPoint: null });

    // 2. Composable hookRoadSnap & hookRoadPlacement with 2 mods + unsubscribe
    const unsubSnap1 = game.hookRoadSnap((orig) => (gs, x, y) => {
        const res = orig(gs, x, y);
        return { ...res, x: res.x + 10 };
    });
    const unsubSnap2 = game.hookRoadSnap((orig) => (gs, x, y) => {
        const res = orig(gs, x, y);
        return { ...res, y: res.y + 20 };
    });
    assert.deepEqual(snapMod.getNearestLaneCreationPoint({}, 1, 2), { type: "absolute", x: 11, y: 22 });
    unsubSnap1();
    assert.deepEqual(snapMod.getNearestLaneCreationPoint({}, 1, 2), { type: "absolute", x: 1, y: 22 });
    unsubSnap2();
    assert.deepEqual(snapMod.getNearestLaneCreationPoint({}, 1, 2), { type: "absolute", x: 1, y: 2 });

    const unsubPlace1 = game.hookRoadPlacement((orig) => (gs, s, e) => {
        const r = orig(gs, s, e);
        return { ...r, calls: [...r.calls, "mod1"] };
    });
    const unsubPlace2 = game.hookRoadPlacement((orig) => (gs, s, e) => {
        const r = orig(gs, s, e);
        return { ...r, calls: [...r.calls, "mod2"] };
    });
    assert.deepEqual(placementMod.getRoadConstructionActionWithPlacement({}, "s", "e").calls, ["base", "mod1", "mod2"]);
    unsubPlace1();
    unsubPlace2();

    // 3. Stacked addBuildingTooltipLine from two mods
    game.addBuildingTooltipLine("eco-scrubber", "Line 1");
    game.addBuildingTooltipLine("eco-scrubber", () => "Line 2");
    await new Promise((r) => setTimeout(r, 0));
    const rendered = tooltipMod.BuildingTypeTooltip({ buildingDefinition: { type: "eco-scrubber" } });
    assert.equal(rendered.props.children.length, 3);
    assert.equal(rendered.props.children[1].props.children, "Line 1");
    assert.equal(rendered.props.children[2].props.children, "Line 2");

    // 4. bindKey & onMouse return unsubscribe functions
    let keyHits = 0;
    const unbindKey = api.bindKey("Alt+k", () => { keyHits += 1; });
    const keydownListener = [...winListeners.get("keydown")][0];
    keydownListener({ type: "keydown", code: "KeyK", key: "k", altKey: true, ctrlKey: false, shiftKey: false, metaKey: false, preventDefault() {}, stopImmediatePropagation() {} });
    assert.equal(keyHits, 1);
    unbindKey();
    keydownListener({ type: "keydown", code: "KeyK", key: "k", altKey: true, ctrlKey: false, shiftKey: false, metaKey: false, preventDefault() {}, stopImmediatePropagation() {} });
    assert.equal(keyHits, 1);

    let wheelHits = 0;
    const unbindWheel = api.onMouse("wheel", () => { wheelHits += 1; });
    assert.equal(winListeners.get("wheel").size, 1);
    unbindWheel();
    assert.equal(winListeners.get("wheel").size, 0);
    assert.equal(wheelHits, 0);

    // 5. addOverlay returns host element synchronously when document.body exists
    const host = api.addOverlay("test-hud", "<span>Hi</span>");
    assert.ok(host);
    assert.equal(host.id, "tmod-overlay-test-hud");
});

test("dev-bridge HTTP endpoints and MCP server handle console logs and eval round-trip", async () => {
    const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), "tmod-devbridge-test-"));
    const rootDir = path.join(tmp, "app");
    const savesDir = path.join(tmp, "userData", "saves");
    await fsp.mkdir(path.join(rootDir, "electron"), { recursive: true });
    await fsp.mkdir(path.join(rootDir, "dist"), { recursive: true });
    await fsp.writeFile(path.join(rootDir, "electron", "mod-loader.js"), "// loader\n");

    const handler = createModRequestHandler({ rootDir, getPlayerSavesDir: async () => savesDir });
    const server = http.createServer(async (req, res) => {
        const url = new URL(req.url || "/", "http://127.0.0.1");
        if (!(await handler(req, res, url))) {
            res.statusCode = 404;
            res.end("not found");
        }
    });
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address();
    const baseUrl = `http://127.0.0.1:${port}`;

    try {
        // 1. Console push writes dev-bridge.json and populates ring buffer
        const pushRes = await fetch(`${baseUrl}/api/dev/console/push`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                entries: [
                    { ts: 1000, level: "info", text: "boot ok" },
                    { ts: 1001, level: "error", text: "boom error" },
                ],
            }),
        });
        assert.equal(pushRes.status, 200);
        const bridgeFile = path.join(tmp, "userData", "dev-bridge.json");
        assert.equal(fs.existsSync(bridgeFile), true);
        assert.equal(JSON.parse(await fsp.readFile(bridgeFile, "utf8")).url, baseUrl);

        // 2. Query filtered logs
        const errLogs = await (await fetch(`${baseUrl}/api/dev/console?level=error&q=boom`)).json();
        assert.equal(errLogs.entries.length, 1);
        assert.equal(errLogs.entries[0].text, "boom error");

        // 3. Eval round-trip (external POST /api/dev/eval + renderer poll + result)
        const evalPromise = fetch(`${baseUrl}/api/dev/eval`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ code: "1 + 2" }),
        });
        await new Promise((r) => setTimeout(r, 20));
        const polled = await (await fetch(`${baseUrl}/api/dev/eval/poll`)).json();
        assert.equal(polled.items.length, 1);
        assert.equal(polled.items[0].code, "1 + 2");

        await fetch(`${baseUrl}/api/dev/eval/result`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ id: polled.items[0].id, ok: true, result: 3 }),
        });
        const evalRes = await (await evalPromise).json();
        assert.deepEqual(evalRes, { ok: true, result: 3 });

        // 4. MCP handler initialize + tools/list
        const { handleMcpRequest } = await import("../src/mcp-server.mjs");
        const initRes = await handleMcpRequest({ jsonrpc: "2.0", id: 1, method: "initialize" });
        assert.equal(initRes.result.serverInfo.name, "trafficity-dev-bridge");
        const listRes = await handleMcpRequest({ jsonrpc: "2.0", id: 2, method: "tools/list" });
        assert.deepEqual(
            listRes.result.tools.map((t) => t.name),
            ["get_console_logs", "eval_in_game"],
        );
    } finally {
        server.closeAllConnections?.();
        await new Promise((resolve) => server.close(resolve));
        await fsp.rm(tmp, { recursive: true, force: true });
    }
});

test("passive disk logger rotates sessions, writes crash snapshots, and readDiskLogs filters them", async () => {
    const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), "tmod-passive-log-"));
    const modsDir = path.join(tmp, "mods");
    const logsDir = path.join(modsDir, "logs");
    const origEnv = process.env.TRAFFICITY_MODS_DIR;
    process.env.TRAFFICITY_MODS_DIR = modsDir;

    try {
        await fsp.mkdir(logsDir, { recursive: true });
        await fsp.writeFile(path.join(logsDir, "latest.log"), "previous session line\n", "utf8");
        for (let i = 0; i < 11; i++) {
            const p = path.join(logsDir, `session-2026-01-01T00-00-${String(i).padStart(2, "0")}.log`);
            await fsp.writeFile(p, `old ${i}\n`, "utf8");
        }

        const { createSessionLogger } = await import("../src/mod-api.cjs");
        const logger = createSessionLogger({ maxSessions: 10, maxBytes: 1024 * 1024 });
        logger.appendSync(modsDir, { ts: Date.now(), level: "info", text: "boot ok" });
        logger.appendSync(modsDir, { ts: Date.now(), level: "error", text: "[Uncaught Error] boom", crash: true });

        const files = await fsp.readdir(logsDir);
        assert.ok(files.includes("latest.log"));
        const archives = files.filter((f) => /^(session|crash)-.+\.log$/i.test(f));
        assert.ok(archives.length <= 10, `expected <= 10 archives, got ${archives.length}`);
        assert.ok(archives.some((f) => f.startsWith("crash-")));

        const { readDiskLogs } = await import("../src/dev-bridge-cli.mjs");
        const latestRes = await readDiskLogs({ modsDir, level: "error" });
        assert.ok(latestRes.lines.some((l) => l.includes("[Uncaught Error] boom")));
        assert.ok(!latestRes.lines.some((l) => l.includes("boot ok")));

        const crashRes = await readDiskLogs({ modsDir, crashes: true });
        assert.ok(crashRes.lines.some((l) => l.includes("Trafficity Crash Snapshot")));
        assert.ok(crashRes.lines.some((l) => l.includes("boot ok")));
    } finally {
        if (origEnv === undefined) delete process.env.TRAFFICITY_MODS_DIR;
        else process.env.TRAFFICITY_MODS_DIR = origEnv;
        await fsp.rm(tmp, { recursive: true, force: true });
    }
});

test("loader shows fullscreen game-version mismatch notice only when gameRelease differs from tested build", async () => {
    const runWithRelease = async (gameRelease) => {
        const elements = [];
        const fakeEl = () => {
            const el = {
                id: "",
                style: {},
                innerHTML: "",
                textContent: "",
                checked: false,
                removed: false,
                attached: new Map(),
                addEventListener(type, fn) { el.attached.set(type, fn); },
                querySelector: () => fakeEl(),
                querySelectorAll: () => [],
                remove() { el.removed = true; },
            };
            elements.push(el);
            return el;
        };
        globalThis.window = { addEventListener() {} };
        globalThis.document = {
            readyState: "complete",
            head: { appendChild() {} },
            body: { appendChild() {} },
            getElementById: (id) => elements.find((e) => e.id === id) || null,
            createElement: () => fakeEl(),
        };
        globalThis.XMLHttpRequest = class {
            open() {}
            send() {
                this.status = 200;
                this.responseText = JSON.stringify({ mods: [], modsDir: "/tmp/mods", gameRelease });
            }
        };
        try {
            await import(`../runtime/loader.js?vmn=${Date.now()}-${Math.random()}`);
            return elements.find((e) => e.id === "tmod-version-mismatch-notice") || null;
        } finally {
            delete globalThis.window;
            delete globalThis.document;
            delete globalThis.XMLHttpRequest;
        }
    };

    const mismatch = await runWithRelease("trafficity@1.0.0+futurebuild999");
    assert.ok(mismatch, "Expected fullscreen notice for untested gameRelease");
    assert.match(mismatch.innerHTML, /Modloader Version Mismatch/);

    const pkg = require("../package.json");
    const matched = await runWithRelease(pkg.trafficity.testedGameRelease);
    assert.equal(matched, null, "Expected no notice when gameRelease matches tested build");
});

test("loader getAllJourneys, getJourneyCarType, getMoney, addMoney, and onJourneyComplete work", async () => {
    let appendedCalled = 0;
    const histMod = {
        appendBuildingJourneyTraceHistory(b, t) {
            appendedCalled++;
            b.journeyTraceHistory.push(t);
        },
    };
    const fakeState = {
        saveState: {
            money: 250,
            difficultyMode: "normal",
            residents: {
                1: { residentId: 1, homeBuildingId: 10, vehicleType: "car", resourceType: null },
                2: { residentId: 2, homeBuildingId: 11, vehicleType: "truck", resourceType: "copper" },
            },
            buildings: {
                10: {
                    id: 10,
                    type: "house",
                    activeJourneys: [
                        { residentCarId: 1, journeyType: 0, targetTimeSeconds: 110, out: { startTimestamp: 10, endTimestamp: 20, jamTimePenaltySeconds: 0 }, return: { startTimestamp: 25, endTimestamp: 0, jamTimePenaltySeconds: 0 } },
                    ],
                    journeyTraceHistory: [],
                },
                11: {
                    id: 11,
                    type: "copper-mine",
                    activeJourneys: [],
                    journeyTraceHistory: [
                        { residentCarId: 2, journeyType: 3, targetTimeSeconds: 60, out: { startTimestamp: 10, endTimestamp: 30, jamTimePenaltySeconds: 0 }, return: { startTimestamp: 35, endTimestamp: 55, jamTimePenaltySeconds: 0 } },
                    ],
                },
            },
        },
        requestUiRefresh() {},
    };
    globalThis.window = { addEventListener() {} };
    globalThis.document = {
        readyState: "loading",
        head: { appendChild() {} },
        body: { appendChild() {} },
        getElementById: () => null,
        createElement: () => ({ id: "", style: {}, innerHTML: "", addEventListener() {}, querySelector: () => null, querySelectorAll: () => [] }),
    };
    globalThis.XMLHttpRequest = class {
        open() {}
        send() {
            this.status = 200;
            this.responseText = JSON.stringify({ mods: [], modsDir: "/tmp/mods" });
        }
    };
    globalThis.__trafficityGameState = fakeState;
    globalThis.__trafficityUndoModule = {};
    globalThis.__trafficityRouterRequire = (id) => (id === "dDz4x" ? histMod : null);

    try {
        await import(`../runtime/loader.js?journeys=${Date.now()}`);
        const game = globalThis.window.TrafficityMods.game;

        assert.equal(game.getMoney(), 250);
        assert.equal(game.addMoney(50), 300);
        assert.equal(game.getJourneyCarType(1), "car");
        assert.equal(game.getJourneyCarType(2), "truck");

        assert.equal(game.getAllJourneys().length, 2);
        assert.equal(game.getAllJourneys("shop").length, 1);
        assert.equal(game.getAllJourneys("copper").length, 1);
        assert.equal(game.getAllJourneys({ status: "completed" }).length, 1);

        let completedEvent = null;
        const unsub = game.onJourneyComplete((ev) => { completedEvent = ev; });
        await new Promise((r) => setTimeout(r, 10));

        const newTrace = { residentCarId: 2, journeyType: 3, targetTimeSeconds: 60, out: { startTimestamp: 60, endTimestamp: 80, jamTimePenaltySeconds: 0 }, return: { startTimestamp: 85, endTimestamp: 105, jamTimePenaltySeconds: 0 } };
        histMod.appendBuildingJourneyTraceHistory(fakeState.saveState.buildings[11], newTrace);
        assert.equal(appendedCalled, 1);
        assert.equal(completedEvent.vehicleType, "truck");
        assert.equal(completedEvent.resourceType, "copper");
        assert.equal(completedEvent.journeyCategory, "goodsDelivery");
        unsub();
    } finally {
        delete globalThis.__trafficityGameState;
        delete globalThis.__trafficityUndoModule;
        delete globalThis.__trafficityRouterRequire;
        delete globalThis.window;
        delete globalThis.document;
        delete globalThis.XMLHttpRequest;
    }
});


test("patchMainSource reload-game relaunches Electron when app.asar mtimeMs changes", async () => {
    const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), "tmod-reload-test-"));
    try {
        const fakeAsar = path.join(tmp, "app.asar");
        await fsp.writeFile(fakeAsar, "v1", "utf-8");
        const t1 = new Date(1700000000000);
        await fsp.utimes(fakeAsar, t1, t1);

        const patchedMain = patchMainSource("const main = () => {};\nmain();\n");
        const handlers = new Map();
        const stats = { loadUrls: [], relaunched: 0, exited: null, releasedLock: 0, usedOriginalFs: false };
        const mockRequire = (id) => {
            if (id === "./mod-api.cjs") {
                return { resolveModsDir: async () => tmp, installMainCrashHandlers: () => {} };
            }
            if (id === "original-fs") {
                stats.usedOriginalFs = true;
                return fs;
            }
            return require(id);
        };
        const mockApp = {
            getAppPath: () => fakeAsar,
            releaseSingleInstanceLock: () => { stats.releasedLock += 1; },
            relaunch: () => { stats.relaunched += 1; },
            exit: (code) => { stats.exited = code; },
        };
        const mockIpcMain = {
            handle: () => {},
            on: (channel, fn) => handlers.set(channel, fn),
        };
        const mockWindow = {
            isDestroyed: () => false,
            loadURL: (url) => stats.loadUrls.push(url),
            webContents: { reloadIgnoringCache: () => stats.loadUrls.push("reloaded") },
        };

        const run = new Function(
            "require",
            "app",
            "ipcMain",
            "mainWindow",
            "prodServer",
            "shell",
            "getPlayerSavesDir",
            patchedMain,
        );
        run(mockRequire, mockApp, mockIpcMain, mockWindow, { url: "http://127.0.0.1:1234" }, { openPath: async () => "" }, () => tmp);

        const reloadHandler = handlers.get("reload-game");
        assert.equal(typeof reloadHandler, "function");

        // Unchanged app.asar -> normal loadURL
        reloadHandler();
        assert.equal(stats.loadUrls.length, 1);
        assert.equal(stats.relaunched, 0);

        // Changed app.asar mtimeMs -> relaunch cleanly instead of reading stale offsets
        const t2 = new Date(1700000005000);
        await fsp.writeFile(fakeAsar, "v2-updated", "utf-8");
        await fsp.utimes(fakeAsar, t2, t2);
        reloadHandler();
        assert.equal(stats.usedOriginalFs, true);
        assert.equal(stats.loadUrls.length, 1);
        assert.equal(stats.releasedLock, 1);
        assert.equal(stats.relaunched, 1);
        assert.equal(stats.exited, 0);
    } finally {
        await fsp.rm(tmp, { recursive: true, force: true });
    }
});


test("mod-api /api/update-status checks, caches, invalidates on version bump, and handles offline errors", async () => {
    const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), "tmod-update-api-"));
    const prevEnv = process.env.TRAFFICITY_MODS_DIR;
    const modsDir = path.join(tmp, "userData", "mods");
    process.env.TRAFFICITY_MODS_DIR = modsDir;

    try {
        await fsp.mkdir(modsDir, { recursive: true });
        const rootDir = path.join(tmp, "app");
        await fsp.mkdir(path.join(rootDir, "electron"), { recursive: true });
        await fsp.writeFile(
            path.join(rootDir, "electron", "modloader-version.json"),
            JSON.stringify({ version: "1.4.4" }),
        );

        let fetchCalls = 0;
        let nextRelease = { version: "1.4.5", releaseUrl: "https://github.com/dyri0n/trafficity-mod-manager/releases/tag/v1.4.5" };
        const handler = createModRequestHandler({
            rootDir,
            getPlayerSavesDir: async () => path.join(tmp, "userData", "saves"),
            fetchLatestRelease: async () => {
                fetchCalls += 1;
                return nextRelease;
            },
        });

        const server = http.createServer(async (req, res) => {
            const url = new URL(req.url || "/", "http://127.0.0.1");
            const handled = await handler(req, res, url);
            if (!handled) {
                res.statusCode = 404;
                res.end("not handled");
            }
        });
        await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
        const { port } = server.address();
        const baseUrl = `http://127.0.0.1:${port}`;

        try {
            const res1 = await fetch(`${baseUrl}/api/update-status`);
            const data1 = await res1.json();
            assert.equal(res1.status, 200);
            assert.equal(data1.ok, true);
            assert.equal(data1.currentVersion, "1.4.4");
            assert.equal(data1.latestVersion, "1.4.5");
            assert.equal(data1.updateAvailable, true);
            assert.equal(fetchCalls, 1);

            // Second request uses cache without hitting fetchLatestRelease again
            const res2 = await fetch(`${baseUrl}/api/update-status`);
            const data2 = await res2.json();
            assert.equal(data2.updateAvailable, true);
            assert.equal(fetchCalls, 1);

            // Bumping installed modloader version invalidates cache
            await fsp.writeFile(
                path.join(rootDir, "electron", "modloader-version.json"),
                JSON.stringify({ version: "1.4.5" }),
            );
            const res3 = await fetch(`${baseUrl}/api/update-status`);
            const data3 = await res3.json();
            assert.equal(data3.currentVersion, "1.4.5");
            assert.equal(data3.updateAvailable, false);
            assert.equal(fetchCalls, 2);

            // Running a -beta build without betaUpdates: true does NOT fetch prereleases
            await fsp.writeFile(
                path.join(rootDir, "electron", "modloader-version.json"),
                JSON.stringify({ version: "1.4.6-beta" }),
            );
            /** @type {boolean[]} */
            const prereleaseFlags = [];
            const betaHandler = createModRequestHandler({
                rootDir,
                getPlayerSavesDir: async () => path.join(tmp, "userData", "saves"),
                fetchLatestRelease: async (includePrereleases) => {
                    prereleaseFlags.push(Boolean(includePrereleases));
                    return includePrereleases
                        ? { version: "1.4.6-beta.2", releaseUrl: "https://github.com/dyri0n/trafficity-mod-manager/releases/tag/v1.4.6-beta.2" }
                        : { version: "1.4.5", releaseUrl: "https://github.com/dyri0n/trafficity-mod-manager/releases/tag/v1.4.5" };
                },
            });
            const betaServer = http.createServer(async (req, res) => {
                const url = new URL(req.url || "/", "http://127.0.0.1");
                await betaHandler(req, res, url);
            });
            await new Promise((resolve) => betaServer.listen(0, "127.0.0.1", resolve));
            const betaPort = betaServer.address().port;
            try {
                const stableOnlyRes = await fetch(`http://127.0.0.1:${betaPort}/api/update-status`);
                const stableOnlyData = await stableOnlyRes.json();
                assert.equal(stableOnlyData.updateAvailable, false);
                assert.deepEqual(prereleaseFlags, [false]);

                await fsp.writeFile(
                    path.join(path.dirname(modsDir), "mods-config.json"),
                    JSON.stringify({ enabled: {}, configs: {}, betaUpdates: true }),
                );
                const optInRes = await fetch(`http://127.0.0.1:${betaPort}/api/update-status`);
                const optInData = await optInRes.json();
                assert.equal(optInData.updateAvailable, true);
                assert.equal(optInData.latestVersion, "1.4.6-beta.2");
                assert.deepEqual(prereleaseFlags, [false, true]);
            } finally {
                betaServer.close();
            }
        } finally {
            server.close();
        }

        // Offline / network failure degrades silently without crashing
        await fsp.writeFile(
            path.join(rootDir, "electron", "modloader-version.json"),
            JSON.stringify({ version: "1.4.3" }),
        );
        const offlineHandler = createModRequestHandler({
            rootDir,
            getPlayerSavesDir: async () => path.join(tmp, "userData", "saves"),
            fetchLatestRelease: async () => { throw new Error("network down"); },
        });
        const offlineServer = http.createServer(async (req, res) => {
            const url = new URL(req.url || "/", "http://127.0.0.1");
            await offlineHandler(req, res, url);
        });
        await new Promise((resolve) => offlineServer.listen(0, "127.0.0.1", resolve));
        const offlinePort = offlineServer.address().port;
        try {
            const offRes = await fetch(`http://127.0.0.1:${offlinePort}/api/update-status`);
            const offData = await offRes.json();
            assert.equal(offRes.status, 200);
            assert.equal(offData.ok, false);
            assert.equal(offData.updateAvailable, false);
        } finally {
            offlineServer.close();
        }
    } finally {
        if (prevEnv === undefined) delete process.env.TRAFFICITY_MODS_DIR;
        else process.env.TRAFFICITY_MODS_DIR = prevEnv;
        await fsp.rm(tmp, { recursive: true, force: true });
    }
});

test("loader displays passive modloader update notice when /api/update-status reports an update", async () => {
    const queryMap = new Map();
    const elements = [];
    const makeEl = (id = "") => {
        const classes = new Set();
        const el = {
            id,
            style: {},
            innerHTML: "",
            textContent: "",
            checked: false,
            classList: {
                toggle(cls, force) {
                    if (force) classes.add(cls);
                    else classes.delete(cls);
                },
                contains: (cls) => classes.has(cls),
            },
            attached: new Map(),
            addEventListener(type, fn) { el.attached.set(type, fn); },
            querySelector(sel) {
                if (sel.startsWith("#")) {
                    const key = sel.slice(1);
                    if (!queryMap.has(key)) queryMap.set(key, makeEl(key));
                    return queryMap.get(key);
                }
                return makeEl();
            },
            querySelectorAll: () => [],
            remove() {},
        };
        if (id) queryMap.set(id, el);
        elements.push(el);
        return el;
    };

    const prevFetch = globalThis.fetch;
    globalThis.window = { addEventListener() {} };
    globalThis.document = {
        readyState: "complete",
        head: { appendChild() {} },
        body: { appendChild() {} },
        getElementById: (id) => queryMap.get(id) || elements.find((e) => e.id === id) || null,
        createElement: () => makeEl(),
    };
    globalThis.XMLHttpRequest = class {
        open() {}
        send() {
            this.status = 200;
            this.responseText = JSON.stringify({ mods: [], modsDir: "/tmp/mods", gameRelease: "trafficity@1.0.0+mismatch" });
        }
    };
    globalThis.fetch = async (url) => {
        if (String(url) === "/api/update-status") {
            return {
                ok: true,
                json: async () => ({ ok: true, currentVersion: "1.4.4", latestVersion: "1.4.5", updateAvailable: true }),
            };
        }
        return { ok: false, json: async () => ({}) };
    };

    try {
        await import(`../runtime/loader.js?passive-update=${Date.now()}`);
        await new Promise((r) => setTimeout(r, 20));
        const banner = queryMap.get("tmod-update-banner");
        const pill = queryMap.get("tmod-pill");
        const pillTrack = queryMap.get("tmod-pill-track");
        const vmnHint = queryMap.get("tmod-vmn-update-hint");
        assert.ok(banner && banner.style.display === "block");
        assert.match(banner.textContent, /1\.4\.5.*Update Now/i);
        assert.ok(pill && pill.classList.contains("tmod-has-update"));
        assert.ok(pill && /1\.4\.5/.test(pill.title));
        assert.ok(pillTrack && /Update v1\.4\.5/.test(pillTrack.innerHTML));
        assert.ok(vmnHint && vmnHint.style.display === "block");
        assert.match(vmnHint.textContent, /1\.4\.5/);
    } finally {
        if (prevFetch === undefined) delete globalThis.fetch;
        else globalThis.fetch = prevFetch;
        delete globalThis.window;
        delete globalThis.document;
        delete globalThis.XMLHttpRequest;
    }
});

test("mod-api /api/mod-updates compares against remote registry only, caches registry, refreshes on ?refresh=1, and ignores non-semver release tags", async () => {
    const tmp = await fsp.mkdtemp(path.join(os.tmpdir(), "tmod-mod-updates-api-"));
    const prevEnv = process.env.TRAFFICITY_MODS_DIR;
    const prevRegEnv = process.env.TRAFFICITY_REGISTRY_URL;
    const prevFetch = globalThis.fetch;
    const modsDir = path.join(tmp, "userData", "mods");
    const rootDir = path.join(tmp, "app");
    process.env.TRAFFICITY_MODS_DIR = modsDir;

    try {
        await fsp.mkdir(path.join(modsDir, "eco-scrubber"), { recursive: true });
        await fsp.writeFile(
            path.join(modsDir, "eco-scrubber", "mod.json"),
            JSON.stringify({ id: "eco-scrubber", name: "Eco Scrubber", version: "1.0.0", entry: "mod.js" }),
        );
        await fsp.writeFile(path.join(modsDir, "eco-scrubber", "mod.js"), "");
        await fsp.mkdir(path.join(rootDir, "electron"), { recursive: true });
        await fsp.writeFile(path.join(rootDir, "electron", "modloader-version.json"), JSON.stringify({ version: "1.4.7" }));

        let regCalls = 0;
        let regShouldFail = false;
        let regEntries = [
            { id: "eco-scrubber", version: "1.0.1", modloaderVersion: "1.4.7", downloadUrl: "https://example.com/eco-1.0.1.zip" },
            { id: "other-mod", version: "9.0.0", downloadUrl: "https://example.com/other.zip" },
        ];
        const handler = createModRequestHandler({
            rootDir,
            getPlayerSavesDir: async () => path.join(tmp, "userData", "saves"),
            fetchRegistry: async () => {
                regCalls += 1;
                if (regShouldFail) throw new Error("offline");
                return regEntries;
            },
        });

        const server = http.createServer(async (req, res) => {
            const url = new URL(req.url || "/", "http://127.0.0.1");
            const handled = await handler(req, res, url);
            if (!handled) {
                res.statusCode = 404;
                res.end("not handled");
            }
        });
        await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
        const { port } = server.address();
        const baseUrl = `http://127.0.0.1:${port}`;

        try {
            const res1 = await fetch(`${baseUrl}/api/mod-updates`);
            const data1 = await res1.json();
            assert.equal(data1.ok, true);
            assert.equal(regCalls, 1);
            assert.equal(data1.updates.length, 1);
            assert.equal(data1.updates[0].id, "eco-scrubber");
            assert.equal(data1.updates[0].currentVersion, "1.0.0");
            assert.equal(data1.updates[0].latestVersion, "1.0.1");

            // Cache hit does not re-fetch remote registry
            const res2 = await fetch(`${baseUrl}/api/mod-updates`);
            const data2 = await res2.json();
            assert.equal(data2.ok, true);
            assert.equal(regCalls, 1);

            // Recomputes against live installed mods immediately (no stale update after updating mod)
            await fsp.writeFile(
                path.join(modsDir, "eco-scrubber", "mod.json"),
                JSON.stringify({ id: "eco-scrubber", name: "Eco Scrubber", version: "1.0.1", entry: "mod.js" }),
            );
            const res3 = await fetch(`${baseUrl}/api/mod-updates`);
            const data3 = await res3.json();
            assert.equal(data3.ok, true);
            assert.equal(regCalls, 1);
            assert.equal(data3.updates.length, 0);

            // ?refresh=1 bypasses cache and picks up newer registry version
            regEntries = [{ id: "eco-scrubber", version: "1.0.2", downloadUrl: "https://example.com/eco-1.0.2.zip" }];
            const res4 = await fetch(`${baseUrl}/api/mod-updates?refresh=1`);
            const data4 = await res4.json();
            assert.equal(data4.ok, true);
            assert.equal(regCalls, 2);
            assert.equal(data4.updates.length, 1);
            assert.equal(data4.updates[0].latestVersion, "1.0.2");

            // Failure never falls back to local registry.json
            regShouldFail = true;
            const res5 = await fetch(`${baseUrl}/api/mod-updates?refresh=1`);
            const data5 = await res5.json();
            assert.equal(data5.ok, false);
            assert.deepEqual(data5.updates, []);
        } finally {
            server.close();
        }

        // Default release fetcher ignores mod-only non-semver tags in both array and single-object modes
        await fsp.writeFile(
            path.join(path.dirname(modsDir), "mods-config.json"),
            JSON.stringify({ enabled: {}, configs: {}, betaUpdates: true }),
        );
        /** @type {unknown} */
        let mockGithubPayload = [
            { tag_name: "mod-eco-scrubber-v9.9.9", draft: false, prerelease: false, html_url: "https://github.com/mod" },
            { tag_name: "v1.4.8-beta.1", draft: false, prerelease: true, html_url: "https://github.com/beta1" },
        ];
        const defaultHandler = createModRequestHandler({
            rootDir,
            getPlayerSavesDir: async () => path.join(tmp, "userData", "saves"),
        });
        const defServer = http.createServer(async (req, res) => {
            const url = new URL(req.url || "/", "http://127.0.0.1");
            await defaultHandler(req, res, url);
        });
        await new Promise((resolve) => defServer.listen(0, "127.0.0.1", resolve));
        const defPort = defServer.address().port;
        try {
            globalThis.fetch = async (input, init) => {
                if (String(input).includes("api.github.com")) {
                    return { ok: true, json: async () => mockGithubPayload };
                }
                return prevFetch(input, init);
            };
            const betaRes = await prevFetch(`http://127.0.0.1:${defPort}/api/update-status`);
            const betaData = await betaRes.json();
            assert.equal(betaData.ok, true);
            assert.equal(betaData.latestVersion, "1.4.8-beta.1");

            // Single-object non-semver tag on stable channel returns ok: false
            await fsp.writeFile(
                path.join(path.dirname(modsDir), "mods-config.json"),
                JSON.stringify({ enabled: {}, configs: {}, betaUpdates: false }),
            );
            mockGithubPayload = { tag_name: "mod-eco-scrubber-v9.9.9", html_url: "https://github.com/mod" };
            const stableRes = await prevFetch(`http://127.0.0.1:${defPort}/api/update-status`);
            const stableData = await stableRes.json();
            assert.equal(stableData.ok, false);
            assert.equal(stableData.updateAvailable, false);
        } finally {
            globalThis.fetch = prevFetch;
            defServer.close();
        }
    } finally {
        globalThis.fetch = prevFetch;
        if (prevEnv === undefined) delete process.env.TRAFFICITY_MODS_DIR;
        else process.env.TRAFFICITY_MODS_DIR = prevEnv;
        if (prevRegEnv === undefined) delete process.env.TRAFFICITY_REGISTRY_URL;
        else process.env.TRAFFICITY_REGISTRY_URL = prevRegEnv;
        await fsp.rm(tmp, { recursive: true, force: true });
    }
});

test("loader displays registry mod-update pill, banner, and per-mod badge without showing version-mismatch hint", async () => {
    const queryMap = new Map();
    const elements = [];
    const makeEl = (id = "") => {
        const classes = new Set();
        const el = {
            id,
            style: {},
            innerHTML: "",
            textContent: "",
            checked: false,
            classList: {
                toggle(cls, force) {
                    if (force) classes.add(cls);
                    else classes.delete(cls);
                },
                contains: (cls) => classes.has(cls),
            },
            attached: new Map(),
            addEventListener(type, fn) { el.attached.set(type, fn); },
            querySelector(sel) {
                if (sel.startsWith("#")) {
                    const key = sel.slice(1);
                    if (!queryMap.has(key)) queryMap.set(key, makeEl(key));
                    return queryMap.get(key);
                }
                return makeEl();
            },
            querySelectorAll: () => [],
            remove() {},
        };
        if (id) queryMap.set(id, el);
        elements.push(el);
        return el;
    };

    const prevFetch = globalThis.fetch;
    globalThis.window = { addEventListener() {} };
    globalThis.document = {
        readyState: "complete",
        head: { appendChild() {} },
        body: { appendChild() {} },
        getElementById: (id) => queryMap.get(id) || elements.find((e) => e.id === id) || null,
        createElement: () => makeEl(),
    };
    globalThis.XMLHttpRequest = class {
        open() {}
        send() {
            this.status = 200;
            this.responseText = JSON.stringify({
                mods: [{ id: "eco-scrubber", name: "Eco Scrubber", version: "1.0.0", enabled: true }],
                modsDir: "/tmp/mods",
                gameRelease: "trafficity@1.0.0+mismatch",
            });
        }
    };
    globalThis.fetch = async (url) => {
        if (String(url) === "/api/update-status") {
            return { ok: true, json: async () => ({ ok: true, currentVersion: "1.4.7", latestVersion: "1.4.7", updateAvailable: false }) };
        }
        if (String(url) === "/api/mod-updates") {
            return {
                ok: true,
                json: async () => ({
                    ok: true,
                    updates: [{ id: "eco-scrubber", name: "Eco Scrubber", currentVersion: "1.0.0", latestVersion: "1.0.1" }],
                }),
            };
        }
        return { ok: false, json: async () => ({}) };
    };

    try {
        await import(`../runtime/loader.js?mod-update-only=${Date.now()}`);
        await new Promise((r) => setTimeout(r, 20));
        const banner = queryMap.get("tmod-update-banner");
        const pill = queryMap.get("tmod-pill");
        const pillTrack = queryMap.get("tmod-pill-track");
        const list = queryMap.get("tmod-list");
        const vmnHint = queryMap.get("tmod-vmn-update-hint");
        assert.ok(banner && banner.style.display === "block");
        assert.match(banner.textContent, /1 mod update available.*Eco Scrubber v1\.0\.0 → v1\.0\.1/);
        assert.ok(pill && pill.classList.contains("tmod-has-update"));
        assert.ok(pillTrack && /1 mod update/.test(pillTrack.innerHTML));
        assert.ok(list && /tmod-badge-update/.test(list.innerHTML) && /Update v1\.0\.1/.test(list.innerHTML));
        assert.ok(!vmnHint || vmnHint.style.display !== "block");
    } finally {
        if (prevFetch === undefined) delete globalThis.fetch;
        else globalThis.fetch = prevFetch;
        delete globalThis.window;
        delete globalThis.document;
        delete globalThis.XMLHttpRequest;
    }
});

test("loader P1 facades: isPaused, isModalOpen, isUiTarget, bindKey/onMouse guards, hookUndo/hookModuleExport, getPollutionGrid, worldLoad, slot=map", async () => {
    const winListeners = new Map();
    let rafCallback = null;
    const makeEl = (id = "") => {
        const el = {
            id,
            style: {},
            innerHTML: "",
            children: [],
            parentElement: null,
            attrs: new Map(),
            setAttribute(k, v) { this.attrs.set(k, v); },
            getAttribute(k) { return this.attrs.get(k) ?? null; },
            addEventListener() {},
            appendChild(child) { child.parentElement = el; el.children.push(child); return child; },
            replaceChildren(child) { el.children = [child]; },
            querySelector: () => null,
            querySelectorAll: () => [],
            closest: (sel) => (id === "ui-btn" && sel.includes("button") ? el : null),
        };
        return el;
    };
    const pixiHost = makeEl("pixi");
    const bodyEl = makeEl("body");

    globalThis.requestAnimationFrame = (cb) => { rafCallback = cb; return 99; };
    globalThis.cancelAnimationFrame = () => {};
    globalThis.window = {
        addEventListener(type, fn) {
            const list = winListeners.get(type) || [];
            list.push(fn);
            winListeners.set(type, list);
        },
        removeEventListener(type, fn) {
            const list = winListeners.get(type) || [];
            const idx = list.indexOf(fn);
            if (idx !== -1) list.splice(idx, 1);
        },
    };
    globalThis.document = {
        head: makeEl("head"),
        body: bodyEl,
        getElementById: (id) => (id === "pixi" ? pixiHost : null),
        querySelector: (sel) => (sel === "#pixi" ? pixiHost : null),
        querySelectorAll: () => [],
        createElement: () => makeEl(),
    };
    globalThis.XMLHttpRequest = class {
        open() {}
        send() {
            this.status = 200;
            this.responseText = JSON.stringify({ mods: [], modsDir: "/tmp/mods" });
        }
    };

    const customMod = {};
    let origCustomCalls = 0;
    Object.defineProperty(customMod, "doWork", {
        configurable: true,
        enumerable: true,
        get: () => (v) => { origCustomCalls += 1; return v + 1; },
    });
    const undoMod = {};
    Object.defineProperty(undoMod, "undoLastAction", {
        configurable: true,
        enumerable: true,
        get: () => () => "undone",
    });

    globalThis.__trafficityRouterRequire = (id) => {
        if (id === "cghJ1") return customMod;
        if (id === "d9GJQ") return { POLLUTION_CELL_SIZE: 80 };
        if (id === "7VBKL") return { pollutionOverlayRenderConfig: { derivedStartCutoff: 0.2, derivedFullCutoff: 0.4, maxOpacity: 0.7 } };
        return null;
    };
    globalThis.__trafficityUndoModule = undoMod;

    const saveA = {
        pauseStateBuffer: new Int32Array([1]),
        pollutionGrid: {
            pollutionValues: new Float32Array([0.1, 0.3, 0.5, 0.7]),
            getGridWidth: () => 2,
            getGridHeight: () => 2,
        },
    };
    const saveB = { pauseStateBuffer: new Int32Array([0]) };
    globalThis.__trafficityGameState = {
        isModalDialogOpen: true,
        saveState: saveA,
    };

    try {
        await import(`../runtime/loader.js?p1-facades=${Date.now()}`);
        const mods = globalThis.window.TrafficityMods;
        const { game } = mods;

        // 1. State predicates
        assert.equal(game.isPaused(), true);
        assert.equal(game.isModalOpen(), true);
        assert.equal(game.isUiTarget(makeEl("ui-btn")), true);
        assert.equal(game.isUiTarget(makeEl("canvas")), false);

        // 2. bindKey({ ignoreModals: true }) skips while modal open
        let keyHits = 0;
        const unbindKey = mods.bindKey("q", () => { keyHits += 1; }, { ignoreModals: true });
        const keydownHandler = winListeners.get("keydown")[0];
        let prevented = false;
        keydownHandler({
            type: "keydown",
            key: "q",
            code: "KeyQ",
            ctrlKey: false,
            shiftKey: false,
            altKey: false,
            metaKey: false,
            target: makeEl("canvas"),
            preventDefault: () => { prevented = true; },
            stopImmediatePropagation: () => {},
        });
        assert.equal(keyHits, 0);
        assert.equal(prevented, false);

        globalThis.__trafficityGameState.isModalDialogOpen = false;
        keydownHandler({
            type: "keydown",
            key: "q",
            code: "KeyQ",
            ctrlKey: false,
            shiftKey: false,
            altKey: false,
            metaKey: false,
            target: makeEl("canvas"),
            preventDefault: () => { prevented = true; },
            stopImmediatePropagation: () => {},
        });
        assert.equal(keyHits, 1);
        assert.equal(prevented, true);
        unbindKey();

        // 3. onMouse({ ignoreModals, ignoreUi })
        let mouseHits = 0;
        const unbindMouse = mods.onMouse("mousedown", () => { mouseHits += 1; }, { ignoreModals: true, ignoreUi: true });
        const mousedownHandler = winListeners.get("mousedown")[0];
        mousedownHandler({ target: makeEl("ui-btn") });
        assert.equal(mouseHits, 0);
        mousedownHandler({ target: makeEl("canvas") });
        assert.equal(mouseHits, 1);
        unbindMouse();

        // 4. hookModuleExport & hookUndo composable wrapping + unsubscribe
        const unhookExport = game.hookModuleExport("CAMERA", "doWork", (orig) => (v) => orig(v) * 10);
        assert.equal(customMod.doWork(2), 30);
        assert.equal(origCustomCalls, 1);
        unhookExport();
        assert.equal(customMod.doWork(2), 3);

        const undoLog = [];
        const unhookUndo = game.hookUndo((orig) => (...args) => {
            undoLog.push("before");
            return orig(...args);
        });
        assert.equal(undoMod.undoLastAction(), "undone");
        assert.deepEqual(undoLog, ["before"]);
        unhookUndo();

        // 5. getPollutionConfig & getPollutionGrid
        assert.deepEqual(game.getPollutionConfig(), { cellSize: 80, startCutoff: 0.2, fullCutoff: 0.4, maxOpacity: 0.7 });
        const snap = game.getPollutionGrid();
        assert.ok(snap);
        assert.equal(snap.width, 2);
        assert.equal(snap.height, 2);
        assert.equal(snap.cellSize, 80);
        assert.equal(snap.values.length, 4);

        // 6. worldLoad fires immediately for current saveState and again on save switch
        const loadedSaves = [];
        const offWorldLoad = game.on("worldLoad", (ss) => loadedSaves.push(ss));
        await new Promise((r) => setTimeout(r, 0));
        assert.equal(loadedSaves.length, 1);
        assert.equal(loadedSaves[0], saveA);

        globalThis.__trafficityGameState.saveState = saveB;
        rafCallback();
        assert.equal(loadedSaves.length, 2);
        assert.equal(loadedSaves[1], saveB);
        assert.equal(game.isPaused(), false);
        offWorldLoad();

        // 7. addOverlay({ slot: "map" }) mounts full-bleed pointer-events: none inside #pixi
        const mapHost = mods.addOverlay("map-grid", "<canvas></canvas>", { slot: "map" });
        assert.ok(mapHost);
        assert.equal(mapHost.parentElement, pixiHost);
        assert.equal(mapHost.style.position, "absolute");
        assert.equal(mapHost.style.inset, "0");
        assert.equal(mapHost.style.pointerEvents, "none");
    } finally {
        delete globalThis.requestAnimationFrame;
        delete globalThis.cancelAnimationFrame;
        delete globalThis.window;
        delete globalThis.document;
        delete globalThis.XMLHttpRequest;
        delete globalThis.__trafficityRouterRequire;
        delete globalThis.__trafficityUndoModule;
        delete globalThis.__trafficityGameState;
    }
});
