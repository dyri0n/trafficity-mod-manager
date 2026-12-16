import assert from "node:assert/strict";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import setupTripTaxes, { computeTripPayout, computeUnreachablePenalty } from "./mod.js";

const require = createRequire(import.meta.url);
const { extractSettingsSchema, extractConfigValues } = require("../../src/toml.cjs");
const __dirname = path.dirname(fileURLToPath(import.meta.url));

test("trip-taxes manifest and settings.toml schema are valid", () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, "mod.json"), "utf8"));
  assert.equal(manifest.id, "trip-taxes");
  assert.equal(manifest.entry, "mod.js");
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, "../../package.json"), "utf8"));
  assert.equal(manifest.modloaderVersion, pkg.version.replace(/-.*$/, ""));

  const rawToml = fs.readFileSync(path.join(__dirname, "settings.toml"), "utf8");
  const schema = extractSettingsSchema(rawToml);
  assert.ok(schema.some((s) => s.key === "base_payout"));
  assert.ok(schema.some((s) => s.key === "unsatisfied_penalty"));
  assert.ok(schema.some((s) => s.key === "unreachable_penalty"));
  const vals = extractConfigValues(rawToml);
  assert.equal(vals.base_payout, 3);
  assert.equal(vals.unsatisfied_threshold, 0.35);
  assert.equal(vals.satisfaction_bonus, true);
});

test("computeTripPayout scales satisfied trips and penalizes unsatisfied trips", () => {
  assert.equal(
    computeTripPayout({ journeyCategory: "commercial", satisfaction: 0.5 }, { base_payout: 3, commercial_multiplier: 1.0, satisfaction_bonus: true, unsatisfied_threshold: 0.35 }),
    3,
  );
  assert.equal(
    computeTripPayout({ journeyCategory: "goodsDelivery", satisfaction: 1.0 }, { base_payout: 3, goods_multiplier: 1.25, satisfaction_bonus: true, unsatisfied_threshold: 0.35 }),
    5,
  );
  assert.equal(
    computeTripPayout({ journeyCategory: "commercial", satisfaction: 0.0 }, { unsatisfied_threshold: 0.35, unsatisfied_penalty: 5 }),
    -10,
  );
});

test("computeUnreachablePenalty penalizes buildings with unreachable active factors", () => {
  const saveState = {
    buildings: {
      1: { id: 1, type: "house" },
      2: { id: 2, type: "house" },
      3: { id: 3, type: "house" },
    },
  };
  const getSat = (id) => {
    if (id === 1) {
      return {
        overall: 0.1,
        factors: {
          commercial: { current: 0.1, target: 0, velocity: 0 },
          airQuality: { current: -1, target: -1, velocity: 0 },
        },
      };
    }
    if (id === 2) {
      return {
        overall: 0.8,
        factors: {
          commercial: { current: 0.8, target: 0.8, velocity: 0 },
        },
      };
    }
    return {
      overall: 0.1,
      factors: {
        // Inactive factor only (-1 sentinel) must not count as unreachable
        industrial: { current: -1, target: 0, velocity: 0 },
      },
    };
  };

  assert.deepEqual(
    computeUnreachablePenalty(saveState, getSat, { unreachable_penalty: 10 }),
    { unreachableCount: 1, penalty: 10 },
  );
});

test("setupTripTaxes credits satisfied trips, debits unsatisfied trips, and floors money at 0", () => {
  let completeHandler = null;
  let readyHandler = null;
  let worldLoadHandler = null;
  let overlayHtml = "";
  let overlayOpts = null;
  let money = 8;

  const mods = {
    getConfig: (_id, d) => ({ ...d }),
    addOverlay: (_id, html, opts) => { overlayHtml = String(html); overlayOpts = opts ?? null; },
  };
  const game = {
    on: (ev, fn) => {
      if (ev === "ready") readyHandler = fn;
      if (ev === "worldLoad") worldLoadHandler = fn;
      return () => {};
    },
    onJourneyComplete: (fn) => { completeHandler = fn; return () => {}; },
    isPaused: () => false,
    getMoney: () => money,
    addMoney: (amt) => { money += amt; return money; },
  };

  setupTripTaxes(mods, game);
  readyHandler();
  assert.match(overlayHtml, /\+\$0 \(0 trips\)/);
  assert.deepEqual(overlayOpts, { slot: "top-right" });
  assert.doesNotMatch(overlayHtml, /position:\s*fixed/);

  completeHandler({ journeyCategory: "commercial", satisfaction: 0.5 });
  assert.equal(money, 11);
  assert.match(overlayHtml, /\+\$3 \(1 trips\)/);

  completeHandler({ journeyCategory: "commercial", satisfaction: 0.0 });
  assert.equal(money, 1);
  assert.match(overlayHtml, /-\$7 \(1 trips \| 1 penalties\)/);

  completeHandler({ journeyCategory: "commercial", satisfaction: 0.0 });
  assert.equal(money, 0);

  // Switching cities via worldLoad resets session counters
  worldLoadHandler({});
  assert.match(overlayHtml, /\+\$0 \(0 trips\)/);
});
