// Costo real de donar por esta pasarela frente a una pasarela tradicional por porcentaje.
// Cifras medidas o con fuente citada, nunca inventadas (ver docs/GUIA-UX.md): si algún día dejan
// de ser ciertas, hay que actualizarlas aquí, no solo en el texto que las muestra.

/** Comisión que cobra Pollar por depósito (confirmada con el sandbox: 1 % + 400 COP fijos). */
export const POLLAR_FEE = { pct: 1, fixedCop: 400 } as const;

/** Tarifas de Wompi publicadas por Nequi para su pasarela de pagos (consultado 2026-12-06). */
export const GATEWAY_REFERENCE = {
  name: "Wompi (vía Nequi)",
  source: "https://ayuda.nequi.com.co/hc/es/articles/38968957037069-Tarifas-de-la-app-Nequi-Negocios",
  rates: [
    { method: "Nequi o Bancolombia", pct: 1.5 },
    { method: "Tarjeta", pct: 1.99 },
    { method: "PSE de otros bancos", pct: 2.69 },
  ],
  iva: 0.19,
} as const;

export interface GatewayCost {
  method: string;
  pct: number;
  cop: number;
}

export interface CostRow {
  cop: string;
  /** Lo que cuesta donar por esta pasarela: comisión de Pollar, en pesos. */
  ours: number;
  oursPct: number;
  /** Lo que cobraría cada medio de Wompi/Nequi, IVA incluido. */
  gateway: GatewayCost[];
}

/** Lo que Wompi/Nequi cobraría por cada medio de pago, con IVA, para un monto en pesos. */
function gatewayCosts(cop: number): GatewayCost[] {
  return GATEWAY_REFERENCE.rates.map((r) => ({
    method: r.method,
    pct: r.pct,
    cop: Math.round(cop * (r.pct / 100) * (1 + GATEWAY_REFERENCE.iva)),
  }));
}

/** Compara, para cada monto en pesos, el costo de esta pasarela contra una tradicional. */
export function costTable(amounts: string[]): CostRow[] {
  return amounts.map((copStr) => {
    const cop = Number(copStr);
    const ours = Math.round(cop * (POLLAR_FEE.pct / 100)) + POLLAR_FEE.fixedCop;
    return { cop: copStr, ours, oursPct: Number(((ours / cop) * 100).toFixed(2)), gateway: gatewayCosts(cop) };
  });
}

/**
 * Desde qué donación esta pasarela cobra menos que el medio más barato de Wompi/Nequi, redondeado
 * hacia arriba a miles: por debajo, la comisión fija pesa más que el porcentaje.
 */
export function breakEvenCop(): number {
  const cheapest = Math.min(...GATEWAY_REFERENCE.rates.map((r) => r.pct)) * (1 + GATEWAY_REFERENCE.iva);
  const cop = POLLAR_FEE.fixedCop / ((cheapest - POLLAR_FEE.pct) / 100);
  return Math.ceil(cop / 1000) * 1000;
}
