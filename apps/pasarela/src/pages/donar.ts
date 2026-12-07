import { formatStroops, toStroops } from "../lib/amounts";
import { decodeCharge, type Charge } from "../lib/charge";
import { userMessage } from "../lib/errors";
import { saveDonation } from "../lib/my-donations";
import { ASSETS, NETWORK, horizon } from "../lib/network";
import { convertToUsdc, pay } from "../lib/payments";
import { convertCopToUsdc, usdcToRegister } from "../lib/cop-to-usdc";
import { POLLAR, startDeposit, waitForCop } from "../lib/pollar";
import { quote, type Quote } from "../lib/quotes";
import { goalProgress } from "../lib/goal";
import { FALLBACK_RATE, copPerUsd } from "../lib/rates";
import { NOT_OFFICIAL_TREASURY, campaignTotal, fundDonation, isOfficialTreasury } from "../lib/truway";
import { amountPicker } from "../ui/amount-picker";
import { backLink } from "../ui/back-link";
import { goalBar } from "../ui/goal-bar";
import { assetPicker } from "../ui/asset-picker";
import { cardForm } from "../ui/card-form";
import { pollarStep } from "../ui/pollar-step";
import { celebrate } from "../ui/celebrate";
import { h, mount } from "../ui/dom";
import { moneyRoute } from "../ui/money-route";
import { renderSteps } from "../ui/progress";
import { successMark } from "../ui/success-mark";
import { createDemo, forgetDemo, restoreDemo } from "../wallet/demo";
import type { Wallet } from "../wallet/types";

const back = backLink;
const CREATING = "Creando tu cuenta de prueba (gratis)";
const seconds = (ms: number) => (ms / 1000).toFixed(1).replace(".", ",");
const arrow = (symbol: string) => h("span", { "aria-hidden": "true" }, symbol);
/** Enlace con forma de botón; los externos se abren en otra pestaña y llevan ↗. */
const action = (kind: "btn-dark" | "btn-ghost" | "btn-soft", href: string, label: string, external = false) =>
  external
    ? h("a", { class: `btn ${kind}`, href, target: "_blank", rel: "noopener" }, label, arrow("↗"))
    : h("a", { class: `btn ${kind}`, href, }, label, kind === "btn-dark" ? arrow("→") : null);

/**
 * Muestra el agradecimiento y le pasa el foco a su título. El botón Donar desaparece al confirmar:
 * sin esto, quien usa teclado o lector de pantalla queda al comienzo de la página sin oír qué pasó.
 */
function showSuccess(root: HTMLElement, ...children: Parameters<typeof h>[2][]): void {
  const success = h("div", { class: "success" }, ...children);
  mount(root, success);
  const title = success.querySelector("h1");
  title?.setAttribute("tabindex", "-1");
  title?.focus();
}

/** Dirección del panel público de la campaña, con su meta si la tiene. */
const panelHref = (charge: Charge, treasury: string): string =>
  `#/panel/${treasury}/${charge.campaign ?? charge.memo}${charge.goal ? `/${charge.goal}` : ""}`;

/** Revisa que la cuenta de quien recibe exista y acepte dólares digitales. */
async function checkReceiver(charge: Charge): Promise<string | null> {
  try {
    const account = await horizon().loadAccount(charge.to);
    const usdc = ASSETS.USDC.asset();
    const accepts = account.balances.some((b) => "asset_code" in b && b.asset_code === usdc.code && b.asset_issuer === usdc.issuer);
    return accepts || charge.asset !== "USDC" ? null : "La cuenta de quien recibe todavía no acepta dólares digitales.";
  } catch {
    return "No encontramos la cuenta de quien recibe en la red.";
  }
}

/**
 * Donar: tarjeta de la fundación, monto en pesos, con qué donar (con cotización en vivo), ruta
 * animada del dinero y pasos hasta "¡Gracias!". Quien dona no elige cómo pagar ni necesita billetera:
 * la cuenta de prueba se crea sola con un clic.
 */
