import { describe, expect, it } from "vitest";
import { cumulativeSeries, dailyActivity, donationStats, sizeBuckets, toPesos } from "./donation-stats";
import type { Donation } from "./truway";

const USDC = 10_000_000n; // 1 dólar digital en stroops
const RATE = "4000";
const BOGOTA_OFFSET_MS = 5 * 3_600_000;

const donation = (usdc: number, at: string, from = "GAAA", txHash = `h-${at}-${usdc}`): Donation => ({
  from,
  amount: BigInt(Math.round(usdc * 1e7)),
  at,
  txHash,
});

describe("estadísticas de donaciones", () => {
  it("sin donaciones todo es cero y no inventa fechas", () => {
    expect(donationStats([])).toEqual({ count: 0, donors: 0, total: 0n, average: 0n, largest: 0n, lastAt: null });
  });

  it("cuenta, suma, promedia y encuentra la mayor y la más reciente", () => {
    const stats = donationStats([
      donation(10, "2026-12-05T15:00:00Z", "GA"),
      donation(30, "2026-12-05T17:00:00Z", "GB"),
      donation(5, "2026-12-05T16:00:00Z", "GA"),
    ]);
    expect(stats.count).toBe(3);
    expect(stats.total).toBe(45n * USDC);
    expect(stats.average).toBe(15n * USDC);
    expect(stats.largest).toBe(30n * USDC);
    expect(stats.donors).toBe(2); // GA donó dos veces
    expect(stats.lastAt).toBe("2026-12-05T17:00:00Z");
  });

  it("no cambia la lista que recibe", () => {
    const list = [donation(2, "2026-12-05T15:00:00Z"), donation(1, "2026-12-05T14:00:00Z")];
    const before = list.map((d) => d.txHash);
    donationStats(list);
    cumulativeSeries(list);
    expect(list.map((d) => d.txHash)).toEqual(before);
  });
});

describe("recaudado en el tiempo", () => {
  it("acumula en orden cronológico aunque lleguen desordenadas", () => {
    const series = cumulativeSeries([
      donation(30, "2026-12-05T17:00:00Z"),
      donation(10, "2026-12-05T15:00:00Z"),
      donation(5, "2026-12-05T16:00:00Z"),
    ]);
    expect(series.map((p) => p.total)).toEqual([10n * USDC, 15n * USDC, 45n * USDC]);
    expect(series.map((p) => p.at)).toEqual([
      Date.parse("2026-12-05T15:00:00Z"),
      Date.parse("2026-12-05T16:00:00Z"),
      Date.parse("2026-12-05T17:00:00Z"),
    ]);
  });

  it("sin donaciones no hay puntos", () => {
    expect(cumulativeSeries([])).toEqual([]);
  });
});

describe("tamaño de las donaciones", () => {
  it("las agrupa en cuatro rangos en pesos, con el monto redondeado como se muestra", () => {
    const buckets = sizeBuckets(
      [
        donation(2, "2026-12-05T15:00:00Z"), // $8.000
        donation(5, "2026-12-05T15:01:00Z"), // $20.000
        donation(12.4999, "2026-12-05T15:02:00Z"), // $49.999,6 → se ve $50.000
        donation(25, "2026-12-05T15:03:00Z"), // $100.000
        donation(40, "2026-12-05T15:04:00Z"), // $160.000
      ],
      RATE,
    );
    expect(buckets.map((b) => b.label)).toEqual(["Menos de $20.000", "$20.000 a $49.999", "$50.000 a $99.999", "$100.000 o más"]);
    expect(buckets.map((b) => b.count)).toEqual([1, 1, 1, 2]);
  });

  it("sin donaciones devuelve los cuatro rangos en cero", () => {
    expect(sizeBuckets([], RATE).map((b) => b.count)).toEqual([0, 0, 0, 0]);
  });
});

describe("pesos a partir de dólares digitales", () => {
  it("multiplica por la tasa del día", () => {
    expect(toPesos(2n * USDC, RATE)).toBe(8000n * USDC);
  });
});

describe("actividad de los últimos días", () => {
  // Mediodía del 5 de diciembre en Colombia.
  const now = Date.parse("2026-12-05T17:00:00Z");

  it("devuelve siempre 7 días, el último es hoy, aunque no haya donaciones", () => {
    const days = dailyActivity([], now);
    expect(days).toHaveLength(7);
    expect(days.every((d) => d.count === 0 && d.usdc === 0n)).toBe(true);
    expect(days[6].key - days[0].key).toBe(6);
  });

  it("cuenta cada donación en su día de Colombia, no en el día UTC", () => {
    const days = dailyActivity(
      [
        donation(10, "2026-12-05T16:00:00Z"), // 11:00 en Colombia, hoy
        donation(4, "2026-12-05T03:00:00Z"), // 22:00 del 4 de diciembre en Colombia: ayer
        donation(6, "2026-12-04T20:00:00Z"), // 15:00 del 4: ayer
        donation(1, "2026-11-20T12:00:00Z"), // fuera de la ventana
      ],
      now,
    );
    expect(days[6]).toMatchObject({ count: 1, usdc: 10n * USDC });
    expect(days[5]).toMatchObject({ count: 2, usdc: 10n * USDC });
    expect(days.reduce((n, d) => n + d.count, 0)).toBe(3);
  });

  it("cada día trae una etiqueta legible", () => {
    const days = dailyActivity([], now);
    expect(days[6].label).toMatch(/\d/);
    expect(new Set(days.map((d) => d.label)).size).toBe(7);
    expect(days[6].key).toBe(Math.floor((now - BOGOTA_OFFSET_MS) / 86_400_000));
  });
});
