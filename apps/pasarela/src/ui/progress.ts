import { h } from "./dom";

/**
 * Lista de pasos con check: los anteriores a `current` quedan hechos (✓), el actual se anima y
 * los siguientes esperan. Con `current >= steps.length` todos quedan hechos.
 */
export function renderSteps(el: HTMLElement, steps: string[], current: number): void {
  el.replaceChildren(
    ...steps.map((label, i) => {
      const state = i < current ? "done" : i === current ? "active" : "";
      return h("div", { class: `status-row ${state}` },
        h("span", { class: "step-dot", "aria-hidden": "true" }, i < current ? "✓" : ""),
        label);
    }),
  );
}
