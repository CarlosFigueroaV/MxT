import { formatStroops, pesosToUsdc, toStroops } from "../lib/amounts";
import { POLLAR_FEE } from "../lib/costs";
import type { Wallet } from "../wallet/types";
import { h } from "./dom";

/**
 * Pantalla intermedia: en vez de un formulario de tarjeta falso, abre el sandbox de Pollar para que la
 * persona haga el pago en pesos de prueba y nosotros recibimos COP en la cuenta. El contrato sigue
 * recibiendo USDC: la conversión COP → USDC pasa después, al confirmar la donación.
 */
export interface PollarStepOptions {
  amountCop: string;
  /** Lo que pidió la persona; si es mayor a `amountCop`, se muestra un aviso explicando el tope. */
  requestedCop?: string;
  merchant: string;
  /** Tasa del día (pesos por dólar), para decir cuántos dólares recibe la fundación. */
  copPerUsd?: string;
  startDeposit(wallet: Pick<Wallet, "publicKey" | "sign">, amount: string): Promise<{ url: string; id: string; token?: string }>;
  waitForCop(publicKey: string, starting: string, extras?: { depositId?: string; token?: string }): Promise<string>;
  /** Cuenta del donante: se recibe tarde porque se crea mientras se decide el monto. */
  wallet?: Pick<Wallet, "publicKey" | "sign">;
  onPaid(amountCop: string): void;
  onBack(): void;
  /**
   * Si Pollar rechazó el depósito (p. ej. tope diario del sandbox superado), ofrece una cuenta de
   * prueba nueva en vez de dejar a la persona atascada con una cuenta que ya agotó su límite.
   */
  onNeedFreshWallet?(): Promise<Pick<Wallet, "publicKey" | "sign">>;
}

const formatPesos = (amount: string): string => {
  const int = String(Math.round(Number(amount))).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return int;
};

export interface PollarStepHandle extends HTMLElement {
  setWallet(wallet: Pick<Wallet, "publicKey" | "sign">): void;
}

const READY = "Pulsa «Abrir pasarela» y paga en la ventana que se abre.";
const PREPARING = "Preparando tu pago en Pollar…";

/**
 * En el celular, al abrir Pollar la pasarela queda en segundo plano y el navegador corta sus
 * peticiones. Por eso el depósito se prepara con la página visible (en cuanto hay cuenta), y el
 * botón solo abre una URL ya lista: así además cuenta como gesto directo y no se bloquea.
 */
