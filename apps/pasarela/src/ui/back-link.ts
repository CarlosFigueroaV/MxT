import { canGoBack } from "../lib/navigation";
import { h } from "./dom";

/**
 * "← Volver": regresa a la pantalla de la que se vino (por ejemplo, de la campaña a Mis donaciones).
 * Si se entró directo por un enlace no hay pantalla anterior en la app, así que va a la portada.
 */
export function backLink(extraClass = ""): HTMLElement {
  const link = h("a", { href: "#/", class: `muted${extraClass ? ` ${extraClass}` : ""}` }, "← Volver");
  link.addEventListener("click", (event) => {
    if (!canGoBack()) return;
    event.preventDefault();
    history.back();
  });
  return link;
}
