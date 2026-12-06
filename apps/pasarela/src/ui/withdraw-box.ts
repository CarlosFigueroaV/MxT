import { STROOPS_PER_UNIT, formatStroops, mulDiv, roundPesos, toStroops } from "../lib/amounts";
import { NETWORK } from "../lib/network";
import { h } from "./dom";

export interface WithdrawBoxOptions {
  /** Cotización del día (pesos por dólar) para mostrar lo disponible en pesos. */
  rate: string;
  /** false si la campaña cayó en la tesorería compartida de demostración: de ahí no se retira. */
  withdrawable: boolean;
  /** Hace el retiro y va contando sus pasos. Lanza un error con un mensaje para personas. */
  run(onStep: (label: string) => void): Promise<{ hash: string; amount: bigint }>;
  /** Se llama al terminar un retiro, para que la pantalla vuelva a leer los saldos. */
  onDone?(): void;
}

/**
 * Retirar lo recaudado de una campaña: lo disponible, el botón, cómo va el retiro y su comprobante.
 * Retira todo lo disponible. No habla con la red: eso lo hace `run`, así se prueba sin conexión.
 */
export function withdrawBox(options: WithdrawBoxOptions): { el: HTMLElement; setBalance(balance: bigint): void } {
  const pesos = (stroops: bigint) => `$${formatStroops(roundPesos(mulDiv(stroops, toStroops(options.rate), STROOPS_PER_UNIT)), 0)}`;
  const line = h("p", { class: "muted", role: "status" }, "Leyendo lo disponible para retirar…");
  const error = h("p", { class: "auth-error", role: "alert" }, "");
  const receipt = h("p", { class: "muted", hidden: true });
  const note = h("p", { class: "muted withdraw-note" },
    "El dinero llega a tu cuenta como dólares digitales. Pasarlos a pesos reales lo hará Abroad Finance; en esta demostración esa parte todavía no está conectada.");
  const go = h("button", { class: "btn btn-soft", type: "button", disabled: true }, "Retirar");
  const el = h("div", { class: "withdraw" }, line, error, receipt, go, note);
  let balance: bigint | null = null;
  let busy = false;
  /** Lo último que se retiró, para que no desaparezca cuando la pantalla vuelve a leer el saldo. */
  let withdrawnText = "";

  if (!options.withdrawable) {
    el.replaceChildren(h("p", { class: "muted" }, "Esta campaña recibió donaciones en la tesorería de demostración, que es compartida: de ahí no se puede retirar. Las campañas nuevas usan la tesorería propia de tu fundación."));
  }

  const refresh = () => {
    if (!options.withdrawable || balance === null) return;
    const hasFunds = balance > 0n;
    const available = hasFunds ? `Disponible para retirar: ${pesos(balance)} (${formatStroops(balance, 2)} dólares digitales)` : "Todavía no hay nada para retirar.";
    line.textContent = withdrawnText ? (hasFunds ? `${withdrawnText} ${available}` : withdrawnText) : available;
    go.textContent = hasFunds ? `Retirar ${pesos(balance)}` : "Retirar";
    go.disabled = busy || !hasFunds;
  };

  go.addEventListener("click", async () => {
    if (balance === null || balance <= 0n || busy) return;
    busy = true;
    go.disabled = true;
    error.textContent = "";
    receipt.hidden = true;
    try {
      const done = await options.run((label) => (line.textContent = label));
      withdrawnText = `Retiraste ${pesos(done.amount)} a tu cuenta.`;
      line.textContent = withdrawnText;
      receipt.replaceChildren(h("a", { href: NETWORK.explorerTx(done.hash), target: "_blank", rel: "noopener noreferrer" }, "Ver el comprobante en Stellar Expert"));
      receipt.hidden = false;
      balance = 0n;
      busy = false;
      go.textContent = "Retirar";
      go.disabled = true;
      options.onDone?.();
    } catch (e) {
      busy = false;
      error.textContent = e instanceof Error ? e.message : "No pudimos hacer el retiro. Inténtalo de nuevo.";
      refresh();
    }
  });

  return {
    el,
    setBalance(next) {
      if (busy) return;
      balance = next;
      refresh();
    },
  };
}
