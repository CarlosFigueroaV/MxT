// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { foundationOverview, type OverviewDonation } from "./foundation-overview";

const usdc = (n: number) => BigInt(n) * 10_000_000n;
const NOW = Date.parse("2026-12-05T20:00:00Z");
const donation = (n: number, extra: Partial<OverviewDonation> = {}): OverviewDonation => ({
  from: `G${String(n).padStart(55, "A")}`,
  amount: usdc(10 * n),
  at: new Date(NOW - n * 3_600_000).toISOString(),
  txHash: `hash${n}`,
  campaign: "Útiles 2027",
  ...extra,
});
const tiles = (el: HTMLElement) => Object.fromEntries([...el.querySelectorAll(".kpi")].map((k) => [k.querySelector(".kpi-label")!.textContent, k.querySelector(".kpi-value")!.textContent]));

let overview: ReturnType<typeof foundationOverview>;
beforeEach(() => {
  overview = foundationOverview();
});

describe("resumen de la fundación, desde el primer momento", () => {
  it("antes de que haya algo ya muestra todos los indicadores, en cero", () => {
    expect(tiles(overview.kpis)).toEqual({ Recaudado: "$0", Campañas: "0", Donaciones: "0", Donantes: "0" });
  });

  it("las gráficas se dibujan vacías, sin mensaje, y las donaciones recientes tienen su lugar", () => {
    expect(overview.charts.textContent).not.toContain("Las gráficas aparecen");
    expect(overview.charts.querySelector("svg.chart-total")).not.toBeNull();
    expect(overview.charts.querySelector("svg.chart-days")).not.toBeNull();
    expect(overview.recent.querySelector("h2")!.textContent).toBe("Donaciones recientes");
    expect(overview.recent.textContent).toContain("Todavía no hay donaciones");
  });

  it("al actualizar con datos en cero sigue vacío y sin errores", () => {
    overview.update({ campaigns: 0, totalUsdc: 0n, donations: [], rate: "4000" });
    expect(tiles(overview.kpis).Recaudado).toBe("$0");
    expect(overview.recent.textContent).toContain("Todavía no hay donaciones");
  });
});

describe("con donaciones", () => {
  const state = () => ({ campaigns: 2, totalUsdc: usdc(60), donations: [donation(1), donation(2), donation(3, { from: donation(1).from })], rate: "4000" });

  it("suma lo recaudado en pesos, cuenta campañas, donaciones y donantes distintos", () => {
    overview.update(state());
    expect(tiles(overview.kpis)).toEqual({ Recaudado: "$240.000", Campañas: "2", Donaciones: "3", Donantes: "2" });
  });

  it("lista las más nuevas primero, con su campaña y el enlace al comprobante", () => {
    overview.update(state());
    const items = [...overview.recent.querySelectorAll(".feed-item")];
    expect(items).toHaveLength(3);
    expect(items[0].textContent).toContain("$40.000");
    expect(items[0].textContent).toContain("Útiles 2027");
    expect(items[0].querySelector("a")!.getAttribute("href")).toBe("#/recibo/hash1");
    expect(overview.recent.textContent).not.toContain("Todavía no hay donaciones");
  });

  it("muestra como máximo las 8 más recientes", () => {
    overview.update({ ...state(), donations: Array.from({ length: 12 }, (_, i) => donation(i + 1)) });
    expect(overview.recent.querySelectorAll(".feed-item")).toHaveLength(8);
  });

  it("dibuja las gráficas del panel y quita el aviso de vacío", () => {
    overview.update(state());
    expect(overview.charts.querySelector("svg")).not.toBeNull();
    expect(overview.charts.textContent).not.toContain("aparecen con la primera donación");
  });

  it("vuelve a vaciarse si ya no hay donaciones", () => {
    overview.update(state());
    overview.update({ campaigns: 0, totalUsdc: 0n, donations: [], rate: "4000" });
    expect(tiles(overview.kpis).Donaciones).toBe("0");
    expect(overview.recent.textContent).toContain("Todavía no hay donaciones");
  });

  it("escribe el texto de la donación sin interpretar HTML", () => {
    overview.update({ ...state(), donations: [donation(1, { campaign: "<img src=x onerror=alert(1)>" })] });
    expect(overview.recent.querySelector("img")).toBeNull();
    expect(overview.recent.textContent).toContain("<img");
  });
});
