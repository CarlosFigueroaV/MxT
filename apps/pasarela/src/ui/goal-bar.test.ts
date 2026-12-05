// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { STROOPS_PER_UNIT } from "../lib/amounts";
import { goalBar } from "./goal-bar";

const cop = (pesos: bigint) => pesos * STROOPS_PER_UNIT;

describe("barra de la meta", () => {
  it("con meta muestra recaudado, meta y porcentaje", () => {
    const bar = goalBar();
    bar.update({ raisedCop: cop(1_250_000n), goalCop: cop(5_000_000n), percent: 25, reached: false });
    expect(bar.el.textContent).toContain("$1.250.000");
    expect(bar.el.textContent).toContain("de $5.000.000");
    expect(bar.el.textContent).toContain("25 %");
    const track = bar.el.querySelector<HTMLElement>(".goal-track")!;
    expect(track.hidden).toBe(false);
    expect(track.getAttribute("aria-valuenow")).toBe("25");
    expect(bar.el.querySelector<HTMLElement>(".goal-fill")!.style.width).toBe("25%");
  });

  it("bajo el 10 % usa un decimal con coma y la barra nunca queda invisible", () => {
    const bar = goalBar();
    bar.update({ raisedCop: cop(10_000n), goalCop: cop(10_000_000n), percent: 0.1, reached: false });
    expect(bar.el.textContent).toContain("0,1 %");
    expect(bar.el.querySelector<HTMLElement>(".goal-fill")!.style.width).toBe("2%");
  });

  it("al llegar a la meta dice ¡Meta cumplida! y se pinta de verde", () => {
    const bar = goalBar();
    bar.update({ raisedCop: cop(6_000_000n), goalCop: cop(5_000_000n), percent: 100, reached: true });
    expect(bar.el.textContent).toContain("¡Meta cumplida!");
    expect(bar.el.classList.contains("reached")).toBe(true);
  });

  it("sin meta muestra lo recaudado y Sin límite, sin barra", () => {
    const bar = goalBar();
    bar.update({ raisedCop: cop(6_000_000n), goalCop: cop(5_000_000n), percent: 100, reached: true });
    bar.update({ raisedCop: cop(300_000n), goalCop: null, percent: null, reached: false });
    expect(bar.el.textContent).toContain("recaudados");
    expect(bar.el.textContent).toContain("Sin límite");
    expect(bar.el.querySelector<HTMLElement>(".goal-track")!.hidden).toBe(true);
    expect(bar.el.classList.contains("reached")).toBe(false);
  });
});
