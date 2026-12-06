// Tasa COP por USD para convertir los pesos que escribe la persona a dólares digitales (USDC).
// Primero la TRM oficial que certifica la Superintendencia Financiera (datos abiertos del Gobierno);
// si no responde, una tasa del mercado; y si tampoco, un valor de respaldo marcado como estimado.
import { formatStroops, toStroops } from "./amounts";

const TRM_SOURCE = "https://www.datos.gov.co/resource/32sa-8pi3.json?$order=vigenciadesde%20DESC&$limit=5";
const MARKET_SOURCE = "https://open.er-api.com/v6/latest/USD";
/** Tasa de respaldo si no responde ninguna fuente; la UI la muestra como estimada. */
export const FALLBACK_RATE = "3520"; // cerca de la TRM de diciembre de 2026
const CACHE_KEY = "mxt.rate.cop";
const TRM_KEY = "mxt.trm";
const TEN_MINUTES = 10 * 60 * 1000;

export interface Rate {
  copPerUsd: string;
  source: string;
  /** true si no se pudo consultar y se usa el respaldo: la UI debe decir "estimada". */
  estimated: boolean;
  /** true si es la TRM oficial vigente hoy. */
  official?: boolean;
}

interface TrmRow {
  valor?: string;
  vigenciadesde?: string;
  vigenciahasta?: string;
}

/** Fecha de hoy en Colombia (AAAA-MM-DD), que es la que usa la TRM. */
const todayInColombia = (now: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Bogota" }).format(now);

/** La fila de la TRM cuyo periodo incluye la fecha de hoy en Colombia, si la hay. */
function rowForToday(rows: TrmRow[], now: Date): TrmRow | undefined {
  if (!Array.isArray(rows)) return undefined;
  const today = todayInColombia(now);
  return rows.find((r) => (r.vigenciadesde ?? "").slice(0, 10) <= today && today <= (r.vigenciahasta ?? "").slice(0, 10));
}

/** La TRM vigente hoy: la fila cuyo periodo incluye la fecha de hoy en Colombia. */
export function currentTrm(rows: TrmRow[], now = new Date()): string | null {
  const value = Number(rowForToday(rows, now)?.valor);
  return value > 0 ? value.toFixed(2) : null;
}

const official = (copPerUsd: string): Rate => ({ copPerUsd, source: "TRM oficial", estimated: false, official: true });

/** La TRM ya consultada en este navegador, si todavía rige hoy. */
function savedTrm(now: Date): string | null {
  try {
    const { trm, until } = (JSON.parse(localStorage.getItem(TRM_KEY) ?? "null") ?? {}) as { trm?: unknown; until?: unknown };
    const valid = typeof trm === "string" && Number(trm) > 0 && typeof until === "string";
    return valid && todayInColombia(now) <= until ? trm : null;
  } catch {
    return null;
  }
}

async function officialTrm(): Promise<Rate> {
  // La TRM no cambia mientras rige: la que ya se consultó sirve hasta que vence, aunque se cierre
  // la pestaña. Así la demo no depende de que datos.gov.co responda en ese momento.
  const now = new Date();
  const saved = savedTrm(now);
  if (saved) return official(saved);
  // datos.gov.co suele responder en menos de 1 s, pero a veces tarda varios: se le da más margen.
  const res = await fetch(TRM_SOURCE, { signal: AbortSignal.timeout(6000) });
  const rows = (await res.json()) as TrmRow[];
  const trm = currentTrm(rows, now);
  if (!trm) throw new Error("sin TRM vigente");
  localStorage.setItem(TRM_KEY, JSON.stringify({ trm, until: rowForToday(rows, now)!.vigenciahasta!.slice(0, 10) }));
  return official(trm);
}

async function marketRate(): Promise<Rate> {
  const res = await fetch(MARKET_SOURCE, { signal: AbortSignal.timeout(4000) });
  const data = (await res.json()) as { rates?: Record<string, number> };
  const cop = data.rates?.COP;
  if (!cop || cop <= 0) throw new Error("sin COP");
  return { copPerUsd: cop.toFixed(2), source: "open.er-api.com", estimated: false };
}

/** Consulta en curso: varias partes de una pantalla piden la tasa a la vez y comparten una sola. */
let inFlight: Promise<Rate> | null = null;

export async function copPerUsd(): Promise<Rate> {
  const cached = sessionStorage.getItem(CACHE_KEY);
  if (cached) {
    const { at, rate } = JSON.parse(cached) as { at: number; rate: Rate };
    if (Date.now() - at < TEN_MINUTES) return rate;
  }
  inFlight ??= fetchRate().finally(() => (inFlight = null));
  return inFlight;
}

async function fetchRate(): Promise<Rate> {
  for (const source of [officialTrm, marketRate]) {
    try {
      const rate = await source();
      sessionStorage.setItem(CACHE_KEY, JSON.stringify({ at: Date.now(), rate }));
      return rate;
    } catch {
      // sigue con la siguiente fuente
    }
  }
  return { copPerUsd: FALLBACK_RATE, source: "valor de respaldo", estimated: true };
}

/** La tasa explicada en pantalla: de dónde sale y cuántos pesos vale un dólar. */
export function describeRate(rate: Rate): string {
  const value = `$${formatStroops(toStroops(rate.copPerUsd), 2)} por dólar`;
  if (rate.official) return `Tasa: TRM oficial de hoy, ${value}`;
  if (rate.estimated) return `Tasa estimada: ${value} (no pudimos consultar la de hoy)`;
  return `Tasa del mercado de hoy: ${value}`;
}
