import { toCanvas } from "qrcode";
import { STROOPS_PER_UNIT, formatStroops, fromStroops, mulDiv, parseUserAmount, roundStroops, toStroops } from "../lib/amounts";
import { chargeLink, newMemo, type Charge } from "../lib/charge";
import { isValidGoal } from "../lib/goal";
import { publicBase } from "../lib/public-url";
import { copPerUsd } from "../lib/rates";
import { TRUWAY } from "../lib/truway";
import { backLink } from "../ui/back-link";
import { campaignLive } from "../ui/campaign-live";
import { h, mount } from "../ui/dom";
import type { DemoStep } from "../wallet/demo";
import { prepareAccount, type AccountStatus, type PreparedAccount } from "../wallet/prepare-account";

const STEP_LABELS: Record<DemoStep, string> = {
  crear: "Creando tu cuenta de prueba…",
  fondear: "Recibiendo saldo de prueba (gratis)…",
  activar: "Activando dólares digitales…",
  listo: "Terminando…",
};

/**
 * Recibir donaciones en 2 pasos: tu campaña (nombre, causa y meta) → QR y donaciones en vivo. La
 * cuenta de prueba se crea sola en segundo plano mientras la persona escribe, así no espera.
 */
export function cobrar(): HTMLElement {
  const root = h("main", { class: "checkout campaign" });
  campaignStep(root, prepareAccount());
  return root;
}

/** Campo con su etiqueta visible arriba y una ayuda breve debajo. */
const fieldGroup = (label: string, input: HTMLElement, help?: string) =>
  h("label", { class: "fgroup" }, h("span", { class: "flabel" }, label), input, help ? h("span", { class: "fhelp" }, help) : null);

/** Monto de referencia del enlace: quien dona elige libre, pero el enlace siempre lleva uno. */
const REFERENCE_PESOS = 50_000n;

/**
 * Tu campaña: nombre, causa y meta en pesos, o "Sin límite". Quien dona elige su propio monto;
 * la meta solo sirve para mostrar cuánto falta.
 */
