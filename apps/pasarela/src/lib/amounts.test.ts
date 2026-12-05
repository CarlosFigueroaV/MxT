import { describe, expect, it } from "vitest";
import {
  STROOPS_PER_UNIT,
  formatStroops,
  fromStroops,
  mulDiv,
  parseUserAmount,
  pesosToUsdc,
  roundPesos,
  roundStroops,
  toStroops,
  withSlippage,
} from "./amounts";

describe("montos en stroops", () => {
  it("convierte ida y vuelta sin perder decimales", () => {
    expect(toStroops("10.5")).toBe(105_000_000n);
    expect(toStroops("0.0000001")).toBe(1n);
    expect(fromStroops(105_000_000n)).toBe("10.5");
    expect(fromStroops(toStroops("123.4567891"))).toBe("123.4567891");
    expect(fromStroops(0n)).toBe("0");
  });

  it("rechaza montos que Stellar no acepta", () => {
    expect(() => toStroops("1.12345678")).toThrow();
    expect(() => toStroops("-1")).toThrow();
    expect(() => toStroops("1e5")).toThrow();
  });

  it("redondea a centavos", () => {
    expect(roundStroops(toStroops("10.175"), 2)).toBe(toStroops("10.18"));
    expect(roundStroops(toStroops("10.171"), 2)).toBe(toStroops("10.17"));
    expect(roundStroops(toStroops("10.171"), 2, true)).toBe(toStroops("10.18"));
  });

  it("aplica el margen de cotización hacia arriba", () => {
    expect(withSlippage(toStroops("100"), 100)).toBe(toStroops("101"));
    expect(mulDiv(10n, 1n, 3n, true)).toBe(4n);
  });

  it("formatea como en Colombia", () => {
    expect(formatStroops(toStroops("1234567.5"))).toBe("1.234.567,50");
    expect(formatStroops(toStroops("35000"), 0)).toBe("35.000");
  });

  it("entiende lo que escribe la persona", () => {
    expect(parseUserAmount("35.000", 0)).toBe(toStroops("35000"));
    expect(parseUserAmount("$ 35.000", 0)).toBe(toStroops("35000"));
    expect(parseUserAmount("10,50", 2)).toBe(toStroops("10.5"));
    expect(parseUserAmount("10.5", 2)).toBe(toStroops("10.5"));
    expect(parseUserAmount("1.000", 2)).toBe(toStroops("1000"));
    expect(parseUserAmount("abc", 2)).toBeNull();
    expect(parseUserAmount("", 2)).toBeNull();
  });
});

describe("pesos que salen de convertir dólares digitales", () => {
  it("redondea a los $100 más cercanos para no mostrar ruido de la conversión", () => {
    expect(roundPesos(toStroops("20021"))).toBe(toStroops("20000"));
    expect(roundPesos(toStroops("20049"))).toBe(toStroops("20000"));
    expect(roundPesos(toStroops("20050"))).toBe(toStroops("20100"));
    expect(roundPesos(toStroops("50020.8"))).toBe(toStroops("50000"));
  });

  it("deja igual lo que ya es un múltiplo", () => {
    expect(roundPesos(toStroops("1250000"))).toBe(toStroops("1250000"));
    expect(roundPesos(0n)).toBe(0n);
  });

  it("acepta otro paso", () => {
    expect(roundPesos(toStroops("20021"), 1000n)).toBe(toStroops("20000"));
  });
});

describe("de pesos a dólares digitales", () => {
  const RATE = "3466.12";

  it("no suma centavos de más: lo donado vale los pesos elegidos", () => {
    const pesos = toStroops("50000");
    const usdc = pesosToUsdc(pesos, RATE);
    // Ni un stroop de más: con uno menos ya no alcanzaría para los pesos elegidos.
    expect(mulDiv(usdc, toStroops(RATE), STROOPS_PER_UNIT)).toBeGreaterThanOrEqual(pesos);
    expect(mulDiv(usdc - 1n, toStroops(RATE), STROOPS_PER_UNIT)).toBeLessThan(pesos);
  });

  it("al volver a pesos y redondear sale el monto elegido", () => {
    for (const elegido of ["20000", "50000", "100000", "12345"]) {
      const volver = mulDiv(pesosToUsdc(toStroops(elegido), RATE), toStroops(RATE), STROOPS_PER_UNIT);
      expect(roundPesos(volver, 1n)).toBe(toStroops(elegido));
    }
  });
});
