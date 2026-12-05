// Montos exactos en stroops (1 unidad = 10.000.000 stroops), siempre con BigInt.
// Nunca usar parseFloat sobre un monto: los decimales binarios pierden dinero.

export const STROOPS_PER_UNIT = 10_000_000n;
const AMOUNT_RE = /^\d+(\.\d{1,7})?$/;

/** "10.5" → 105000000n. Lanza error si el texto no es un monto de Stellar válido. */
export function toStroops(amount: string): bigint {
  const clean = amount.trim();
  if (!AMOUNT_RE.test(clean)) throw new Error(`Monto inválido: "${amount}"`);
  const [whole, frac = ""] = clean.split(".");
  return BigInt(whole) * STROOPS_PER_UNIT + BigInt(frac.padEnd(7, "0"));
}

/** 105000000n → "10.5" (formato que acepta Stellar, sin ceros sobrantes). */
export function fromStroops(stroops: bigint): string {
  if (stroops < 0n) throw new Error("Monto negativo");
  const whole = stroops / STROOPS_PER_UNIT;
  const frac = (stroops % STROOPS_PER_UNIT).toString().padStart(7, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : whole.toString();
}

/** Redondea a `decimals` decimales (mitad hacia arriba, o siempre hacia arriba con `up`). */
export function roundStroops(stroops: bigint, decimals: number, up = false): bigint {
  const step = 10n ** BigInt(7 - decimals);
  const rest = stroops % step;
  if (rest === 0n) return stroops;
  const base = stroops - rest;
  return up || rest * 2n >= step ? base + step : base;
}

/** a × num ÷ den, redondeando hacia arriba si `up`. */
export function mulDiv(a: bigint, num: bigint, den: bigint, up = false): bigint {
  const product = a * num;
  const q = product / den;
  return up && product % den !== 0n ? q + 1n : q;
}

/**
 * Dólares digitales (stroops) que valen `pesos` (stroops de peso) a la tasa `rate` (pesos por
 * dólar). Redondea hacia arriba en el último stroop, no en centavos: así quien dona paga lo que
 * eligió y no hasta unos $35 de más.
 */
export function pesosToUsdc(pesos: bigint, rate: string): bigint {
  return mulDiv(pesos, STROOPS_PER_UNIT, toStroops(rate), true);
}

/**
 * Pesos (en stroops de peso) redondeados al múltiplo de `step` pesos más cercano. Los pesos que
 * salen de convertir dólares digitales cambian con la tasa y arrastran centavos de la conversión
 * ($20.021 en vez de $20.000); redondear evita mostrar una exactitud que no existe.
 */
export function roundPesos(pesos: bigint, step = 100n): bigint {
  const unit = step * STROOPS_PER_UNIT;
  return ((pesos + unit / 2n) / unit) * unit;
}

/** Suma un margen en puntos básicos (100 = 1 %), redondeando hacia arriba. */
export function withSlippage(stroops: bigint, bps: number): bigint {
  return mulDiv(stroops, 10_000n + BigInt(bps), 10_000n, true);
}

/** Formato colombiano: 1234567.5 con 2 decimales → "1.234.567,50". */
export function formatStroops(stroops: bigint, decimals = 2): string {
  const rounded = roundStroops(stroops, decimals);
  const whole = rounded / STROOPS_PER_UNIT;
  const grouped = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  if (decimals === 0) return grouped;
  const frac = (rounded % STROOPS_PER_UNIT).toString().padStart(7, "0").slice(0, decimals);
  return `${grouped},${frac}`;
}

/**
 * Lo que la persona escribe → stroops. Acepta "35.000" (miles con punto) y "10,50" o "10.50"
 * (decimales). Con `decimals = 0` todo separador se toma como de miles.
 */
export function parseUserAmount(text: string, decimals: number): bigint | null {
  const t = text.replace(/[\s$]/g, "");
  if (!t || !/^[\d.,]+$/.test(t)) return null;
  let whole = t;
  let frac = "";
  if (decimals > 0) {
    const m = t.match(/^(.*)[.,](\d{1,2})$/);
    if (m && !(m[2].length === 3)) {
      whole = m[1];
      frac = m[2];
    }
  }
  whole = whole.replace(/[.,]/g, "");
  if (!/^\d+$/.test(whole)) return null;
  return toStroops(frac ? `${whole}.${frac}` : whole);
}
