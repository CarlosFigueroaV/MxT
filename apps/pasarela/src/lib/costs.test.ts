import { describe, expect, it } from "vitest";
import { GATEWAY_REFERENCE, POLLAR_FEE, breakEvenCop, costTable } from "./costs";

describe("tabla de costos: esta pasarela frente a una tradicional", () => {
  it("cobra una comisión fija (1 % + 400 COP) sin importar el monto", () => {
    const got = costTable(["20000", "100000"]);
    const c20 = got.find((r) => r.cop === "20000")!;
    const c100 = got.find((r) => r.cop === "100000")!;
    expect(c20.ours).toBe(600); // 1% de 20.000 + 400
    expect(c100.ours).toBe(1400); // 1% de 100.000 + 400
  });

  it("el porcentaje baja mientras más grande es la donación", () => {
    const got = costTable(["20000", "200000"]);
    const small = got.find((r) => r.cop === "20000")!;
    const big = got.find((r) => r.cop === "200000")!;
    expect(small.oursPct).toBeGreaterThan(big.oursPct);
  });

  it("compara contra las tarifas publicadas de Wompi/Nequi, con su fuente", () => {
    const got = costTable(["100000"])[0];
    expect(got.gateway.length).toBeGreaterThan(0);
    expect(got.gateway[0].cop).toBeGreaterThan(0);
    expect(GATEWAY_REFERENCE.source).toContain("nequi.com.co");
  });

  it("documenta de dónde sale la comisión de Pollar", () => {
    expect(POLLAR_FEE.pct).toBe(1);
    expect(POLLAR_FEE.fixedCop).toBe(400);
  });

  it("sale más barata que Nequi o Bancolombia desde unos $51.000, y no antes", () => {
    expect(breakEvenCop()).toBe(51_000);
    const [below, above] = costTable(["50000", "52000"]);
    expect(below!.ours).toBeGreaterThan(below!.gateway[0]!.cop);
    expect(above!.ours).toBeLessThan(above!.gateway[0]!.cop);
  });
});
