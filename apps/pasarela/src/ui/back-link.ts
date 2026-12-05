import { canGoBack } from "../lib/navigation";
import { h } from "./dom";

/**
 * "← Volver": regresa a la pantalla de la que se vino (por ejemplo, de la campaña a Mis donaciones).
 * Si se entró directo por un enlace no hay pantalla anterior en la app, así que va a la portada.
 */
export function backLink(extraClass = ""): HTMLElement {
  // La flecha es solo dibujo: el lector de pantalla dice "Volver, enlace" y no "flecha izquierda".
  const link = h("a", { href: "#/", class: `muted${extraClass ? ` ${extraClass}` : ""}` }, h("span", { "aria-hidden": "true" }, "← "), "Volver");
  link.addEventListener("click", (event) => {
    if (!canGoBack()) return;
    event.preventDefault();
    history.back();
  });
  return link;
}
