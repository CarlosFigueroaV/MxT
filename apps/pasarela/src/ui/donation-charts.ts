import { STROOPS_PER_UNIT, formatStroops, roundPesos } from "../lib/amounts";
import { areaPath, compactPesos, niceMax, scaleLinear, stepPath } from "../lib/chart-geometry";
import { cumulativeSeries, dailyActivity, donationStats, sizeBuckets, toPesos, type DayActivity, type SizeBucket } from "../lib/donation-stats";
import type { Donation } from "../lib/truway";
import { h } from "./dom";
import { s } from "./svg";
import { timeAgo } from "./time-ago";

export interface DonationCharts {
  el: HTMLElement;
  /** Redibuja todo con las donaciones actuales. `nowMs` solo se pasa en pruebas. */
  update(donations: readonly Donation[], rate: string, nowMs?: number): void;
}

const zone = "America/Bogota";
const hourFormat = new Intl.DateTimeFormat("es-CO", { hour: "numeric", minute: "2-digit", timeZone: zone });
const dayFormat = new Intl.DateTimeFormat("es-CO", { day: "numeric", month: "short", timeZone: zone });
const DAY_MS = 86_400_000;

let gradientCount = 0;

const plural = (count: number) => (count === 1 ? "1 donación" : `${count} donaciones`);

/** Monto en pesos como se muestra en todo el panel, redondeado a $100. */
const pesosText = (usdc: bigint, rate: string) => `$${formatStroops(roundPesos(toPesos(usdc, rate)), 0)}`;
const pesosNumber = (usdc: bigint, rate: string) => Number(roundPesos(toPesos(usdc, rate)) / STROOPS_PER_UNIT);

function kpis(donations: readonly Donation[], rate: string): HTMLElement {
  const stats = donationStats(donations);
  const tile = (label: string, value: string) =>
    h("div", { class: "kpi" }, h("span", { class: "kpi-label" }, label), h("span", { class: "kpi-value" }, value));
  return h("div", { class: "kpis" },
    tile("Promedio", pesosText(stats.average, rate)),
    tile("Mayor donación", pesosText(stats.largest, rate)),
    tile("Donantes", String(stats.donors)),
    tile("Última donación", stats.lastAt ? timeAgo(stats.lastAt) : "—"));
}

/** Recaudado en el tiempo: línea en escalón con relleno, un punto por donación y la meta del eje redondeada. */
function totalChart(donations: readonly Donation[], rate: string, nowMs: number, animate: boolean): SVGElement {
  // En el celular el SVG se escala a la mitad: se dibuja más angosto para que los textos sigan legibles.
  const narrow = innerWidth < 640;
  const W = narrow ? 360 : 640;
  const H = narrow ? 240 : 250;
  const m = { left: narrow ? 54 : 62, right: 16, top: 20, bottom: 36 };
  const series = cumulativeSeries(donations);
  // Sin donaciones el eje cubre el último día y la línea queda plana en cero.
  const first = series.length > 0 ? series[0].at : nowMs - DAY_MS;
  const end = Math.max(series.length > 0 ? series[series.length - 1].at : nowMs, nowMs);
  const start = first - Math.max(60_000, (end - first) * 0.06);
  const total = series.length > 0 ? series[series.length - 1].total : 0n;
  const yMax = niceMax(pesosNumber(total, rate));
  const x = scaleLinear([start, end], [m.left, W - m.right]);
  const y = scaleLinear([0, yMax], [H - m.bottom, m.top]);
  const points = [{ x: x(start), y: y(0) }, ...series.map((p) => ({ x: x(p.at), y: y(pesosNumber(p.total, rate)) }))];
  const id = `grad-total-${++gradientCount}`;
  const timeLabel = (ms: number) => (end - start > 1.5 * DAY_MS ? dayFormat : hourFormat).format(ms);

  const grid = [0, yMax / 2, yMax].flatMap((value) => [
    s("line", { class: "chart-grid", x1: m.left, x2: W - m.right, y1: y(value), y2: y(value) }),
    s("text", { class: "chart-axis", x: m.left - 10, y: y(value) + 4, "text-anchor": "end" }, compactPesos(value)),
  ]);
  const xLabels = [start, (start + end) / 2, end].map((t, i) =>
    s("text", { class: "chart-axis", x: x(t), y: H - 10, "text-anchor": i === 0 ? "start" : i === 2 ? "end" : "middle" }, timeLabel(t)));
  const dots = series.map((p, i) => {
    const isLast = i === series.length - 1;
    const dot = s("circle", { class: isLast ? "chart-dot last" : "chart-dot", cx: x(p.at), cy: y(pesosNumber(p.total, rate)), r: isLast ? 6 : 4 });
    dot.append(s("title", {}, `${hourFormat.format(p.at)} · ${pesosText(p.total, rate)} acumulados`));
    return dot;
  });

  return s("svg", { class: "chart-total", viewBox: `0 0 ${W} ${H}`, role: "img",
    "aria-label": `Recaudado en el tiempo: ${plural(series.length)}, ${pesosText(total, rate)} en total.` },
    s("defs", {}, s("linearGradient", { id, x1: 0, y1: 0, x2: 0, y2: 1 },
      s("stop", { offset: "0%", "stop-color": "#1E42D8", "stop-opacity": 0.28 }),
      s("stop", { offset: "100%", "stop-color": "#1E42D8", "stop-opacity": 0 }))),
    ...grid,
    s("path", { class: "chart-area", d: areaPath(points, x(end), y(0)), fill: `url(#${id})` }),
    s("path", { class: animate ? "chart-line draw" : "chart-line", d: stepPath(points, x(end)), pathLength: 1 }),
    ...dots,
    ...xLabels);
}

