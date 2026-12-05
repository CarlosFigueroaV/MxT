import { savedDonations } from "../lib/my-donations";
import { h } from "./dom";
import { timeAgo } from "./time-ago";

const SHOWN = 5;

/**
 * "Mis donaciones": las que esta persona hizo desde este navegador, con enlace a su comprobante y a
 * la campaña. Devuelve null si no hay ninguna, para que la portada no muestre un bloque vacío.
 */
export function myDonations(): HTMLElement | null {
  const all = savedDonations();
  if (all.length === 0) return null;
  const extra = all.length - SHOWN;
  return h("section", { class: "saved-donations", id: "mis-donaciones", tabindex: "-1" },
    h("h2", {}, "Mis donaciones"),
    h("ol", { class: "saved-list" },
      ...all.slice(0, SHOWN).map((d) =>
        h("li", { class: "card saved-item" },
          h("div", { class: "saved-main" },
            h("strong", {}, d.foundation),
            d.cause ? h("span", { class: "saved-cause muted" }, d.cause) : null,
            h("span", { class: "muted" }, `${d.label} · ${timeAgo(d.at)}`)),
          h("div", { class: "saved-links" },
            h("a", { class: "receipt-link", href: `#/recibo/${d.hash}` }, "Ver comprobante"),
            h("a", { class: "panel-link", href: d.panel }, "Ver campaña"))))),
    extra > 0 ? h("p", { class: "muted saved-note" }, `y ${extra} ${extra === 1 ? "donación más" : "donaciones más"}`) : null,
    h("p", { class: "muted saved-note" }, "Guardadas en este navegador. El registro de cada donación en la red es permanente: con su comprobante se verifica desde cualquier lugar."));
}
