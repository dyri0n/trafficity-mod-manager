const MOD_ID = "trip-taxes";

const DEFAULTS = {
  base_payout: 3,
  commercial_multiplier: 1.0,
  industrial_multiplier: 1.15,
  across_map_multiplier: 1.05,
  goods_multiplier: 1.25,
  satisfaction_bonus: true,
  unsatisfied_threshold: 0.35,
  unsatisfied_penalty: 5,
  unreachable_penalty: 10,
  unreachable_interval_sec: 15,
  show_hud: true,
  skip_unlimited_mode: true,
};

/**
 * Computes net tax delta (positive payout or negative penalty) for a completed round-trip journey.
 * @param {{ journeyCategory?: string, satisfaction?: number | null }} event
 * @param {Record<string, unknown> | undefined} cfg
 * @returns {number}
 */
export const computeTripPayout = (event, cfg) => {
  const sat = typeof event?.satisfaction === "number" && Number.isFinite(event.satisfaction)
    ? Math.max(0, Math.min(1, event.satisfaction))
    : null;
  const threshold = Math.max(0, Math.min(0.9, Number(cfg?.unsatisfied_threshold ?? DEFAULTS.unsatisfied_threshold) || 0));

  if (sat !== null && sat < threshold && threshold > 0) {
    const basePenalty = Math.max(0, Number(cfg?.unsatisfied_penalty ?? DEFAULTS.unsatisfied_penalty) || 0);
    if (basePenalty <= 0) return 0;
    const severity = 1 + (threshold - sat) / threshold; // 1.0x near threshold up to 2.0x at 0%
    return -Math.round(basePenalty * severity);
  }

  const base = Math.max(0, Number(cfg?.base_payout ?? DEFAULTS.base_payout) || 0);
  if (base <= 0) return 0;

  const cat = event?.journeyCategory || "unknown";
  let mult = 1.0;
  if (cat === "commercial") mult = Number(cfg?.commercial_multiplier ?? DEFAULTS.commercial_multiplier) || 0;
  else if (cat === "industrial") mult = Number(cfg?.industrial_multiplier ?? DEFAULTS.industrial_multiplier) || 0;
  else if (cat === "acrossMap") mult = Number(cfg?.across_map_multiplier ?? DEFAULTS.across_map_multiplier) || 0;
  else if (cat === "goodsDelivery") mult = Number(cfg?.goods_multiplier ?? DEFAULTS.goods_multiplier) || 0;

  let satScale = 1.0;
  const useSat = cfg?.satisfaction_bonus ?? DEFAULTS.satisfaction_bonus;
  if (useSat && sat !== null) {
    satScale = 0.75 + sat * 0.5; // 0.75x..1.25x
  }

  return Math.max(0, Math.round(base * mult * satScale));
};

/**
 * Computes periodic penalty for unreachable buildings (active satisfaction factors with ~0 target).
 * @param {TrafficitySaveState | null | undefined} saveState
 * @param {((buildingId: number) => TrafficityBuildingSatisfactionReport | null) | undefined} getSatisfaction
 * @param {Record<string, unknown> | undefined} cfg
 * @returns {{ unreachableCount: number, penalty: number }}
 */
export const computeUnreachablePenalty = (saveState, getSatisfaction, cfg) => {
  const perBuilding = Math.max(0, Number(cfg?.unreachable_penalty ?? DEFAULTS.unreachable_penalty) || 0);
  if (!saveState?.buildings || typeof getSatisfaction !== "function" || perBuilding <= 0) {
    return { unreachableCount: 0, penalty: 0 };
  }

  let unreachableCount = 0;
  for (const b of Object.values(saveState.buildings)) {
    if (!b || typeof b.id !== "number") continue;
    const sat = getSatisfaction(b.id);
    if (!sat || !sat.factors || typeof sat.factors !== "object") continue;
    const factorList = Array.isArray(sat.factors) ? sat.factors : Object.values(sat.factors);
    const active = factorList.filter((f) => f && typeof f.current === "number" && f.current >= 0);
    if (active.length === 0) continue;
    const hasUnreachableFactor = active.some((f) => typeof f.target === "number" && f.target <= 0.05);
    if (hasUnreachableFactor && sat.overall !== null && sat.overall <= 0.25) {
      unreachableCount++;
    }
  }
  return { unreachableCount, penalty: unreachableCount * perBuilding };
};

