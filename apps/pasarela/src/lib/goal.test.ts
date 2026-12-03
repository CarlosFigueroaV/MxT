import { describe, expect, it } from "vitest";
import { toStroops } from "./amounts";
import { goalProgress, isValidGoal } from "./goal";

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

  it("solo acepta metas en pesos enteros positivos", () => {
    expect(isValidGoal("5000000")).toBe(true);
    expect(isValidGoal("0")).toBe(false);
    expect(isValidGoal("5.000.000")).toBe(false);
    expect(isValidGoal("-1")).toBe(false);
    expect(isValidGoal(5000000)).toBe(false);
  });
});
