import { STROOPS_PER_UNIT, mulDiv, roundPesos, toStroops } from "./amounts";
import type { Donation } from "./truway";

/** Dólares digitales (stroops) → pesos (stroops de pesos), con la tasa del día. */
export const toPesos = (usdc: bigint, rate: string): bigint => mulDiv(usdc, toStroops(rate), STROOPS_PER_UNIT);

export interface DonationStats {
  count: number;
  /** Personas distintas: una misma cuenta que dona dos veces cuenta una vez. */
  donors: number;
  total: bigint;
  average: bigint;
  largest: bigint;
  /** Fecha ISO de la donación más reciente, o null si no hay. */
  lastAt: string | null;
}

export function donationStats(donations: readonly Donation[]): DonationStats {
  if (donations.length === 0) return { count: 0, donors: 0, total: 0n, average: 0n, largest: 0n, lastAt: null };
  const total = donations.reduce((sum, d) => sum + d.amount, 0n);
  const largest = donations.reduce((max, d) => (d.amount > max ? d.amount : max), 0n);
  const last = donations.reduce((latest, d) => (Date.parse(d.at) > Date.parse(latest.at) ? d : latest));
  return {
    count: donations.length,
    donors: new Set(donations.map((d) => d.from)).size,
    total,
    average: total / BigInt(donations.length),
    largest,
    lastAt: last.at,
  };
}

export interface SeriesPoint {
  /** Milisegundos desde 1970. */
  at: number;
  /** Total acumulado hasta ese momento, en stroops de dólares digitales. */
  total: bigint;
}

/** Lo recaudado a lo largo del tiempo, de la primera donación a la última. */
export function cumulativeSeries(donations: readonly Donation[]): SeriesPoint[] {
  let running = 0n;
  return [...donations]
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at))
    .map((d) => {
      running += d.amount;
      return { at: Date.parse(d.at), total: running };
    });
}

export interface SizeBucket {
  label: string;
  count: number;
}

/** Límites de los rangos, en pesos. */
const SIZE_EDGES = [20_000n, 50_000n, 100_000n];
const SIZE_LABELS = ["Menos de $20.000", "$20.000 a $49.999", "$50.000 a $99.999", "$100.000 o más"];

/**
 * Cuántas donaciones hay en cada rango de monto. Se redondea al millar antes de clasificar, igual
 * que lo que se muestra: una donación de $50.000 no cae en el rango de abajo por unos centavos de tasa.
 */
export function sizeBuckets(donations: readonly Donation[], rate: string): SizeBucket[] {
  const counts = SIZE_LABELS.map(() => 0);
  for (const d of donations) {
    const pesos = roundPesos(toPesos(d.amount, rate), 1000n) / STROOPS_PER_UNIT;
    const index = SIZE_EDGES.findIndex((edge) => pesos < edge);
    counts[index === -1 ? SIZE_EDGES.length : index] += 1;
  }
  return SIZE_LABELS.map((label, i) => ({ label, count: counts[i] }));
}

export interface DayActivity {
  /** Número de día en hora de Colombia (consecutivos). */
  key: number;
  label: string;
  count: number;
  usdc: bigint;
}

const DAY_MS = 86_400_000;
const BOGOTA_OFFSET_MS = 5 * 3_600_000; // Colombia es UTC-5 todo el año
const dayLabel = new Intl.DateTimeFormat("es-CO", { weekday: "short", day: "numeric", timeZone: "America/Bogota" });
const dayKey = (ms: number) => Math.floor((ms - BOGOTA_OFFSET_MS) / DAY_MS);

/** Donaciones por día en los últimos `days` días (el último es hoy), contadas en hora de Colombia. */
export function dailyActivity(donations: readonly Donation[], nowMs: number, days = 7): DayActivity[] {
  const today = dayKey(nowMs);
  const series: DayActivity[] = Array.from({ length: days }, (_, i) => {
    const key = today - (days - 1 - i);
    const midday = key * DAY_MS + BOGOTA_OFFSET_MS + DAY_MS / 2;
    return { key, label: dayLabel.format(midday), count: 0, usdc: 0n };
  });
  for (const d of donations) {
    const day = series.find((s) => s.key === dayKey(Date.parse(d.at)));
    if (day) {
      day.count += 1;
      day.usdc += d.amount;
    }
  }
  return series;
}
