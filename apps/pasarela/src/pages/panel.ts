import { StrKey } from "@stellar/stellar-sdk";
import { isValidGoal } from "../lib/goal";
import { TRUWAY } from "../lib/truway";
import { campaignLive } from "../ui/campaign-live";
import { h, mount } from "../ui/dom";

/**
 * Panel público de una campaña (`#/panel/<tesorería>/<campaña>[/<meta en pesos>]`): lo puede
 * abrir la fundación, quien dona o cualquier persona que quiera verificar. Todo sale del
 * registro en Truway; sin meta, la campaña no tiene límite.
 */
export function panel(treasury: string, campaign: string, goal?: string): HTMLElement {
  const root = h("main", { class: "checkout" });
  const back = h("a", { href: "#/", class: "muted" }, "← Volver");
  if (!StrKey.isValidContract(treasury) || !/^[A-Za-z0-9-]{1,40}$/.test(campaign) || (goal && !isValidGoal(goal))) {
    mount(root, back, h("h1", {}, "Este panel no existe"), h("p", { class: "muted" }, "Revisa el enlace que te compartieron."));
    return root;
  }
  mount(
    root,
    back,
    h("span", { class: "badge-testnet" }, "Red de pruebas · dinero sin valor real"),
    h("h1", {}, "Donaciones de la campaña"),
    h("p", { class: "muted" }, "Cada donación queda registrada en Truway. Cualquiera puede verificar estas cifras: nadie las puede editar ni borrar."),
    campaignLive(treasury, campaign, goal || undefined),
    h("p", { class: "contract-note" },
      "Tesorería Truway ",
      h("a", { href: TRUWAY.explorerContract(treasury), target: "_blank", rel: "noopener" }, `${treasury.slice(0, 4)}…${treasury.slice(-5)}`),
      ` · campaña ${campaign}`),
  );
  return root;
}
