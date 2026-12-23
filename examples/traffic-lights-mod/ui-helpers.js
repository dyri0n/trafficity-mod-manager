/**
 * @typedef {{ target: { value: string } }} RangeChangeEvent
 */

/**
 * Renders a shared Delay slider row (`-1s`, range input, `+1s`, plus optional inline label).
 * Reused by `SyncTimelineCard` and the "Add Sync Link" form.
 * @param {TrafficityModuleMap["REACT"]["createElement"]} h
 * @param {{
 *   label?: string | null,
 *   value: number,
 *   min?: number,
 *   max: number,
 *   step?: number,
 *   onChange: (nextValue: number) => void,
 *   onStep?: (delta: number) => void,
 * }} opts
 */
export const renderDelayRow = (h, { label, value, min = 0, max, step = 1, onChange, onStep }) => {
    const handleStep = (/** @type {number} */ delta) => {
        if (typeof onStep === "function") {
            onStep(delta);
        } else {
            onChange(Math.max(min, Number((value + delta).toFixed(1))));
        }
    };
    return h(
        "div",
        { className: "tmod-tl-delay-row" },
        label ? h("span", { className: "tmod-tl-delay-label" }, label) : null,
        h(
            "button",
            {
                type: "button",
                className: "tmod-tl-btn tmod-tl-step-btn",
                onClick: () => handleStep(-1),
            },
            "-1s",
        ),
        h("input", {
            type: "range",
            className: "tmod-tl-range",
            min: String(min),
            max: String(max),
            step: String(step),
            value: String(value),
            onChange: (/** @type {RangeChangeEvent} */ e) => onChange(Math.max(min, Number(e.target.value) || 0)),
        }),
        h(
            "button",
            {
                type: "button",
                className: "tmod-tl-btn tmod-tl-step-btn",
                onClick: () => handleStep(1),
            },
            "+1s",
        ),
    );
};

/**
 * Renders a horizontal phase selector pill row (`P1..PN`).
 * Reused by "When this phase is on:" and "Trigger target phase:" in the Green-Wave tab.
 * @param {TrafficityModuleMap["REACT"]["createElement"]} h
 * @param {{
 *   label: string,
 *   phaseIds: number[],
 *   activePhaseId: string | number,
 *   keyPrefix: string,
 *   onSelect: (phaseId: number) => void,
 * }} opts
 */
export const renderPhasePillRow = (h, { label, phaseIds, activePhaseId, keyPrefix, onSelect }) =>
    h(
        "div",
        { className: "tmod-tl-pick-group" },
        h("div", { className: "tmod-tl-pick-label" }, label),
        h(
            "div",
            { className: "tmod-tl-phase-flex-row ui-wheel-scroll" },
            ...(phaseIds || []).map((pid, idx) => {
                const active = String(pid) === String(activePhaseId);
                return h(
                    "button",
                    {
                        key: `${keyPrefix}-${pid}`,
                        type: "button",
                        "aria-pressed": active,
                        "data-phase-id": String(pid),
                        className: `tmod-tl-pick-pill tmod-tl-phase-pill${active ? " active" : ""}`,
                        onClick: (/** @type {MouseEvent} */ ev) => {
                            ev?.stopPropagation?.();
                            onSelect(pid);
                        },
                    },
                    `P${idx + 1}`,
                );
            }),
        ),
    );
