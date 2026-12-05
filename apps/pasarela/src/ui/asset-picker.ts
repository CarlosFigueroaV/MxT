import { formatStroops, toStroops } from "../lib/amounts";
import { ASSETS, type AssetId } from "../lib/network";
import { quote, type Quote } from "../lib/quotes";
import { h } from "./dom";

const REFRESH_S = 15;
const OPTIONS: AssetId[] = ["USDC", "XLM"];

export interface AssetPicker {
  el: HTMLElement;
  /** Nuevo monto que debe recibir la fundación (formato Stellar), o null si no hay monto. */
  setAmount(destAmount: string | null): void;
  /** Deja de cotizar (al salir de la pantalla o al confirmar). */
  stop(): void;
}

/**
 * "¿Con qué donas?": dos tarjetas (dólares digitales / lumens) con lo que costaría cada una. La
 * cotización se renueva sola cada 15 s, sin mostrar contador. Avisa la cotización elegida.
 */
export function assetPicker(dest: AssetId, onQuote: (q: Quote | null) => void): AssetPicker {
  let amount: string | null = null;
  let selected: AssetId = dest;
  let quotes: Partial<Record<AssetId, Quote | null>> = {};
  let left = REFRESH_S;
  let request = 0;
  // Las tarjetas se crean una sola vez y luego solo se actualizan: si se reemplazaran, quien usa
  // teclado perdería el foco cada vez que el precio se renueva (cada 15 s) o al elegir.
  const options = OPTIONS.map((id) => {
    const info = ASSETS[id];
    const cost = h("div", { class: "asset-cost" }, "—");
    const card = h("button", { class: "asset-card", type: "button", "aria-pressed": "false" },
      h("span", { class: "option-check", "aria-hidden": "true" }, "✓"),
      h("span", { class: "asset-dot", style: `background:${info.color}`, "aria-hidden": "true" }, id === "USDC" ? "$" : "✦"),
      h("strong", {}, info.name),
      h("div", { class: "muted" }, info.hint),
      cost);
    card.addEventListener("click", () => {
      selected = id;
      draw();
      onQuote(quotes[id] ?? null);
    });
    return { id, card, cost };
  });
  const cards = h("div", { class: "pay-with" }, ...options.map((o) => o.card));

  const draw = () => {
    for (const { id, card, cost } of options) {
      const q = quotes[id];
      cost.textContent = !amount ? "—" : q === undefined ? "Calculando…" : q === null ? "Sin conversión disponible" : `${formatStroops(toStroops(q.sendAmount))} ${ASSETS[id].code}`;
      card.setAttribute("aria-pressed", String(selected === id));
      card.disabled = q === null;
    }
  };

  const refresh = async () => {
    const mine = ++request;
    left = REFRESH_S;
    if (!amount) {
      quotes = {};
      draw();
      onQuote(null);
      return;
    }
    const target = amount;
    const results = await Promise.all(OPTIONS.map((id) => quote(id, dest, target).catch(() => null)));
    if (mine !== request) return;
    quotes = { USDC: results[0], XLM: results[1] };
    if (quotes[selected] === null) selected = OPTIONS.find((id) => quotes[id]) ?? selected;
    draw();
    onQuote(quotes[selected] ?? null);
  };

  const timer = window.setInterval(() => {
    left -= 1;
    if (left <= 0) void refresh();
  }, 1000);

  draw();
  return {
    el: h("section", { class: "picker" },
      h("h2", {}, "¿Con qué donas?"),
      h("p", { class: "muted" }, "Si donas en lumens, Stellar los convierte solo: la fundación recibe dólares digitales."),
      cards),
    setAmount(next) {
      amount = next;
      quotes = {};
      void refresh();
    },
    stop() {
      window.clearInterval(timer);
      request++;
    },
  };
}
