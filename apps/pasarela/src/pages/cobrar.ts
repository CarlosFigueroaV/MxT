import { STROOPS_PER_UNIT, formatStroops, parseUserAmount } from "../lib/amounts";
import { buildCampaignCharge } from "../lib/campaign-charge";
import { encodeCharge, newMemo } from "../lib/charge";
import { localFoundation, publishFoundation, rememberCampaign, type FoundationCampaign } from "../lib/foundation";
import { isValidGoal } from "../lib/goal";
import { copPerUsd } from "../lib/rates";
import { backLink } from "../ui/back-link";
import { h, mount } from "../ui/dom";
import { restoreDemo, type DemoStep } from "../wallet/demo";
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

/**
 * La campaña queda en la fundación de esta cuenta: en este navegador al instante y, sin hacer esperar,
 * en la propia cuenta de la red. Si eso falla, "Mi fundación" la sube la próxima vez que se abra.
 */
function saveToFoundation(publicKey: string, name: string, campaign: FoundationCampaign): void {
  rememberCampaign(publicKey, name, campaign);
  const wallet = restoreDemo("cobrar");
  if (wallet?.publicKey === publicKey) void publishFoundation(wallet, { name: name || localFoundation(publicKey).name, campaigns: [campaign] }).catch(() => undefined);
}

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
    // Una fundación que ya entró encuentra su nombre puesto, sin pisar lo que la persona escribió.
    if (s.kind === "ready" && !name.value) name.value = localFoundation(s.publicKey).name;
    accountLine.replaceChildren(h("span", { class: "account-dot", "aria-hidden": "true" }), text, ...(s.kind === "failed" ? [retry] : []));
    go.disabled = s.kind !== "ready";
  };
  go.addEventListener("click", () => {
    const ready = account.status();
    if (ready.kind !== "ready") return;
    const g = goalPesos();
    if (!unlimited && !g) return goal.focus();
    const memo = newMemo();
    const goalValue = unlimited || !g ? undefined : g;
    const charge = buildCampaignCharge({ to: ready.publicKey, name: name.value, title: title.value, id: memo, goal: goalValue, copPerUsd: rate });
    saveToFoundation(ready.publicKey, name.value.trim(), { id: memo, ...(goalValue ? { goal: goalValue } : {}), title: title.value.trim(), at: Date.now() });
    // La pantalla de la campaña tiene su propia dirección: así "← Volver" desde el panel regresa al QR.
    location.hash = `#/campana/${encodeCharge(charge)}`;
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
