import { STROOPS_PER_UNIT, formatStroops, mulDiv, roundPesos, toStroops } from "../lib/amounts";
import { dailyActivity, donationStats } from "../lib/donation-stats";
import type { Donation } from "../lib/truway";
import { h } from "./dom";
import { daysChart, totalChart } from "./donation-charts";
import { icon, type IconName } from "./icons";
import { s } from "./svg";
import { timeAgo } from "./time-ago";
import { FALLBACK_RATE } from "../lib/rates";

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
  /** Avance hacia las metas de todas las campañas que tienen meta (0 a 100), o null si ninguna la tiene. */
  progress: number | null;
}

export interface FoundationOverview {
  /** El tablero completo: indicadores, gráficas, dona de metas, campañas y actividad reciente. */
  el: HTMLElement;
  update(state: OverviewState): void;
}

const RECENT_MAX = 8;
const DONUT_RADIUS = 48;
const DONUT_LENGTH = 2 * Math.PI * DONUT_RADIUS;
const short = (id: string) => `${id.slice(0, 4)}…${id.slice(-4)}`;
const pesos = (usdc: bigint, rate: string) => `$${formatStroops(roundPesos(mulDiv(usdc, toStroops(rate), STROOPS_PER_UNIT)), 0)}`;

function tile(label: string, sub: string, name: IconName): { el: HTMLElement; value: HTMLElement } {
  const value = h("span", { class: "kpi-value" }, "");
  const el = h("div", { class: "kpi" },
    h("span", { class: "kpi-icon" }, icon(name, 20)),
    h("div", { class: "kpi-body" }, h("span", { class: "kpi-label" }, label), value, h("span", { class: "kpi-sub" }, sub)));
  return { el, value };
}

const card = (title: string, subtitle: string, ...body: (Node | string)[]) =>
  h("article", { class: "card board-card" }, h("header", {}, h("h2", {}, title), h("p", { class: "muted" }, subtitle)), ...body);

/** Dona del avance hacia las metas: el arco se llena con el porcentaje y el centro lo dice con números. */
function donut(): { el: SVGElement; set(progress: number | null): void } {
  const arc = s("circle", { class: "donut-arc", cx: 60, cy: 60, r: DONUT_RADIUS, transform: "rotate(-90 60 60)", "stroke-dasharray": DONUT_LENGTH, "stroke-dashoffset": DONUT_LENGTH });
  const value = s("text", { class: "donut-value", x: 60, y: 60, "text-anchor": "middle", "dominant-baseline": "central" }, "—");
  const el = s("svg", { class: "donut", viewBox: "0 0 120 120", role: "img", "aria-label": "Sin metas definidas" },
    s("circle", { class: "donut-track", cx: 60, cy: 60, r: DONUT_RADIUS }), arc, value);
  return {
    el,
    set(progress) {
      const clamped = progress === null ? 0 : Math.max(0, Math.min(100, progress));
      arc.setAttribute("stroke-dashoffset", String(DONUT_LENGTH * (1 - clamped / 100)));
      value.textContent = progress === null ? "—" : `${Math.round(clamped)}%`;
      el.setAttribute("aria-label", progress === null ? "Sin metas definidas" : `Avance hacia las metas: ${Math.round(clamped)} %`);
    },
  };
}

const emptyActivity = () => h("div", { class: "board-empty" }, h("span", { class: "board-empty-icon" }, icon("pulse", 24)), h("p", {}, "Sin actividad reciente"));

function recentItem(d: OverviewDonation, rate: string): HTMLElement {
  return h("li", { class: "feed-item" },
    h("span", { class: "feed-dot", "aria-hidden": "true" }, "♥"),
    h("div", {},
      h("strong", {}, `Alguien donó ${pesos(d.amount, rate)}`),
      h("div", { class: "muted" }, `${d.campaign || "Campaña sin causa"} · ${short(d.from)} · ${timeAgo(d.at)}`)),
    h("a", { href: `#/recibo/${d.txHash}`, "aria-label": "Ver el comprobante de esta donación" }, "Ver"));
}

/**
 * El tablero de "Mi fundación", con la forma del panel de Truway: cuatro indicadores con icono, lo recaudado
 * en el tiempo junto a la dona de metas, y debajo las campañas, la semana y la actividad reciente.
 * Existe completo desde el primer momento, en cero, y se llena a medida que llegan datos.
 */
export function foundationOverview(campaigns: HTMLElement): FoundationOverview {
  const raised = tile("Recaudado", "en todas tus campañas", "wallet");
  const campaignsTile = tile("Campañas", "creadas", "flag");
  const donationsTile = tile("Donaciones", "recibidas", "heart");
  const donors = tile("Donantes", "personas distintas", "users");

  const timeBody = h("div", { class: "board-chart" });
  const goals = donut();
  const goalsCaption = h("p", { class: "donut-caption muted" }, "Sin metas definidas");
  const daysBody = h("div", { class: "board-chart" });
  const activityBody = h("div", { class: "board-activity" });
  let animated = false; // la línea se dibuja una sola vez, no en cada refresco

  const el = h("div", { class: "board" },
    h("div", { class: "kpis kpis-4" }, raised.el, campaignsTile.el, donationsTile.el, donors.el),
    h("div", { class: "board-row board-main" },
      card("Recaudado en el tiempo", "Lo recaudado en todas tus campañas", timeBody),
      card("Avance de las metas", "Lo recaudado frente a las metas de tus campañas", h("div", { class: "donut-wrap" }, goals.el, goalsCaption))),
    h("div", { class: "board-row board-three" },
      card("Tus campañas", "Lo recaudado frente a la meta de cada una", campaigns),
      card("Últimos 7 días", "Donaciones por día", daysBody),
      card("Actividad reciente", "Las últimas donaciones de todas tus campañas", activityBody)));

  const update = (state: OverviewState) => {
    const stats = donationStats(state.donations);
    raised.value.textContent = pesos(state.totalUsdc, state.rate);
    campaignsTile.value.textContent = String(state.campaigns);
    donationsTile.value.textContent = String(state.donations.length);
    donors.value.textContent = String(stats.donors);

    const nowMs = Date.now();
    const animate = !animated && state.donations.length > 0;
    if (state.donations.length > 0) animated = true;
    timeBody.replaceChildren(totalChart(state.donations, state.rate, nowMs, animate));
    daysBody.replaceChildren(daysChart(dailyActivity(state.donations, nowMs)));

    goals.set(state.progress);
    goalsCaption.textContent = state.progress === null ? "Sin metas definidas" : "de las metas de tus campañas";

    const latest = [...state.donations].sort((a, b) => b.at.localeCompare(a.at)).slice(0, RECENT_MAX);
    activityBody.replaceChildren(latest.length === 0
      ? emptyActivity()
      : h("ol", { class: "feed", "aria-label": "Donaciones recientes" }, ...latest.map((d) => recentItem(d, state.rate))));
  };

  update({ campaigns: 0, totalUsdc: 0n, donations: [], rate: FALLBACK_RATE, progress: null });
  return { el, update };
}
