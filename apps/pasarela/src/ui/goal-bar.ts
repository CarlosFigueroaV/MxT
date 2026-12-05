import { formatStroops, roundPesos } from "../lib/amounts";
import type { GoalProgress } from "../lib/goal";
import { h } from "./dom";

const pesos = (stroops: bigint) => `$${formatStroops(stroops, 0)}`;

/**
 * Barra de progreso de la campaña: "$1.250.000 de $5.000.000 · 25 %". Sin meta muestra lo
 * recaudado y "Sin límite". Al llegar a la meta se pinta de verde y dice "¡Meta cumplida!".
 */
export function goalBar(): { el: HTMLElement; update(p: GoalProgress): void } {
  const raised = h("strong", { class: "goal-raised" }, "$0");
  const of = h("span", { class: "muted" }, "");
  const pct = h("span", { class: "goal-pct" }, "");
  const fill = h("div", { class: "goal-fill" });
  const track = h("div", { class: "goal-track", role: "progressbar", "aria-label": "Avance de la campaña hacia su meta", "aria-valuemin": "0", "aria-valuemax": "100" }, fill);
  const el = h("div", { class: "goal", "aria-live": "polite" }, h("div", { class: "goal-head" }, h("div", {}, raised, " ", of), pct), track);

  return {
    el,
    update(p) {
      raised.textContent = pesos(roundPesos(p.raisedCop));
      if (p.goalCop === null || p.percent === null) {
        of.textContent = "recaudados";
        pct.textContent = "Sin límite";
        track.hidden = true;
        el.classList.remove("reached");
        return;
      }
      of.textContent = `de ${pesos(p.goalCop)}`;
      pct.textContent = p.reached ? "¡Meta cumplida!" : `${p.percent.toFixed(p.percent < 10 ? 1 : 0).replace(".", ",")} %`;
      track.hidden = false;
      track.setAttribute("aria-valuenow", String(Math.round(p.percent)));
      fill.style.width = `${Math.max(p.percent, p.raisedCop > 0n ? 2 : 0)}%`;
      el.classList.toggle("reached", p.reached);
    },
  };
}
