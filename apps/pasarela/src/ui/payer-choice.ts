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
 * "¿Cómo pagas?": dos tarjetas para elegir con qué cuenta se dona. La cuenta de prueba se crea sola
 * al donar (un clic, sin instalar nada); "Mi billetera" conecta Freighter y la persona firma el pago.
 */
export function payerChoice(options: PayerChoiceOptions): PayerChoice {
  let selected: PayerKind = "demo";
  let connected: Wallet | null = null;
  let connecting = false;

  const card = (title: string) => {
    const sub = h("span", { class: "option-sub" }, "");
    const button = h("button", { class: "option", type: "button", "aria-pressed": "false" },
      h("span", { class: "option-check", "aria-hidden": "true" }, "✓"),
      h("strong", {}, title),
      sub);
    return { button, sub };
  };
  const demo = card("Cuenta de prueba");
  const wallet = card("Mi billetera");

  const render = () => {
    const key = options.demoKey();
    demo.sub.textContent = key ? `Tu cuenta guardada · ${short(key)}` : "Se crea sola, sin instalar nada";
    wallet.sub.textContent = connecting ? "Conectando…" : connected ? `Freighter conectada · ${short(connected.publicKey)}` : "Freighter · tú firmas el pago";
    demo.button.setAttribute("aria-pressed", String(selected === "demo"));
    wallet.button.setAttribute("aria-pressed", String(selected === "freighter"));
  };

  demo.button.addEventListener("click", () => {
    selected = "demo";
    render();
    options.onChange("demo", null);
  });

  wallet.button.addEventListener("click", async () => {
    if (connecting) return;
    if (connected) {
      selected = "freighter";
      render();
      options.onChange("freighter", connected);
      return;
    }
    connecting = true;
    render();
    try {
      connected = await options.connect();
      selected = "freighter";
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
  return {
    el: h("section", { class: "picker payer" },
      h("h2", {}, "¿Cómo pagas?"),
      h("div", { class: "options", role: "group", "aria-label": "Cómo pagas" }, demo.button, wallet.button)),
    refresh: render,
  };
}
