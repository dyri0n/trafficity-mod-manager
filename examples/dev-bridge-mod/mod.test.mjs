import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import setupDevBridge, { evaluateSnippet, formatConsoleArgs, toJsonSafe } from "./mod.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test("dev-bridge manifest is valid", () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, "mod.json"), "utf8"));
    assert.equal(manifest.id, "dev-bridge");
    assert.equal(manifest.entry, "mod.js");
});

test("toJsonSafe handles circular objects, Errors, and TypedArrays", () => {
    const circular = { name: "root" };
    circular.self = circular;
    const safe = toJsonSafe({ circular, err: new Error("boom"), buf: new Float32Array(4) });
    assert.equal(safe.circular.self, "[Circular]");
    assert.equal(safe.err.message, "boom");
    assert.equal(safe.buf, "[Float32Array(4)]");
    assert.match(formatConsoleArgs(["hello", { a: 1 }]), /^hello \{"a":1\}$/);
});

test("evaluateSnippet evaluates expressions and async statements with mods & game", async () => {
    const mockGame = { getGameRelease: () => "trafficity@test" };
    const mockMods = { version: "1.0.0-test", game: mockGame };

    const expr = await evaluateSnippet("game.getGameRelease()", mockMods, mockGame);
    assert.deepEqual(expr, { ok: true, result: "trafficity@test" });

    const stmt = await evaluateSnippet("const v = mods.version; return v;", mockMods, mockGame);
    assert.deepEqual(stmt, { ok: true, result: "1.0.0-test" });

    const fail = await evaluateSnippet("throw new Error('bad')", mockMods, mockGame);
    assert.equal(fail.ok, false);
    assert.match(fail.error, /Error: bad/);
});

test("setupDevBridge announces bridge presence and polls/evaluates snippets", async () => {
    const requests = [];
    const origFetch = globalThis.fetch;
    const origSetInterval = globalThis.setInterval;
    let pollCb = null;

    globalThis.fetch = async (url, init) => {
        requests.push({ url, method: init?.method || "GET", body: init?.body ? JSON.parse(init.body) : null });
        if (url === "/api/dev/eval/poll") {
            return {
                ok: true,
                json: async () => ({ items: [{ id: "job-1", code: "1 + 2" }] }),
            };
        }
        return { ok: true, json: async () => ({ ok: true }) };
    };
    globalThis.setInterval = (cb) => {
        pollCb = cb;
        return { unref() {} };
    };

    try {
        const mockGame = { getGameRelease: () => "trafficity@test" };
        const mockMods = {
            version: "1.4.7",
            game: mockGame,
            getConfig: (_id, d) => ({ ...d }),
        };
        setupDevBridge(mockMods, mockGame);
        await new Promise((r) => setTimeout(r, 0));

        assert.equal(requests[0].url, "/api/dev/console/push");
        assert.equal(requests[0].body.passive, undefined);
        assert.match(requests[0].body.entries[0].text, /\[dev-bridge\] Active/);

        assert.equal(typeof pollCb, "function");
        pollCb();
        await new Promise((r) => setTimeout(r, 10));

        const resultPost = requests.find((r) => r.url === "/api/dev/eval/result");
        assert.ok(resultPost);
        assert.deepEqual(resultPost.body, { id: "job-1", ok: true, result: 3 });
    } finally {
        globalThis.fetch = origFetch;
        globalThis.setInterval = origSetInterval;
    }
});