/** Donaciones por día de la última semana; hoy va resaltado. */
function daysChart(days: readonly DayActivity[]): SVGElement {
  const W = 320;
  const H = 210;
  const m = { left: 12, right: 12, top: 28, bottom: 34 };
  const maxCount = Math.max(...days.map((d) => d.count));
  const yMax = niceMax(maxCount);
  const y = scaleLinear([0, yMax], [H - m.bottom, m.top]);
  const slot = (W - m.left - m.right) / days.length;
  const barWidth = slot * 0.58;
  const bars = days.flatMap((day, i) => {
    const cx = m.left + slot * i + slot / 2;
    const top = y(day.count);
    const isToday = i === days.length - 1;
    const bar = s("rect", { class: isToday ? "chart-bar today" : "chart-bar", x: cx - barWidth / 2, y: day.count ? top : H - m.bottom - 2,
      width: barWidth, height: day.count ? H - m.bottom - top : 2, rx: 6 });
    bar.append(s("title", {}, `${day.label}: ${plural(day.count)}`));
    return [
      bar,
      day.count ? s("text", { class: "chart-bar-value", x: cx, y: top - 7, "text-anchor": "middle" }, String(day.count)) : null,
      s("text", { class: "chart-axis", x: cx, y: H - 12, "text-anchor": "middle" }, day.label),
    ];
  });
  const total = days.reduce((sum, d) => sum + d.count, 0);
  return s("svg", { class: "chart-days", viewBox: `0 0 ${W} ${H}`, role: "img",
    "aria-label": `Donaciones de los últimos 7 días: ${plural(total)} en total.` },
    s("line", { class: "chart-grid", x1: m.left, x2: W - m.right, y1: H - m.bottom, y2: H - m.bottom }),
    ...bars);
}

/** Barras horizontales: cuántas donaciones hay en cada rango de monto. */
function sizeBars(buckets: readonly SizeBucket[]): HTMLElement {
  const max = Math.max(1, ...buckets.map((b) => b.count));
  return h("div", { class: "hbars" },
    ...buckets.map((b) =>
      h("div", { class: "hbar" },
        h("span", { class: "hbar-label" }, b.label),
        h("span", { class: "hbar-track", "aria-hidden": "true" },
          h("span", { class: "hbar-fill", style: `width:${b.count ? Math.max(4, (b.count / max) * 100) : 0}%` })),
        h("span", { class: "hbar-count" }, String(b.count)))));
}

const card = (title: string, ...body: (Node | string)[]) => h("article", { class: "card chart-card" }, h("h3", {}, title), ...body);

/**
 * Indicadores y gráficas de una campaña, calculados de sus donaciones públicas: promedio, mayor,
 * donantes, recaudado en el tiempo, tamaño de las donaciones y actividad de la semana.
 */
export function donationCharts(options: { whenEmpty?: "message" | "charts" } = {}): DonationCharts {
  const el = h("section", { class: "insights", "aria-label": "Gráficas de la campaña" });
  let animated = false; // la línea se dibuja una sola vez; los refrescos cada 6 s no deben repetirlo

  const update = (donations: readonly Donation[], rate: string, nowMs: number = Date.now()) => {
    if (donations.length === 0 && options.whenEmpty !== "charts") {
      el.replaceChildren(h("p", { class: "insights-empty muted" }, "Las gráficas aparecen con la primera donación. ¡Comparte el enlace!"));
      return;
    }
    const animate = !animated && donations.length > 0;
    if (donations.length > 0) animated = true;
    el.replaceChildren(
      kpis(donations, rate),
      card("Recaudado en el tiempo", totalChart(donations, rate, nowMs, animate)),
      h("div", { class: "chart-row" },
        card("Tamaño de las donaciones", sizeBars(sizeBuckets(donations, rate))),
        card("Últimos 7 días", daysChart(dailyActivity(donations, nowMs)))),
    );
  };
  return { el, update };
}
