import { describe, expect, it } from "vitest";
import { toStroops } from "./amounts";
import { goalProgress, isValidGoal, overallProgress } from "./goal";

describe("meta de la campaña", () => {
  it("compara lo recaudado en pesos con la meta", () => {
    // 290 USDC × 3448,28 ≈ $1.000.001 de $4.000.000 → 25 %
    const p = goalProgress(toStroops("290"), "3448.28", "4000000");
    expect(p.percent).toBe(25);
    expect(p.reached).toBe(false);
  });

  it("no pasa de 100 % y marca la meta cumplida", () => {
    const p = goalProgress(toStroops("2000"), "4000", "5000000");
    expect(p.percent).toBe(100);
    expect(p.reached).toBe(true);
  });

  it("sin meta no hay porcentaje", () => {
    const p = goalProgress(toStroops("10"), "4000", undefined);
    expect(p).toMatchObject({ goalCop: null, percent: null, reached: false, raisedCop: toStroops("40000") });
  });

  it("el avance de varias campañas junta lo recaudado y las metas de las que tienen meta", () => {
    // $1.000.000 de $4.000.000 y $3.000.000 de $4.000.000 → $4.000.000 de $8.000.000 → 50 %
    const a = goalProgress(toStroops("250"), "4000", "4000000");
    const b = goalProgress(toStroops("750"), "4000", "4000000");
    expect(overallProgress([a, b])).toBe(50);
  });

  it("las campañas sin meta no cuentan para el avance", () => {
    const withGoal = goalProgress(toStroops("250"), "4000", "4000000");
    const noGoal = goalProgress(toStroops("9999"), "4000", undefined);
    expect(overallProgress([withGoal, noGoal])).toBe(25);
  });

  it("sin ninguna meta, o sin campañas, no hay avance que mostrar", () => {
    expect(overallProgress([])).toBeNull();
    expect(overallProgress([goalProgress(toStroops("10"), "4000", undefined)])).toBeNull();
  });

  it("el avance no pasa de 100 %", () => {
    expect(overallProgress([goalProgress(toStroops("5000"), "4000", "1000000")])).toBe(100);
  });

  it("solo acepta metas en pesos enteros positivos", () => {
    expect(isValidGoal("5000000")).toBe(true);
    expect(isValidGoal("0")).toBe(false);
    expect(isValidGoal("5.000.000")).toBe(false);
    expect(isValidGoal("-1")).toBe(false);
    expect(isValidGoal(5000000)).toBe(false);
  });
});
