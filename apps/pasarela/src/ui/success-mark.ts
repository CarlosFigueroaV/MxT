import { h } from "./dom";
import { s } from "./svg";

/**
 * Marca de "¡Gracias por donar!": un círculo verde que aparece con rebote, un check que se traza
 * y dos anillos que se expanden. Es decorativa (el título ya lo dice); con movimiento reducido el
 * CSS la deja quieta y completa.
 */
export function successMark(): HTMLElement {
  return h("div", { class: "success-mark", "aria-hidden": "true" },
    h("span", { class: "mark-ring" }),
    h("span", { class: "mark-ring late" }),
    s("svg", { viewBox: "0 0 88 88", width: 88, height: 88, focusable: "false" },
      s("circle", { class: "mark-disc", cx: 44, cy: 44, r: 44 }),
      s("path", { class: "mark-tick", d: "M25 46 L39 60 L64 31", pathLength: 1, fill: "none" })));
}
