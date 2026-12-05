import { backLink } from "../ui/back-link";
import { h } from "../ui/dom";
import { myDonations } from "../ui/my-donations";

/** Pantalla "Mis donaciones": lo que esta persona donó desde este navegador, con sus comprobantes. */
export function misDonaciones(): HTMLElement {
  const list = myDonations();
  return h("main", { class: "checkout mine" },
    backLink(),
    h("h1", {}, "Mis donaciones"),
    list ?? h("div", { class: "card saved-empty" },
      h("p", {}, "Todavía no has donado desde este navegador."),
      h("p", { class: "muted" }, "Cuando dones, aquí queda tu comprobante para volver a verlo cuando quieras.")));
}
