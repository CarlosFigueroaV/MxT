import { STROOPS_PER_UNIT, formatStroops, mulDiv, roundPesos, toStroops } from "../lib/amounts";
import { donationStats } from "../lib/donation-stats";
import type { Donation } from "../lib/truway";
import { h } from "./dom";
import { donationCharts } from "./donation-charts";
import { timeAgo } from "./time-ago";

/** Una donación con el nombre de la campaña a la que llegó. */
export interface OverviewDonation extends Donation {
  campaign: string;
}

export interface OverviewState {
  campaigns: number;
  /** Total recaudado en todas las campañas, en dólares digitales (stroops). */
  totalUsdc: bigint;
  donations: readonly OverviewDonation[];
  rate: string;
}

export interface FoundationOverview {
  /** Los cuatro indicadores de arriba. */
  kpis: HTMLElement;
  /** Gráficas de actividad. */
  charts: HTMLElement;
  /** Las últimas donaciones de todas las campañas. */
  recent: HTMLElement;
  update(state: OverviewState): void;
}

const RECENT_MAX = 8;
const short = (id: string) => `${id.slice(0, 4)}…${id.slice(-4)}`;
const pesos = (usdc: bigint, rate: string) => `$${formatStroops(roundPesos(mulDiv(usdc, toStroops(rate), STROOPS_PER_UNIT)), 0)}`;

function tile(label: string): { el: HTMLElement; value: HTMLElement } {
  const value = h("span", { class: "kpi-value" }, "");
  return { el: h("div", { class: "kpi" }, h("span", { class: "kpi-label" }, label), value), value };
}

/**
 * El resumen de "Mi fundación": indicadores, gráficas y donaciones recientes de todas las campañas.
 * Existe completo desde el primer momento, en cero y explicado, y se llena a medida que llegan datos.
 */
export function foundationOverview(): FoundationOverview {
  const raised = tile("Recaudado");
  const campaigns = tile("Campañas");
  const donationsTile = tile("Donaciones");
  const donors = tile("Donantes");
  const kpis = h("div", { class: "kpis kpis-4" }, raised.el, campaigns.el, donationsTile.el, donors.el);
  const charts = donationCharts({ whenEmpty: "charts" });
  const feed = h("ol", { class: "feed", "aria-label": "Donaciones recientes" });
  const recent = h("section", { class: "overview-recent" }, h("h2", {}, "Donaciones recientes"), feed);

  const update = (state: OverviewState) => {
    const stats = donationStats(state.donations);
    raised.value.textContent = pesos(state.totalUsdc, state.rate);
    campaigns.value.textContent = String(state.campaigns);
    donationsTile.value.textContent = String(state.donations.length);
    donors.value.textContent = String(stats.donors);
    charts.update(state.donations, state.rate);
    const latest = [...state.donations].sort((a, b) => b.at.localeCompare(a.at)).slice(0, RECENT_MAX);
    if (latest.length === 0) {
      feed.replaceChildren(h("li", { class: "feed-empty muted" }, "Todavía no hay donaciones. Cuando lleguen, las verás aquí."));
      return;
    }
    feed.replaceChildren(...latest.map((d) =>
      h("li", { class: "feed-item" },
        h("span", { class: "feed-dot", "aria-hidden": "true" }, "♥"),
        h("div", {},
          h("strong", {}, `Alguien donó ${pesos(d.amount, state.rate)}`),
          h("div", { class: "muted" }, `${d.campaign || "Campaña sin causa"} · ${short(d.from)} · ${timeAgo(d.at)}`)),
        h("a", { href: `#/recibo/${d.txHash}`, "aria-label": "Ver el comprobante de esta donación" }, "Ver"))));
  };

  update({ campaigns: 0, totalUsdc: 0n, donations: [], rate: "3440" });
  return { kpis, charts: charts.el, recent, update };
}
