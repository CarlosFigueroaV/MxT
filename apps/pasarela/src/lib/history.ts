import type { Donation } from "./truway";

/**
 * Dólares digitales (stroops) que el contrato tiene y que la lista no muestra: donaciones más
 * viejas que la ventana de eventos del RPC de testnet (~7 días). El total sale de `funds()` y
 * está completo; la lista sale de los eventos y solo ve lo reciente (decisión de T42).
 */
export function olderDonations(total: bigint, listed: readonly Donation[]): bigint {
  const recent = listed.reduce((sum, d) => sum + d.amount, 0n);
  return total > recent ? total - recent : 0n;
}
