import type { Wallet } from "../wallet/types";
import { h } from "./dom";

/**
 * Pantalla intermedia: en vez de un formulario de tarjeta falso, abre el sandbox de Pollar para que la
 * persona haga el pago en pesos de prueba y nosotros recibimos COP en la cuenta. El contrato sigue
 * recibiendo USDC: la conversión COP → USDC pasa después, al confirmar la donación.
 */
export interface PollarStepOptions {
  amountCop: string;
  merchant: string;
  startDeposit(wallet: Pick<Wallet, "publicKey" | "sign">, amount: string): Promise<{ url: string; id: string }>;
  waitForCop(publicKey: string, starting: string): Promise<string>;
  /** Cuenta del donante: se recibe tarde porque se crea mientras se decide el monto. */
  wallet?: Pick<Wallet, "publicKey" | "sign">;
  onPaid(amountCop: string): void;
  onBack(): void;
}

const formatPesos = (amount: string): string => {
  const int = String(Math.round(Number(amount))).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return int;
};

export interface PollarStepHandle extends HTMLElement {
  setWallet(wallet: Pick<Wallet, "publicKey" | "sign">): void;
}

export function pollarStep(options: PollarStepOptions): PollarStepHandle {
  let wallet = options.wallet;
  const waitingInitial = wallet ? "Pulsa «Abrir pasarela» y paga en la ventana que se abre." : "Creando tu cuenta de prueba…";
  const status = h("p", { class: "muted pollar-status" }, waitingInitial);
  const error = h("p", { class: "auth-error", role: "alert" }, "");
  const open = h("button", { class: "btn btn-dark pay-button", type: "button" }, `Abrir pasarela · ${formatPesos(options.amountCop)} COP`);
  if (!wallet) open.disabled = true;
  const back = h("button", { class: "back-link", type: "button" }, "← Cambiar monto");
  let busy = false;

  const run = async (): Promise<void> => {
    if (busy) return;
    busy = true;
    open.disabled = true;
    error.textContent = "";
    status.textContent = "Abriendo pasarela…";
    // Se abre la pestaña ya, dentro del clic: si se espera al fetch primero, el navegador del
    // celular deja de verlo como un gesto directo de la persona y bloquea la ventana.
    const tab = window.open("", "pollar-pago");
    try {
      if (!wallet) throw new Error("Tu cuenta de prueba aún se está creando. Inténtalo en un momento.");
      const starting = "0";
      const deposit = await options.startDeposit(wallet, options.amountCop);
      status.textContent = "Esperando tu pago en Pollar…";
      if (tab) tab.location.href = deposit.url;
      else window.open(deposit.url, "pollar-pago");
      const arrived = await options.waitForCop(wallet.publicKey, starting);
      status.textContent = `Te llegaron ${formatPesos(arrived)} COP a tu cuenta. Convirtiendo a dólares digitales…`;
      options.onPaid(options.amountCop);
    } catch (e) {
      tab?.close();
      error.textContent = e instanceof Error ? e.message : "No pudimos abrir la pasarela.";
      status.textContent = "";
      open.disabled = false;
    } finally {
      busy = false;
    }
  };

  open.addEventListener("click", () => void run());
  back.addEventListener("click", () => {
    if (!busy) options.onBack();
  });

  const el = h("div", { class: "pollar-step" },
    back,
    h("p", { class: "muted" }, "Donas a"),
    h("h1", { class: "donar-title" }, options.merchant),
    h("div", { class: "card pollar-card" },
      h("div", { class: "pollar-badge" }, "Pollar · sandbox"),
      h("p", {}, h("strong", {}, `${formatPesos(options.amountCop)} COP`), " — pasarela real en modo sandbox. Solo testnet, no se mueve dinero real."),
      h("p", { class: "muted" }, "Confirma el pago en la ventana que se abre. En unos segundos verás el COP en tu cuenta.")),
    status,
    error,
    open) as unknown as PollarStepHandle;
  el.setWallet = (w): void => {
    wallet = w;
    if (!busy) {
      open.disabled = false;
      if (status.textContent === "Creando tu cuenta de prueba…") {
        status.textContent = "Pulsa «Abrir pasarela» y paga en la ventana que se abre.";
      }
    }
  };
  return el;
}
