// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest";
import { foundationOverview, type OverviewDonation, type OverviewState } from "./foundation-overview";

const usdc = (n: number) => BigInt(n) * 10_000_000n;
const NOW = Date.now();
const donation = (n: number, extra: Partial<OverviewDonation> = {}): OverviewDonation => ({
  from: `G${String(n).padStart(55, "A")}`,
  amount: usdc(10 * n),
  at: new Date(NOW - n * 60_000).toISOString(),
  txHash: `hash${n}`,
  campaign: "Útiles 2027",
  ...extra,
});
const tiles = (el: HTMLElement) => Object.fromEntries([...el.querySelectorAll(".kpi")].map((k) => [k.querySelector(".kpi-label")!.textContent, k.querySelector(".kpi-value")!.textContent]));
const card = (el: HTMLElement, title: string) => [...el.querySelectorAll<HTMLElement>(".board-card")].find((c) => c.querySelector("h2")!.textContent === title)!;
const empty: OverviewState = { campaigns: 0, totalUsdc: 0n, donations: [], rate: "4000", progress: null };

let campaigns: HTMLElement;
let overview: ReturnType<typeof foundationOverview>;
beforeEach(() => {
  campaigns = document.createElement("ul");
  campaigns.className = "saved-list";
  overview = foundationOverview(campaigns);
});

describe("tablero de la fundación, desde el primer momento", () => {
  it("antes de que haya algo ya muestra los cuatro indicadores en cero, cada uno con su icono y su explicación", () => {
    expect(tiles(overview.el)).toEqual({ Recaudado: "$0", Campañas: "0", Donaciones: "0", Donantes: "0" });
    for (const kpi of overview.el.querySelectorAll(".kpi")) {
      expect(kpi.querySelector("svg")).not.toBeNull();
      expect(kpi.querySelector(".kpi-sub")!.textContent).not.toBe("");
    }
  });

  it("arma las tarjetas del tablero con sus títulos", () => {
    const titles = [...overview.el.querySelectorAll(".board-card h2")].map((h2) => h2.textContent);
    expect(titles).toEqual(["Recaudado en el tiempo", "Avance de las metas", "Tus campañas", "Últimos 7 días", "Actividad reciente"]);
  });

  it("pone la lista de campañas que le pasan dentro de su tarjeta", () => {
    expect(card(overview.el, "Tus campañas").contains(campaigns)).toBe(true);
  });

  it("las gráficas se dibujan vacías, sin mensaje de relleno", () => {
    expect(card(overview.el, "Recaudado en el tiempo").querySelector("svg.chart-total")).not.toBeNull();
    expect(card(overview.el, "Últimos 7 días").querySelector("svg.chart-days")).not.toBeNull();
    expect(overview.el.textContent).not.toContain("Las gráficas aparecen");
  });

  it("la dona de metas empieza sin metas: guion y explicación", () => {
    const donut = card(overview.el, "Avance de las metas");
    expect(donut.querySelector(".donut-value")!.textContent).toBe("—");
    expect(donut.textContent).toContain("Sin metas definidas");
  });

  it("la actividad reciente empieza vacía, con su icono y su texto", () => {
    const recent = card(overview.el, "Actividad reciente");
    expect(recent.textContent).toContain("Sin actividad reciente");
    expect(recent.querySelector(".board-empty svg")).not.toBeNull();
    expect(recent.querySelectorAll(".feed-item")).toHaveLength(0);
  });

  it("al actualizar con datos en cero sigue vacío y sin errores", () => {
    overview.update(empty);
    expect(tiles(overview.el).Recaudado).toBe("$0");
    expect(overview.el.innerHTML).not.toContain("NaN");
  });
});

describe("con datos", () => {
  const state = (): OverviewState => ({ campaigns: 2, totalUsdc: usdc(60), donations: [donation(1), donation(2), donation(3, { from: donation(1).from })], rate: "4000", progress: 50 });

  it("suma lo recaudado en pesos, cuenta campañas, donaciones y donantes distintos", () => {
    overview.update(state());
    expect(tiles(overview.el)).toEqual({ Recaudado: "$240.000", Campañas: "2", Donaciones: "3", Donantes: "2" });
  });

  it("la dona muestra el avance hacia las metas", () => {
    overview.update(state());
    const donut = card(overview.el, "Avance de las metas");
    expect(donut.querySelector(".donut-value")!.textContent).toBe("50%");
    expect(donut.textContent).not.toContain("Sin metas definidas");
    const arc = donut.querySelector(".donut-arc")!;
    const full = Number(arc.getAttribute("stroke-dasharray"));
    expect(Number(arc.getAttribute("stroke-dashoffset"))).toBeCloseTo(full / 2, 1);
  });

  it("la dona llena da la vuelta completa y la vacía no dibuja nada", () => {
    overview.update({ ...state(), progress: 100 });
    const arc = card(overview.el, "Avance de las metas").querySelector(".donut-arc")!;
    expect(Number(arc.getAttribute("stroke-dashoffset"))).toBe(0);
    overview.update({ ...state(), progress: 0 });
    expect(Number(arc.getAttribute("stroke-dashoffset"))).toBeCloseTo(Number(arc.getAttribute("stroke-dasharray")), 1);
    expect(card(overview.el, "Avance de las metas").querySelector(".donut-value")!.textContent).toBe("0%");
  });

  it("lista las más nuevas primero, con su campaña y el enlace al comprobante", () => {
    overview.update(state());
    const items = [...card(overview.el, "Actividad reciente").querySelectorAll(".feed-item")];
    expect(items).toHaveLength(3);
    expect(items[0].textContent).toContain("$40.000");
    expect(items[0].textContent).toContain("Útiles 2027");
    expect(items[0].querySelector("a")!.getAttribute("href")).toBe("#/recibo/hash1");
    expect(overview.el.textContent).not.toContain("Sin actividad reciente");
  });

  it("muestra como máximo las 8 más recientes", () => {
    overview.update({ ...state(), donations: Array.from({ length: 12 }, (_, i) => donation(i + 1)) });
    expect(overview.el.querySelectorAll(".feed-item")).toHaveLength(8);
  });

  it("dibuja un punto por donación en la gráfica de lo recaudado", () => {
    overview.update(state());
    expect(card(overview.el, "Recaudado en el tiempo").querySelectorAll("circle.chart-dot")).toHaveLength(3);
  });

  it("vuelve a vaciarse si ya no hay donaciones", () => {
    overview.update(state());
    overview.update(empty);
    expect(tiles(overview.el).Donaciones).toBe("0");
    expect(overview.el.textContent).toContain("Sin actividad reciente");
    expect(card(overview.el, "Avance de las metas").querySelector(".donut-value")!.textContent).toBe("—");
  });

  it("escribe el texto de la donación sin interpretar HTML", () => {
    overview.update({ ...state(), donations: [donation(1, { campaign: "<img src=x onerror=alert(1)>" })] });
    expect(overview.el.querySelector(".feed img")).toBeNull();
    expect(overview.el.textContent).toContain("<img");
  });
});
