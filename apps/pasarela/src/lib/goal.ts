import { STROOPS_PER_UNIT, mulDiv, toStroops } from "./amounts";

/**
 * Progreso de una campaña hacia su meta. La meta se fija en pesos (entero, "5000000") y el total
 * llega de Truway en dólares digitales (stroops); se compara en pesos con la tasa del momento.
 */
export interface GoalProgress {
  /** Total recaudado en pesos (stroops de peso). */
  raisedCop: bigint;
  /** Meta en pesos (stroops de peso), o null si la campaña no tiene límite. */
  goalCop: bigint | null;
  /** 0 a 100, sin pasar de 100 aunque se supere la meta. null sin meta. */
  percent: number | null;
  reached: boolean;
}

export function goalProgress(totalUsdc: bigint, copPerUsd: string, goalPesos?: string): GoalProgress {
  const raisedCop = mulDiv(totalUsdc, toStroops(copPerUsd), STROOPS_PER_UNIT);
  if (!goalPesos) return { raisedCop, goalCop: null, percent: null, reached: false };
  const goalCop = BigInt(goalPesos) * STROOPS_PER_UNIT;
  const percent = Number(mulDiv(raisedCop, 1000n, goalCop)) / 10;
  return { raisedCop, goalCop, percent: Math.min(100, percent), reached: raisedCop >= goalCop };
}

/** Meta válida: pesos enteros positivos, hasta 12 dígitos. */
export function isValidGoal(value: unknown): value is string {
  return typeof value === "string" && /^[1-9]\d{0,11}$/.test(value);
}
