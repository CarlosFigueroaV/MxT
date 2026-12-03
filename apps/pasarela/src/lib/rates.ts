// Tasa de referencia COP por USD, solo para mostrar "≈ $35.000" junto a los dólares digitales.
const SOURCE = "https://open.er-api.com/v6/latest/USD";
const FALLBACK = "3440";
const CACHE_KEY = "mxt.rate.cop";
const TEN_MINUTES = 10 * 60 * 1000;

export interface Rate {
  copPerUsd: string;
  source: string;
  /** true si no se pudo consultar y se usa el respaldo: la UI debe decir "estimada". */
  estimated: boolean;
}

export async function copPerUsd(): Promise<Rate> {
  const cached = sessionStorage.getItem(CACHE_KEY);
  if (cached) {
    const { at, rate } = JSON.parse(cached) as { at: number; rate: Rate };
    if (Date.now() - at < TEN_MINUTES) return rate;
  }
  try {
    const res = await fetch(SOURCE, { signal: AbortSignal.timeout(4000) });
    const data = (await res.json()) as { rates?: Record<string, number> };
    const cop = data.rates?.COP;
    if (!cop || cop <= 0) throw new Error("sin COP");
    const rate: Rate = { copPerUsd: cop.toFixed(2), source: "open.er-api.com", estimated: false };
    sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), rate }));
    return rate;
  } catch {
    return { copPerUsd: FALLBACK, source: "valor de respaldo", estimated: true };
  }
}
