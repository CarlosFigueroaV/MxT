import { toCanvas } from "qrcode";
import { STROOPS_PER_UNIT, formatStroops, fromStroops, mulDiv, parseUserAmount, roundStroops, toStroops } from "../lib/amounts";
import { chargeLink, newMemo, type Charge } from "../lib/charge";
import { publicBase } from "../lib/public-url";
import { copPerUsd } from "../lib/rates";
import { TRUWAY } from "../lib/truway";
import { campaignLive } from "../ui/campaign-live";
import { h, mount } from "../ui/dom";
import { createDemo, restoreDemo, type DemoStep } from "../wallet/demo";

const STEPS: [DemoStep, string][] = [
  ["crear", "Creando tu cuenta"],
  ["fondear", "Recibiendo saldo de prueba (gratis)"],
  ["activar", "Activando dólares digitales"],
  ["listo", "¡Lista para recibir donaciones!"],
];

/** Cobrar en 3 pasos: cuenta → monto en pesos → QR y aviso en vivo. */
export function cobrar(): HTMLElement {
  const root = h("main", { class: "checkout" });
  const wallet = restoreDemo("cobrar");
  if (wallet) amountStep(root, wallet.publicKey);
  else accountStep(root);
  return root;
}

function accountStep(root: HTMLElement): void {
  const list = h("div", { class: "status", "aria-live": "polite" });
  const btn = h("button", { class: "btn btn-primary" }, "Crear mi cuenta de prueba");
  btn.addEventListener("click", async () => {
    btn.disabled = true;
    try {
      const w = await createDemo("cobrar", (step) => {
        const at = STEPS.findIndex(([k]) => k === step);
        list.replaceChildren(
          ...STEPS.map(([, label], i) => {
            const done = i < at || step === "listo";
            return h("div", { class: `status-row ${done ? "done" : i === at ? "active" : ""}` }, done ? "✓ " : "• ", label);
          }),
        );
      });
      amountStep(root, w.publicKey);
    } catch (e) {
      list.append(h("p", { style: "color:var(--coral)" }, (e as Error).message));
      btn.disabled = false;
    }
  });
  mount(
    root,
    h("a", { href: "#/", class: "muted" }, "← Volver"),
    h("h1", {}, "¿Dónde recibe las donaciones tu fundación?"),
    h("p", { class: "muted" }, "Creamos una cuenta de prueba para ti en unos 10 segundos. No tienes que instalar nada."),
    btn,
    list,
  );
}

function amountStep(root: HTMLElement, account: string): void {
  const amount = h("input", { class: "field amount", inputmode: "numeric", placeholder: "$0", "aria-label": "Monto en pesos" });
  const usd = h("p", { class: "muted", "aria-live": "polite" }, "Escribe el monto en pesos colombianos");
  const name = h("input", { class: "field", value: "Mi fundación", maxlength: "40", "aria-label": "Nombre de la fundación" });
  const title = h("input", { class: "field", placeholder: "Causa (ej. Útiles escolares 2027)", maxlength: "60", "aria-label": "Concepto" });
  let rate = "3440";
  const usdc = () => {
    const cop = parseUserAmount(amount.value, 0);
    return cop ? roundStroops(mulDiv(cop, STROOPS_PER_UNIT, toStroops(rate)), 2, true) : null;
  };
  const update = () => {
    const v = usdc();
    usd.textContent = v ? `Recibirás ≈ ${formatStroops(v)} dólares digitales (USDC)` : "Escribe el monto en pesos colombianos";
  };
  void copPerUsd().then((r) => {
    rate = r.copPerUsd;
    update();
  });
  amount.addEventListener("input", update);
  const go = h("button", { class: "btn btn-primary" }, "Crear enlace de donación");
  go.addEventListener("click", () => {
    const v = usdc();
    if (!v) return amount.focus();
    const memo = newMemo();
    // Cada enlace es una campaña en la tesorería Truway: así cada donación queda registrada.
    const charge: Charge = {
      v: 1,
      to: account,
      asset: "USDC",
      amount: fromStroops(v),
      memo,
      merchant: name.value,
      title: title.value,
      treasury: TRUWAY.demoTreasury,
      campaign: memo,
    };
    shareStep(root, charge, amount.value);
  });
  mount(root, h("a", { href: "#/", class: "muted" }, "← Volver"), h("h1", {}, "¿Cuánto quieres pedir por donación?"), amount, usd, name, title, go);
  amount.focus();
}

function shareStep(root: HTMLElement, charge: Charge, copText: string): void {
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
  const panelHref = `#/panel/${charge.treasury}/${charge.campaign}`;
  mount(
    root,
    h("p", { class: "muted" }, charge.title || "Cobro"),
    h("div", { class: "amount" }, `$${copText}`),
    h("p", { class: "muted" }, `≈ ${formatStroops(toStroops(charge.amount))} dólares digitales · código ${charge.memo}`),
    h("div", { class: "card", style: "display:grid;place-items:center;background:#fff" }, canvas),
    h("p", { class: "muted", style: "text-align:center" }, "Quien dona lo escanea con la cámara del celular"),
    copy,
    h("a", { class: "btn btn-ghost", href: `https://wa.me/?text=${encodeURIComponent(link)}`, target: "_blank", rel: "noopener", style: "display:grid;place-items:center;text-decoration:none" }, "Enviar por WhatsApp"),
    h("a", { class: "btn btn-ghost", href: panelHref, style: "display:grid;place-items:center;text-decoration:none" }, "Abrir el panel público de la campaña"),
    h("p", { class: "muted", style: "text-align:center" }, "Cada donación llega a la tesorería Truway de tu fundación y aparece aquí en segundos."),
    campaignLive(charge.treasury!, charge.campaign!),
  );
}