export function pollarStep(options: PollarStepOptions): PollarStepHandle {
  let wallet = options.wallet;
  let deposit: { url: string; id: string; token?: string } | null = null;
  let preparing = false;
  let waiting = false;
  const status = h("p", { class: "muted pollar-status" }, "Creando tu cuenta de prueba…");
  const error = h("p", { class: "auth-error", role: "alert" }, "");
  const open = h("button", { class: "btn btn-dark pay-button", type: "button", disabled: true }, `Abrir pasarela · ${formatPesos(options.amountCop)} COP`);
  const back = h("button", { class: "back-link", type: "button" }, "← Cambiar monto");
  const retryFresh = h("button", { class: "btn btn-ghost", type: "button", hidden: true }, "Probar con una cuenta de prueba nueva");

  const fail = (e: unknown, fallback: string, offerFresh = false): void => {
    error.textContent = e instanceof Error ? e.message : fallback;
    status.textContent = "";
    open.disabled = false;
    retryFresh.hidden = !offerFresh || !options.onNeedFreshWallet;
  };

  const prepare = async (): Promise<void> => {
    if (!wallet || preparing || deposit) return;
    preparing = true;
    open.disabled = true;
    error.textContent = "";
    status.textContent = PREPARING;
    try {
      deposit = await options.startDeposit(wallet, options.amountCop);
      status.textContent = READY;
      open.disabled = false;
    } catch (e) {
      fail(e, "No pudimos preparar la pasarela.");
    } finally {
      preparing = false;
    }
  };

  const waitForPayment = async (publicKey: string): Promise<void> => {
    if (waiting) return;
    waiting = true;
    error.textContent = "";
    status.textContent = "Esperando tu pago en Pollar… Cuando termines, vuelve a esta pestaña.";
    try {
      const arrived = await options.waitForCop(publicKey, "0", deposit ? { depositId: deposit.id, token: deposit.token } : undefined);
      status.textContent = `Te llegaron ${formatPesos(arrived)} COP a tu cuenta. Convirtiendo a dólares digitales…`;
      open.disabled = true;
      options.onPaid(options.amountCop);
    } catch (e) {
      // El rechazo del ancla (tope diario, etc.) no se arregla reintentando con la misma cuenta.
      fail(e, "No pudimos confirmar tu pago.", true);
    } finally {
      waiting = false;
    }
  };

  open.addEventListener("click", () => {
    if (!deposit || !wallet) {
      void prepare();
      return;
    }
    window.open(deposit.url, "_blank", "noopener");
    void waitForPayment(wallet.publicKey);
  });
  back.addEventListener("click", () => {
    if (!waiting) options.onBack();
  });
  retryFresh.addEventListener("click", () => {
    if (!options.onNeedFreshWallet) return;
    retryFresh.hidden = true;
    error.textContent = "";
    status.textContent = "Creando tu cuenta de prueba…";
    deposit = null;
    void options.onNeedFreshWallet().then((w) => {
      wallet = w;
      void prepare();
    }).catch((e) => fail(e, "No pudimos crear una cuenta de prueba nueva."));
  });

  // Si lo pedido supera el tope del sandbox, se lo decimos en claro para que no espere donar más.
  const requestedN = Number(options.requestedCop ?? options.amountCop);
  const amountN = Number(options.amountCop);
  const topeAviso = requestedN > amountN
    ? h("p", { class: "muted pollar-aviso" }, `Pediste donar ${formatPesos(String(requestedN))} COP, pero el sandbox de Pollar solo procesa hasta ${formatPesos(String(amountN))} COP por pago. Vas a donar ${formatPesos(String(amountN))} COP.`)
    : null;
  // Antes de pagar, en claro: cuánto cobra Pollar y cuánto le llega a la fundación.
  const fee = Math.round(amountN * (POLLAR_FEE.pct / 100)) + POLLAR_FEE.fixedCop;
  const arrives = String(amountN - fee);
  const usd = options.copPerUsd ? formatStroops(pesosToUsdc(toStroops(arrives), options.copPerUsd), 2) : null;
  const breakdown = h("p", { class: "pollar-breakdown" },
    `Pagas $${formatPesos(String(amountN))}. Pollar cobra $${formatPesos(String(fee))} de comisión, así que a la fundación le llegan $${formatPesos(arrives)}`,
    usd ? ` (US$${usd} con la tasa de hoy).` : ".");
  const el = h("div", { class: "pollar-step" },
    back,
    h("p", { class: "muted" }, "Donas a"),
    h("h1", { class: "donar-title" }, options.merchant),
    h("div", { class: "card pollar-card" },
      h("div", { class: "pollar-badge" }, "Pollar · sandbox"),
      h("p", {}, h("strong", {}, `${formatPesos(options.amountCop)} COP`), " — pasarela real en modo sandbox. Solo testnet, no se mueve dinero real."),
      topeAviso,
      breakdown,
      h("p", { class: "muted" }, "Confirma el pago en la ventana que se abre. En unos segundos verás el COP en tu cuenta."),
      h("p", { class: "muted pollar-aviso" }, "El sandbox de Pollar permite hasta $80.000 COP por día en cada cuenta de prueba (unas 4 donaciones). Si Pollar te avisa que superaste ese tope, cierra su ventana y vuelve aquí: te ofreceremos una cuenta de prueba nueva.")),
    status,
    error,
    open,
    retryFresh) as unknown as PollarStepHandle;
  el.setWallet = (w): void => {
    wallet = w;
    void prepare();
  };
  void prepare();
  return el;
}
