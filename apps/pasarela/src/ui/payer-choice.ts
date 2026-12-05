import type { Wallet } from "../wallet/types";
import { h } from "./dom";

export type PayerKind = "demo" | "freighter";

interface PayerChoiceOptions {
  /** Conecta la billetera de la persona (Freighter). Rechaza con un mensaje en español si no se puede. */
  connect(): Promise<Wallet>;
  /** Llave pública de la cuenta de prueba guardada en este navegador, si ya hay una. */
  demoKey(): string | null;
  /** La persona cambió de forma de pagar. Con la billetera llega ya conectada; con la cuenta de prueba, null. */
  onChange(kind: PayerKind, wallet: Wallet | null): void;
  onError(message: string): void;
}

export interface PayerChoice {
  el: HTMLElement;
  /** Vuelve a leer la cuenta de prueba (se acaba de crear o de olvidar). */
  refresh(): void;
}

const short = (key: string) => `${key.slice(0, 4)}…${key.slice(-4)}`;

/**
 * "¿Tienes billetera?": quien no sabe qué es una billetera no hace nada, porque la cuenta de prueba se
 * crea sola al donar. Quien sí tiene una (Freighter) la conecta con un botón y el pago sale de ella.
 */
export function payerChoice(options: PayerChoiceOptions): PayerChoice {
  let kind: PayerKind = "demo";
  let connected: Wallet | null = null;
  let connecting = false;

  const title = h("strong", {}, "");
  const detail = h("span", { class: "payer-detail" }, "");
  const action = h("button", { class: "btn btn-ghost payer-action", type: "button" }, "");
  // El texto se anuncia al cambiar ("Pagas con tu billetera"), sin mover el foco del botón.
  const el = h("section", { class: "payer card" }, h("div", { class: "payer-text", "aria-live": "polite" }, title, detail), action);

  const render = () => {
    const key = options.demoKey();
    if (kind === "freighter" && connected) {
      title.textContent = "Pagas con tu billetera";
      detail.textContent = `Freighter · ${short(connected.publicKey)}. Tú firmas el pago.`;
      action.textContent = "Usar cuenta de prueba";
    } else {
      title.textContent = "¿Tienes billetera?";
      detail.textContent = key
        ? `Si no, usaremos tu cuenta de prueba guardada · ${short(key)}.`
        : "Si no, no pasa nada: creamos una cuenta de prueba por ti al donar.";
      action.textContent = connecting ? "Conectando…" : "Sí, conectar mi billetera";
    }
    // aria-disabled y no disabled: un botón desactivado suelta el foco y quien usa teclado
    // quedaría al comienzo de la página mientras Freighter responde. El clic ya se ignora.
    action.setAttribute("aria-disabled", String(connecting));
  };

  action.addEventListener("click", async () => {
    if (connecting) return;
    if (kind === "freighter") {
      kind = "demo";
      render();
      options.onChange("demo", null);
      return;
    }
    if (connected) {
      kind = "freighter";
      render();
      options.onChange("freighter", connected);
      return;
    }
    connecting = true;
    render();
    try {
      connected = await options.connect();
      kind = "freighter";
      connecting = false;
      render();
      options.onChange("freighter", connected);
    } catch (e) {
      connecting = false;
      render();
      options.onError(e instanceof Error ? e.message : "No pudimos conectar tu billetera. Usa la cuenta de prueba.");
    }
  });

  render();
  return { el, refresh: render };
}
