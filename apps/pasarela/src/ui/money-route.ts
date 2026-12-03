import { ASSETS, type AssetId } from "../lib/network";
import { h } from "./dom";

/**
 * Ruta del dinero animada: Tú → Stellar → Fundación, con monedas que viajan por la línea.
 * Muestra si hay conversión automática o si el dinero va directo.
 */
export function moneyRoute(receiver: string): { el: HTMLElement; set(send: AssetId, dest: AssetId): void } {
  const from = h("div", { class: "flow-node" }, h("div", { class: "flow-dot", style: "background:var(--lime)" }, "Tú"), h("small", {}, ""));
  const mid = h("div", { class: "flow-node" }, h("div", { class: "flow-dot", style: "background:var(--blue)" }, "★"), h("small", {}, ""));
  const to = h("div", { class: "flow-node" }, h("div", { class: "flow-dot", style: "background:var(--green)" }, receiver.slice(0, 1).toUpperCase()), h("small", {}, ""));
  const line = () => h("div", { class: "flow-line", "aria-hidden": "true" }, h("span", { class: "flow-coin" }), h("span", { class: "flow-coin late" }));
  const el = h("div", { class: "flow", role: "img" }, from, line(), mid, line(), to);

  return {
    el,
    set(send, dest) {
      const converts = send !== dest;
      from.querySelector("small")!.textContent = `Donas en ${ASSETS[send].name.toLowerCase()}`;
      mid.querySelector("small")!.textContent = converts ? "Stellar convierte" : "Directo por Stellar";
      to.querySelector("small")!.textContent = `${receiver} recibe ${ASSETS[dest].name.toLowerCase()}`;
      el.setAttribute("aria-label", `${from.textContent} → ${mid.textContent} → ${to.textContent}`);
    },
  };
}