function campaignStep(root: HTMLElement, account: PreparedAccount): void {
  let unlimited = false;
  const withGoal = h("button", { class: "seg", type: "button", "aria-pressed": "true" }, "Con meta");
  const noLimit = h("button", { class: "seg", type: "button", "aria-pressed": "false" }, "Sin límite");
  const goal = h("input", { class: "field goal-amount", inputmode: "numeric", placeholder: "$0", "aria-label": "Meta en pesos" });
  const quickGoals = [1_000_000n, 5_000_000n, 10_000_000n].map((pesos) => {
    const chip = h("button", { class: "chip", type: "button" }, "$" + formatStroops(pesos * STROOPS_PER_UNIT, 0));
    chip.addEventListener("click", () => {
      goal.value = "$" + formatStroops(pesos * STROOPS_PER_UNIT, 0);
      update();
    });
    return chip;
  });
  const goalBox = h("div", { class: "goal-box" }, goal, h("div", { class: "goal-quick", role: "group", "aria-label": "Metas sugeridas" }, ...quickGoals));
  const hint = h("p", { class: "goal-note", "aria-live": "polite" },"¿Cuánto quieres recaudar en total? Escríbelo en pesos.");
  const name = h("input", { class: "field", placeholder: "Ej. Fundación Manos Unidas", maxlength: "40", autocomplete: "organization" });
  const title = h("input", { class: "field", placeholder: "Útiles escolares 2027", maxlength: "60" });
  let rate = "3440";
  const goalPesos = () => {
    const cop = parseUserAmount(goal.value, 0);
    const pesos = cop ? String(cop / STROOPS_PER_UNIT) : "";
    return isValidGoal(pesos) ? pesos : null;
  };
  const update = () => {
    goalBox.hidden = unlimited;
    withGoal.setAttribute("aria-pressed", String(!unlimited));
    noLimit.setAttribute("aria-pressed", String(unlimited));
    const g = goalPesos();
    hint.textContent = unlimited
      ? "Sin límite: la campaña recibe donaciones sin una cifra final."
      : g
        ? `Meta: $${formatStroops(BigInt(g) * STROOPS_PER_UNIT, 0)}. Cada quien dona lo que quiera.`
        : "¿Cuánto quieres recaudar en total? Escríbelo en pesos.";
  };
  withGoal.addEventListener("click", () => {
    unlimited = false;
    update();
    goal.focus();
  });
  noLimit.addEventListener("click", () => {
    unlimited = true;
    update();
  });
  void copPerUsd().then((r) => (rate = r.copPerUsd));
  goal.addEventListener("input", () => {
    // Separador de miles mientras se escribe: 5000000 se ve como $5.000.000.
    const cop = parseUserAmount(goal.value, 0);
    if (cop) goal.value = "$" + formatStroops(cop, 0);
    update();
  });
  const go = h("button", { class: "btn btn-dark", disabled: true }, "Crear enlace de donación", h("span", { "aria-hidden": "true" }, "→"));
  const accountLine = h("p", { class: "account-status", role: "status", "aria-live": "polite" });
  const retry = h("button", { type: "button" }, "Reintentar");
  retry.addEventListener("click", () => account.retry());
  // La cuenta se prepara sola: aquí solo se muestra cómo va y se habilita el botón cuando está lista.
  const showAccount = (s: AccountStatus) => {
    accountLine.className = `account-status ${s.kind === "creating" ? "" : s.kind}`.trim();
    const text = s.kind === "creating" ? STEP_LABELS[s.step] : s.kind === "ready" ? "Tu cuenta de prueba está lista" : s.message;
    accountLine.replaceChildren(h("span", { class: "account-dot", "aria-hidden": "true" }), text, ...(s.kind === "failed" ? [retry] : []));
    go.disabled = s.kind !== "ready";
  };
  go.addEventListener("click", () => {
    const ready = account.status();
    if (ready.kind !== "ready") return;
    const g = goalPesos();
    if (!unlimited && !g) return goal.focus();
    const memo = newMemo();
    const reference = roundStroops(mulDiv(REFERENCE_PESOS * STROOPS_PER_UNIT, STROOPS_PER_UNIT, toStroops(rate)), 2, true);
    // Cada enlace es una campaña en la tesorería Truway: así cada donación queda registrada.
    const charge: Charge = {
      v: 1,
      to: ready.publicKey,
      asset: "USDC",
      amount: fromStroops(reference),
      memo,
      merchant: name.value.trim() || "Mi fundación",
      title: title.value,
      treasury: TRUWAY.demoTreasury,
      campaign: memo,
      ...(unlimited || !g ? {} : { goal: g }),
    };
    shareStep(root, charge);
  });
  mount(
    root,
    backLink("campaign-back"),
    h("header", { class: "campaign-head" },
      h("p", { class: "campaign-eyebrow" }, "Nueva campaña"),
      h("h1", {}, "Cuéntanos de ", h("em", {}, "tu campaña")),
      h("p", { class: "campaign-lead" }, "Así verán tu causa las personas que donan. Te toma menos de un minuto."),
      h("ol", { class: "stepper", "aria-label": "Pasos" },
        h("li", { "aria-current": "step" }, h("span", { class: "n", "aria-hidden": "true" }, "1"), "Campaña"),
        h("li", {}, h("span", { class: "n", "aria-hidden": "true" }, "2"), "Enlace y QR"))),
    h("div", { class: "card campaign-card" },
      fieldGroup("Nombre de tu fundación", name, "Así la verán quienes donen. Si la dejas vacía, usaremos “Mi fundación”."),
      fieldGroup("Causa de la campaña", title, "Para qué se recauda. Es opcional."),
      h("h2", { class: "flabel" }, "¿Tiene una meta?"),
      h("div", { class: "segmented", role: "group", "aria-label": "Meta de la campaña" }, withGoal, noLimit),
      goalBox,
      hint,
      accountLine,
      go),
  );
  account.subscribe(showAccount);
  goal.focus();
}

function shareStep(root: HTMLElement, charge: Charge): void {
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
    campaignLive(charge.treasury!, charge.campaign!, charge.goal),
  );
}
