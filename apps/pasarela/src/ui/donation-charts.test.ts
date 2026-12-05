// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Donation } from "../lib/truway";
import { donationCharts } from "./donation-charts";

const USDC = 10_000_000n;
const RATE = "4000";
const NOW = Date.parse("2026-12-05T17:30:00Z");

const donation = (usdc: number, at: string, from: string): Donation => ({
  from,
  amount: BigInt(usdc) * USDC,
  at,
  txHash: `tx-${at}-${usdc}`,
});

// $40.000 · $120.000 · $20.000, todas hoy en hora de Colombia
const sample = [
  donation(10, "2026-12-05T14:00:00Z", "GA"),
  donation(30, "2026-12-05T15:00:00Z", "GB"),
  donation(5, "2026-12-05T16:00:00Z", "GA"),
];

beforeEach(() => vi.useFakeTimers().setSystemTime(NOW));
afterEach(() => vi.useRealTimers());

const kpi = (el: HTMLElement, label: string) =>
  [...el.querySelectorAll(".kpi")].find((k) => k.querySelector(".kpi-label")?.textContent === label)?.querySelector(".kpi-value")?.textContent;

describe("gráficas del panel", () => {
  it("sin donaciones invita a compartir el enlace y no dibuja ejes vacíos", () => {
    const charts = donationCharts();
    charts.update([], RATE, NOW);
    expect(charts.el.textContent).toContain("Las gráficas aparecen con la primera donación");
    expect(charts.el.querySelector("svg")).toBeNull();
    expect(charts.el.querySelector(".kpi")).toBeNull();
  });

  it("si se pide, sin donaciones dibuja las gráficas vacías, sin mensaje y sin romperse", () => {
    const charts = donationCharts({ whenEmpty: "charts" });
    charts.update([], RATE, NOW);
    expect(charts.el.textContent).not.toContain("Las gráficas aparecen");
    expect(charts.el.querySelector("svg.chart-total")).not.toBeNull();
    expect(charts.el.querySelector("svg.chart-days")).not.toBeNull();
    expect(charts.el.querySelector("svg.chart-total")!.getAttribute("aria-label")).toContain("0 donaciones");
    expect(charts.el.querySelectorAll("circle.chart-dot")).toHaveLength(0);
    expect(charts.el.querySelectorAll(".hbar")).toHaveLength(4);
    expect(kpi(charts.el, "Donantes")).toBe("0");
    expect(kpi(charts.el, "Última donación")).toBe("—");
    expect(charts.el.innerHTML).not.toContain("NaN");
  });

  it("muestra promedio, mayor donación, donantes distintos y la última donación", () => {
    const charts = donationCharts();
    charts.update(sample, RATE, NOW);
    expect(kpi(charts.el, "Promedio")).toBe("$60.000");
    expect(kpi(charts.el, "Mayor donación")).toBe("$120.000");
    expect(kpi(charts.el, "Donantes")).toBe("2");
    expect(kpi(charts.el, "Última donación")).toMatch(/^hace /);
  });

  it("dibuja lo recaudado en el tiempo con un punto por donación y un resumen para lectores de pantalla", () => {
    const charts = donationCharts();
    charts.update(sample, RATE, NOW);
    const svg = charts.el.querySelector("svg.chart-total")!;
    expect(svg.getAttribute("role")).toBe("img");
    expect(svg.getAttribute("aria-label")).toContain("3 donaciones");
    expect(svg.getAttribute("aria-label")).toContain("$180.000");
    expect(svg.querySelector("path.chart-line")!.getAttribute("d")).toMatch(/^M/);
    expect(svg.querySelectorAll("circle.chart-dot")).toHaveLength(3);
  });

  it("en pantallas angostas dibuja la gráfica más pequeña para que sus textos se lean", () => {
    const wide = donationCharts();
    wide.update(sample, RATE, NOW);
    vi.stubGlobal("innerWidth", 360);
    const narrow = donationCharts();
    narrow.update(sample, RATE, NOW);
    vi.unstubAllGlobals();
    const width = (c: { el: HTMLElement }) => Number(c.el.querySelector("svg.chart-total")!.getAttribute("viewBox")!.split(" ")[2]);
    expect(width(narrow)).toBeLessThan(width(wide));
    expect(width(narrow)).toBeLessThanOrEqual(400);
  });

  it("agrupa las donaciones por tamaño", () => {
    const charts = donationCharts();
    charts.update(sample, RATE, NOW);
    const rows = [...charts.el.querySelectorAll(".hbar")];
    expect(rows.map((r) => r.querySelector(".hbar-label")!.textContent)).toEqual([
      "Menos de $20.000",
      "$20.000 a $49.999",
      "$50.000 a $99.999",
      "$100.000 o más",
    ]);
    expect(rows.map((r) => r.querySelector(".hbar-count")!.textContent)).toEqual(["0", "2", "0", "1"]);
  });

  it("muestra la actividad de 7 días y marca hoy", () => {
    const charts = donationCharts();
    charts.update(sample, RATE, NOW);
    const bars = charts.el.querySelectorAll("svg.chart-days rect.chart-bar");
    expect(bars).toHaveLength(7);
    expect(bars[6].getAttribute("class")).toContain("today");
    expect(charts.el.querySelector("svg.chart-days")!.getAttribute("aria-label")).toContain("3 donaciones");
  });

  it("actualizar de nuevo reemplaza el contenido en vez de duplicarlo", () => {
    const charts = donationCharts();
    charts.update(sample, RATE, NOW);
    const first = charts.el.querySelectorAll("svg, .kpi, .hbar").length;
    charts.update([...sample, donation(2, "2026-12-05T17:00:00Z", "GC")], RATE, NOW);
    expect(charts.el.querySelectorAll("svg, .kpi, .hbar").length).toBe(first);
    expect(charts.el.querySelectorAll("svg.chart-total circle.chart-dot")).toHaveLength(4);
  });

  it("con una sola donación no produce valores inválidos en el dibujo", () => {
    const charts = donationCharts();
    charts.update([donation(12, "2026-12-05T17:00:00Z", "GA")], RATE, NOW);
    expect(charts.el.innerHTML).not.toMatch(/NaN|undefined|Infinity/);
    expect(charts.el.querySelectorAll("svg.chart-total circle.chart-dot")).toHaveLength(1);
  });

  it("al volver de tener donaciones a no tener, muestra otra vez el aviso", () => {
    const charts = donationCharts();
    charts.update(sample, RATE, NOW);
    charts.update([], RATE, NOW);
    expect(charts.el.textContent).toContain("Las gráficas aparecen con la primera donación");
    expect(charts.el.querySelector("svg")).toBeNull();
  });
});