export function donar(encoded: string): HTMLElement {
  const root = h("main", { class: "checkout" });
  let charge: Charge;
  try {
    charge = decodeCharge(encoded);
  } catch (e) {
    mount(root, back(), h("h1", {}, "Este enlace no funciona"), h("p", { class: "muted" }, (e as Error).message));
    return root;
  }

  const status = h("div", { class: "status", "aria-live": "polite" });
  const btn = h("button", { class: "btn btn-dark pay-button", disabled: true }, "Elige un monto", h("span", { "aria-hidden": "true" }, "→"));
  let destAmount: string | null = charge.amount;
  let label = `${formatStroops(toStroops(charge.amount))} ${ASSETS[charge.asset].code}`;
  let current: Quote | null = null;
  let blocked = false;
  // Quien dona paga con la cuenta de prueba, que se crea sola al donar.
  let demo: Wallet | null = restoreDemo("pagar");

  /** Muestra por qué falló. Si la cuenta de prueba guardada ya gastó su saldo, ofrece empezar con una nueva. */
  function showFailure(e: unknown): void {
    const message = h("p", { style: "color:var(--coral)" }, userMessage(e));
    const fresh = h("button", { class: "btn btn-ghost", type: "button" }, "Probar con una cuenta de prueba nueva");
    fresh.addEventListener("click", () => {
      forgetDemo("pagar");
      demo = null;
      status.replaceChildren(h("p", { class: "muted" }, "Listo: tu próxima donación usa una cuenta de prueba nueva, con saldo."));
    });
    status.replaceChildren(message, fresh);
    refreshButton();
  }

  function refreshButton(): void {
    // En tesorería el pago siempre entra por Pollar, así que no esperamos un `Quote` del selector de activo.
    const needsQuote = !charge.treasury;
    btn.disabled = blocked || !destAmount || (needsQuote && !current);
    btn.replaceChildren(destAmount ? `Donar ${label}` : "Elige un monto", h("span", { "aria-hidden": "true" }, "→"));
  }

  const route = moneyRoute(charge.merchant);
  route.set(charge.asset, charge.asset);
  const picker = assetPicker(charge.asset, (q) => {
    current = q;
    if (q) route.set(q.send, q.dest);
    refreshButton();
  });
  const amountEl =
    charge.asset === "USDC"
      ? amountPicker(charge.treasury ? null : charge.amount, (usdc, pesos) => {
          destAmount = usdc;
          label = pesos;
          picker.setAmount(usdc);
          refreshButton();
        })
      : h("div", { class: "amount" }, label);
  if (charge.asset !== "USDC") picker.setAmount(charge.amount);

  // Cuánto lleva la campaña hacia su meta (o recaudado, si no tiene límite), leído de Truway.
  const progress = charge.treasury ? goalBar() : null;
  let rate = FALLBACK_RATE;
  if (progress && charge.treasury) {
    const treasury = charge.treasury;
    void Promise.all([campaignTotal(treasury, charge.campaign ?? charge.memo), copPerUsd()])
      .then(([total, r]) => {
        rate = r.copPerUsd;
        progress.update(goalProgress(total, rate, charge.goal));
      })
      .catch(() => (progress.el.hidden = true));
  }

  const block = (problem: string) => {
    blocked = true;
    refreshButton();
    status.replaceChildren(h("p", { style: "color:var(--coral)" }, problem));
  };
  void checkReceiver(charge).then((problem) => problem && block(problem));
  // Un enlace manipulado podría apuntar a otro contrato: se avisa antes de que alguien intente
  // donar. Si la red falla aquí no se bloquea; fundDonation() vuelve a verificar al donar.
  if (charge.treasury) {
    void isOfficialTreasury(charge.treasury).then((ok) => ok || block(NOT_OFFICIAL_TREASURY), () => undefined);
  }

  /** Pasos previos al pago: crear la cuenta de prueba si todavía no hay una. */
  const payerSteps = (): string[] => (demo ? [] : [CREATING]);

  /** Deja lista la cuenta que paga y la devuelve: la crea si hace falta. */
  async function readyPayer(show: (step: string) => void): Promise<Wallet> {
    if (!demo) {
      show(CREATING);
      demo = await createDemo("pagar", () => undefined);
    }
    return demo;
  }

  /**
   * Primero se "paga" la pasarela: si la campaña tiene tesorería Truway, se usa el sandbox real de
   * Pollar (recibe COP en la cuenta, se convertirá a USDC antes de registrar la donación). Para
   * campañas sueltas sin tesorería se mantiene el formulario de tarjeta de prueba de antes.
   */
  btn.addEventListener("click", () => {
    if (!destAmount) return;
    if (!charge.treasury && !current) return;
    const screen = [...root.childNodes];
    if (charge.treasury) {
      const amountCop = pesosFromUsdc(destAmount, rate);
      const requestedCop = String(Math.round(Number(destAmount) * Number(rate)));
      let payer: Wallet | null = null;
      const step = pollarStep({
        amountCop,
        requestedCop,
        merchant: charge.merchant,
        copPerUsd: rate,
        startDeposit,
        waitForCop,
        onBack: () => root.replaceChildren(...screen),
        onPaid: () => {
          if (!payer) return;
          root.replaceChildren(...screen);
          void startDonationWithCop(payer, amountCop);
        },
        // Si Pollar rechazó el depósito (p. ej. tope diario de su sandbox), la cuenta actual ya no
        // sirve: se descarta y se crea una nueva desde cero, sin el límite ya gastado.
        onNeedFreshWallet: async () => {
          forgetDemo("pagar");
          demo = null;
          const fresh = await createDemo("pagar", () => undefined);
          payer = fresh;
          return fresh;
        },
      });
      root.replaceChildren(step);
      void readyPayer(() => undefined).then((from) => {
        payer = from;
        step.setWallet(from);
      }).catch((e) => showFailure(e));
      return;
    }
    const card = cardForm({
      amount: label,
      merchant: charge.merchant,
      onBack: () => root.replaceChildren(...screen),
      onPaid: () => {
        root.replaceChildren(...screen);
        void startDonation();
      },
    });
    root.replaceChildren(card);
    card.querySelector("input")?.focus();
  });

  /** Convierte un monto en USDC a su equivalente en COP, dentro del rango que acepta Pollar. */
  function pesosFromUsdc(usdc: string, copPerUsd: string): string {
    const raw = Math.round(Number(usdc) * Number(copPerUsd));
    const clamped = Math.max(POLLAR.minCop, Math.min(POLLAR.maxCop, raw));
    return String(clamped);
  }

  /** Flujo real tras pagar en Pollar: convertir COP a USDC y registrar la donación en Truway. */
  async function startDonationWithCop(from: Wallet, amountCop: string): Promise<void> {
    if (!destAmount) return;
    btn.disabled = true;
    const donation: Charge = { ...charge, amount: destAmount };
    const steps = ["Convirtiendo tus pesos digitales a dólares digitales", "Registrando tu donación en Truway", "Confirmado"];
    const show = (step: string) => renderSteps(status, steps, steps.indexOf(step));
    try {
      show("Convirtiendo tus pesos digitales a dólares digitales");
      const converted = await convertCopToUsdc(from, amountCop);
      // Se registran los dólares que valen esos pesos con la TRM, no lo que dio el mercado de prueba.
      donation.amount = usdcToRegister(converted.cop, converted.usdc, rate);
      show("Registrando tu donación en Truway");
      const reg = await fundDonation(from, donation.treasury!, donation.campaign ?? donation.memo, donation.amount);
      renderSteps(status, steps, steps.length);
      picker.stop();
      celebrate();
      // El monto que la persona donó de verdad es el COP realmente recibido de Pollar (ya con la
      // comisión descontada), no el pedido original: ese es el que mostramos y guardamos.
      const copReal = `$${String(Math.round(Number(converted.cop))).replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
      saveDonation({
        hash: reg.hash,
        label: copReal,
        foundation: charge.merchant,
        cause: charge.title,
        at: new Date().toISOString(),
        panel: panelHref(donation, donation.treasury!),
      });
      const after = goalBar();
      after.update(goalProgress(reg.total - toStroops(donation.amount), rate, charge.goal));
      window.setTimeout(() => after.update(goalProgress(reg.total, rate, charge.goal)), 300);
      showSuccess(
        root,
        successMark(),
        h("h1", {}, `¡Gracias por donar ${copReal}!`),
        h("p", {}, `Pagaste ${copReal} en la pasarela Pollar. Tu donación quedó registrada en Truway por ${formatStroops(toStroops(donation.amount))} dólares digitales.`),
        h("div", { class: "card", style: "text-align:left" }, after.el),
        h("div", { class: "success-actions" },
          action("btn-dark", `#/recibo/${reg.hash}`, "Ver mi comprobante"),
          action("btn-ghost", panelHref(donation, donation.treasury!), "Ver todas las donaciones de la campaña"),
          action("btn-soft", NETWORK.explorerTx(reg.hash), "Ver el registro público en Stellar", true)),
      );
    } catch (e) {
      showFailure(e);
    }
  }

  async function startDonation(): Promise<void> {
    if (!destAmount || !current) return;
    btn.disabled = true;
    const donation: Charge = { ...charge, amount: destAmount };
    const chosen = current;
    if (charge.treasury) return donateToTruway(donation, chosen);
    const steps = [...payerSteps(), "Preparando tu donación", "Enviando a la red Stellar", "Confirmado"];
    const show = (step: string) => renderSteps(status, steps, steps.indexOf(step));
    try {
      const from = await readyPayer(show);
      show("Preparando tu donación");
      const fresh = (await quote(chosen.send, donation.asset, donation.amount)) ?? chosen;
      show("Enviando a la red Stellar");
      const paid = await pay(donation, fresh, from);
      renderSteps(status, steps, steps.length);
      picker.stop();
      celebrate();
      showSuccess(
        root,
        successMark(),
        h("h1", {}, `¡Gracias por donar ${label}!`),
        h("p", {}, `${charge.merchant} recibió ${formatStroops(toStroops(donation.amount))} dólares digitales en su cuenta.`),
        h("p", { class: "muted" }, `La red lo confirmó en ${seconds(paid.elapsedMs)} s · costo de la red: 0,00001 XLM`),
        h("div", { class: "success-actions" }, action("btn-soft", NETWORK.explorerTx(paid.hash), "Ver el comprobante público en Stellar", true)),
      );
    } catch (e) {
      showFailure(e);
    }
  }

  /**
   * Donación registrada en Truway: si se dona en lumens, primero se convierten a dólares
   * digitales en la cuenta de quien dona; luego `fund()` los deposita en la tesorería de la
   * fundación y el contrato emite el evento público `project_funded`.
   */
  async function donateToTruway(donation: Charge, chosen: Quote): Promise<void> {
    const converts = chosen.send !== "USDC";
    const steps = [
      ...payerSteps(),
      ...(converts ? ["Convirtiendo tus lumens a dólares digitales"] : []),
      "Registrando tu donación en Truway",
      "Confirmado",
    ];
    const show = (step: string) => renderSteps(status, steps, steps.indexOf(step));
    try {
      const from = await readyPayer(show);
      if (converts) {
        show("Convirtiendo tus lumens a dólares digitales");
        const fresh = (await quote(chosen.send, "USDC", donation.amount)) ?? chosen;
        await convertToUsdc(fresh, from, donation.amount, donation.memo);
      }
      show("Registrando tu donación en Truway");
      const reg = await fundDonation(from, donation.treasury!, donation.campaign ?? donation.memo, donation.amount);
      renderSteps(status, steps, steps.length);
      picker.stop();
      celebrate();
      saveDonation({
        hash: reg.hash,
        label,
        foundation: charge.merchant,
        cause: charge.title,
        at: new Date().toISOString(),
        panel: panelHref(donation, donation.treasury!),
      });
      // La barra arranca en lo que había y avanza con esta donación.
      const after = goalBar();
      after.update(goalProgress(reg.total - toStroops(donation.amount), rate, charge.goal));
      window.setTimeout(() => after.update(goalProgress(reg.total, rate, charge.goal)), 300);
      showSuccess(
        root,
        successMark(),
        h("h1", {}, `¡Gracias por donar ${label}!`),
        h("p", {}, `Tu donación quedó registrada en Truway: ${formatStroops(toStroops(donation.amount))} dólares digitales para ${charge.merchant}.`),
        h("div", { class: "card", style: "text-align:left" }, after.el),
        h("p", { class: "muted" }, `Confirmado por la red en ${seconds(reg.elapsedMs)} s`),
        h("div", { class: "success-actions" },
          action("btn-dark", `#/recibo/${reg.hash}`, "Ver mi comprobante"),
          action("btn-ghost", panelHref(donation, donation.treasury!), "Ver todas las donaciones de la campaña"),
          action("btn-soft", NETWORK.explorerTx(reg.hash), "Ver el registro público en Stellar", true)),
      );
    } catch (e) {
      showFailure(e);
    }
  }

  mount(
    root,
    back(),
    h("div", { class: "merchant" },
      h("div", { class: "avatar" }, charge.merchant.slice(0, 1).toUpperCase()),
      h("div", {}, h("strong", {}, charge.merchant), h("div", { class: "declared" }, "nombre declarado por la fundación"))),
    h("h1", { class: "donar-title" }, charge.title || "Donación"),
    progress ? h("div", { class: "card" }, progress.el) : null,
    charge.treasury ? h("a", { class: "btn btn-soft", href: panelHref(charge, charge.treasury) }, "Ver cómo van las donaciones") : null,
    amountEl,
    charge.treasury ? null : picker.el,
    charge.treasury ? null : route.el,
    btn,
    status,
  );
  refreshButton();
  return root;
}
