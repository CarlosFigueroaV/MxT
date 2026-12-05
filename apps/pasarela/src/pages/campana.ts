import { toCanvas } from "qrcode";
import { STROOPS_PER_UNIT, formatStroops } from "../lib/amounts";
import { chargeLink, decodeCharge, type Charge } from "../lib/charge";
import { publicBase } from "../lib/public-url";
import { backLink } from "../ui/back-link";
import { campaignLive } from "../ui/campaign-live";
import { h, mount } from "../ui/dom";

/**
 * Tu campaña (`#/campana/<datos>`): el QR arriba y tres opciones para compartir (copiar el enlace,
 * WhatsApp y el panel público), con las donaciones en vivo. Tiene dirección propia para que
 * "← Volver" desde el panel regrese aquí en vez de perder el QR.
 */
export function campana(encoded: string): HTMLElement {
  const root = h("main", { class: "checkout campaign" });
  let charge: Charge;
  try {
    charge = decodeCharge(encoded);
  } catch (e) {
    mount(root, backLink("campaign-back"), h("h1", {}, "Este enlace no funciona"), h("p", { class: "muted" }, (e as Error).message));
    return root;
  }
  if (!charge.treasury || !charge.campaign) {
    mount(root, backLink("campaign-back"), h("h1", {}, "Este enlace no es de una campaña"), h("p", { class: "muted" }, "Crea una campaña desde Recibir donaciones."));
    return root;
  }

  const link = chargeLink(charge, publicBase());
  const canvas = h("canvas", { "aria-label": "Código QR del cobro" });
  void toCanvas(canvas, link, { width: 260, margin: 1 });
  const copy = h("button", { class: "btn btn-ghost" }, "Copiar enlace");
  copy.addEventListener("click", async () => {
    try {
      // navigator.clipboard solo existe en HTTPS o localhost.
      await navigator.clipboard.writeText(link);
      copy.textContent = "¡Copiado!";
    } catch {
      window.prompt("Copia el enlace de donación:", link);
    }
  });
  const panelHref = `#/panel/${charge.treasury}/${charge.campaign}${charge.goal ? `/${charge.goal}` : ""}`;
  mount(
    root,
    backLink("campaign-back"),
    h("div", { class: "share-head" },
      h("p", { class: "muted" }, charge.title || "Campaña"),
      charge.goal ? h("span", { class: "share-label" }, "Meta de la campaña") : null,
      h("div", { class: "amount" }, charge.goal ? "$" + formatStroops(BigInt(charge.goal) * STROOPS_PER_UNIT, 0) : "Sin límite"),
      h("p", { class: "muted" }, `Cada quien dona lo que quiera · código ${charge.memo}`)),
    h("div", { class: "card", style: "display:grid;place-items:center;background:#fff" }, canvas),
    h("p", { class: "muted", style: "text-align:center" }, "Quien dona lo escanea con la cámara del celular"),
    copy,
    h("a", { class: "btn btn-ghost", href: `https://wa.me/?text=${encodeURIComponent(link)}`, target: "_blank", rel: "noopener", style: "display:grid;place-items:center;text-decoration:none" }, "Enviar por WhatsApp"),
    h("a", { class: "btn btn-ghost", href: panelHref, style: "display:grid;place-items:center;text-decoration:none" }, "Abrir el panel público de la campaña"),
    h("p", { class: "muted", style: "text-align:center" }, "Cada donación llega a la tesorería Truway de tu fundación y aparece aquí en segundos."),
    campaignLive(charge.treasury, charge.campaign, charge.goal),
  );
  return root;
}