/**
 * @param {TrafficityModsApi} mods
 * @param {TrafficityGameFacade} game
 */
export default function setupTripTaxes(mods, game) {
  const cfg = mods.getConfig(MOD_ID, DEFAULTS);
  const showHud = Boolean(cfg.show_hud ?? DEFAULTS.show_hud);
  const skipUnlimited = Boolean(cfg.skip_unlimited_mode ?? DEFAULTS.skip_unlimited_mode);
  const intervalMs = Math.max(5, Number(cfg.unreachable_interval_sec ?? DEFAULTS.unreachable_interval_sec) || 15) * 1000;

  let tripsTaxed = 0;
  let penaltyCount = 0;
  let netEarned = 0;

  const renderHud = () => {
    if (!showHud || typeof mods.addOverlay !== "function") return;
    const sign = netEarned >= 0 ? "+" : "-";
    const color = netEarned >= 0 ? "#22c55e" : "#ef4444";
    const penText = penaltyCount > 0 ? ` | ${penaltyCount} penalties` : "";
    mods.addOverlay(
      MOD_ID,
      `<div style="background:var(--ui-frost-bg-strong,rgba(15,19,26,0.85));backdrop-filter:blur(8px);color:var(--ui-text-color,#e2e8f0);box-shadow:var(--ui-chrome-shadow,0 2px 8px rgba(0,0,0,0.35));border-radius:8px;padding:6px 10px;font-family:var(--font-family,sans-serif);font-size:12px;white-space:nowrap;">` +
        `<strong style="color:${color};">Trip Taxes:</strong> ${sign}$${Math.abs(netEarned)} (${tripsTaxed} trips${penText})` +
        `</div>`,
      { slot: "top-right" },
    );
  };

  /** @param {number} delta */
  const applyMoneyDelta = (delta) => {
    if (delta === 0) return false;
    const before = game.getMoney();
    if (before === null) return false;
    const clampedDelta = delta < 0 ? Math.max(-before, delta) : delta;
    if (clampedDelta === 0) return false;
    const after = game.addMoney(clampedDelta, { force: !skipUnlimited });
    if (after === null || after === before) return false;
    netEarned += after - before;
    return true;
  };

  game.on("ready", renderHud);
  game.on("worldLoad", () => {
    tripsTaxed = 0;
    penaltyCount = 0;
    netEarned = 0;
    renderHud();
  });

  game.onJourneyComplete((event) => {
    const delta = computeTripPayout(event, cfg);
    if (delta === 0) return;
    if (applyMoneyDelta(delta)) {
      if (delta > 0) tripsTaxed++;
      else penaltyCount++;
      renderHud();
    }
  });

  if (typeof setInterval === "function" && typeof game.getBuildingSatisfaction === "function") {
    const timer = /** @type {number | { unref?: () => void }} */ (
      setInterval(() => {
        const gs = typeof game.getGameState === "function" ? game.getGameState() : null;
        const ss = gs?.saveState;
        const paused = typeof game.isPaused === "function"
          ? game.isPaused()
          : Boolean(/** @type {{ pauseStateBuffer?: Int32Array } | undefined} */ (ss)?.pauseStateBuffer?.[0] === 1);
        if (!ss || paused) return;
        const { unreachableCount, penalty } = computeUnreachablePenalty(ss, game.getBuildingSatisfaction, cfg);
        if (penalty > 0 && applyMoneyDelta(-penalty)) {
          penaltyCount += unreachableCount;
          renderHud();
        }
      }, intervalMs)
    );
    if (timer && typeof timer === "object" && typeof timer.unref === "function") {
      timer.unref();
    }
    if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
      window.addEventListener("beforeunload", () => clearInterval(/** @type {number} */ (timer)));
    }
  }
}
