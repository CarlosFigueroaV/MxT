import { STROOPS_PER_UNIT, formatStroops, mulDiv, roundPesos, toStroops } from "../lib/amounts";
import { savedDonations } from "../lib/my-donations";
import { FALLBACK_RATE, copPerUsd, describeRate } from "../lib/rates";
import { campaignDonations, campaignTotal, type Donation } from "../lib/truway";
import { goalProgress } from "../lib/goal";
import { olderDonations } from "../lib/history";
import { costComparison } from "./cost-comparison";
import { h } from "./dom";
import { donationCharts } from "./donation-charts";
import { goalBar } from "./goal-bar";
import { timeAgo } from "./time-ago";

const REFRESH_MS = 6000;
const short = (id: string) => `${id.slice(0, 4)}…${id.slice(-4)}`;

/**
 * Total donado (en pesos primero), número de donaciones y lista en vivo de la campaña, leídos
 * de Truway: el total sale de `funds()` y la lista de los eventos `project_funded`. Se renueva
 * cada 6 s y deja de consultar cuando el elemento sale de la pantalla. Con `charts` agrega
 * indicadores y gráficas (el panel público); sin ellas queda compacto, para el paso de compartir.
 */
export function campaignLive(treasury: string, campaign: string, goal?: string, options: { charts?: boolean } = {}): HTMLElement {
  let rate = FALLBACK_RATE;
  let total = 0n;
  let since: number | undefined;
  const seen = new Map<string, Donation>();
  const totalEl = h("div", { class: "amount", "aria-live": "polite" }, "…");
  const usdEl = h("p", { class: "muted" }, "Leyendo el registro en Truway…");
  const countEl = h("span", { class: "count-pill" }, "0 donaciones");
  // Con qué tasa salen los pesos: arranca con texto para que la tarjeta no salte al llegar la tasa.
  const rateEl = h("p", { class: "muted rate-line" }, "Consultando la tasa de hoy…");
  const bar = goalBar();
  const charts = options.charts ? donationCharts() : null;
  const list = h("ol", { class: "feed", "aria-live": "polite", "aria-label": "Donaciones recientes" });
  const older = h("p", { class: "muted feed-older", hidden: true });
  const el = h("section", { class: "campaign-live" },
    h("div", { class: "card total-card" }, h("p", { class: "muted" }, "Total donado"), totalEl, bar.el, usdEl, countEl, rateEl),
    options.charts ? costComparison() : null,
    charts?.el,
    h("h2", {}, "Donaciones en vivo"),
    list,
    older);

  const pesos = (usdc: bigint) => `$${formatStroops(roundPesos(mulDiv(usdc, toStroops(rate), STROOPS_PER_UNIT)), 0)}`;

  const draw = (fresh: Set<string>) => {
    totalEl.textContent = pesos(total);
    bar.update(goalProgress(total, rate, goal));
    usdEl.textContent = `≈ ${formatStroops(total)} dólares digitales, guardados en la tesorería Truway de la fundación`;
    countEl.textContent = seen.size === 1 ? "1 donación" : `${seen.size} donaciones`;
    // El total sale del contrato y está completo; la lista, de los eventos, que el RPC guarda unos
    // 7 días. Si el contrato tiene más de lo listado, se dice en vez de esconderlo (T42).
    const before = olderDonations(total, [...seen.values()]);
    older.hidden = before === 0n;
    older.textContent = `Además, ${pesos(before)} en donaciones de hace más de 7 días. El total de arriba las incluye: sale del contrato, que guarda todo.`;
    if (before > 0n) countEl.textContent += " en los últimos 7 días";
    charts?.update([...seen.values()], rate);
    const items = [...seen.values()].sort((a, b) => b.at.localeCompare(a.at));
    if (items.length === 0) {
      list.replaceChildren(h("li", { class: "feed-empty muted" }, "Todavía no hay donaciones. ¡Comparte el enlace!"));
      return;
    }
    // El contrato solo guarda USDC; recalcular pesos con la tasa de HOY puede dar un monto muy
    // distinto al que esa persona realmente pagó (por ejemplo, vía Pollar con su propia tasa de
    // testnet). Si la donación se hizo desde este navegador, usamos el monto real guardado; si no,
    // mostramos el USDC (lo verificable en cadena) como dato principal, sin inventar un peso falso.
    const mine = new Map(savedDonations().map((d) => [d.hash, d.label]));
    list.replaceChildren(
      ...items.map((d) => {
        const label = mine.get(d.txHash);
        const titulo = label ? `Alguien donó ${label}` : `Alguien donó ${formatStroops(d.amount)} dólares digitales`;
        return h("li", { class: `feed-item${fresh.has(d.txHash) ? " new" : ""}` },
          h("span", { class: "feed-dot", "aria-hidden": "true" }, "♥"),
          h("div", {},
            h("strong", {}, titulo),
            h("div", { class: "muted" }, `${formatStroops(d.amount)} USDC · ${short(d.from)} · ${timeAgo(d.at)}`)),
          h("a", { href: `#/recibo/${d.txHash}`, "aria-label": "Ver el comprobante de esta donación" }, "Ver"));
      }),
    );
  };

  const refresh = async () => {
    try {
      const [t, page] = await Promise.all([campaignTotal(treasury, campaign), campaignDonations(treasury, campaign, since)]);
      const fresh = new Set<string>();
      for (const d of page.donations) {
        if (!seen.has(d.txHash)) {
          if (since !== undefined) fresh.add(d.txHash);
          seen.set(d.txHash, d);
        }
      }
      total = t;
      since = page.latestLedger;
      draw(fresh);
    } catch {
      usdEl.textContent = "No pudimos leer el registro ahora; reintentamos en unos segundos.";
    }
  };

  void copPerUsd().then((r) => {
    rate = r.copPerUsd;
    rateEl.textContent = describeRate(r);
    draw(new Set());
  });
  void refresh();
  const timer = window.setInterval(() => {
    if (!el.isConnected) return window.clearInterval(timer);
    void refresh();
  }, REFRESH_MS);
  return el;
}
