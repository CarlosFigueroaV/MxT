// @vitest-environment happy-dom
import { describe, expect, it } from "vitest";
import { costComparison } from "./cost-comparison";

describe("comparación de costos frente a una pasarela tradicional", () => {
  it("muestra el costo de esta pasarela y de Wompi/Nequi para varios montos", () => {
    const el = costComparison();
    expect(el.textContent).toContain("20.000");
    expect(el.textContent).toContain("600"); // 1% de 20.000 + 400
    expect(el.textContent).toContain("Wompi");
  });

  it("cita la fuente de las tarifas de Wompi/Nequi", () => {
    const el = costComparison();
    const link = el.querySelector("a[href*='nequi.com.co']");
    expect(link).not.toBeNull();
  });

  it("cada celda dice su columna, para apilar la tabla en el celular", () => {
    const cells = [...costComparison().querySelectorAll("tbody tr:first-child td")];
    expect(cells.map((td) => td.getAttribute("data-label"))).toEqual(["Donación", "Esta pasarela", "Nequi o Bancolombia", "Tarjeta", "PSE de otros bancos"]);
  });

  it("dice con honestidad desde qué monto sale más barata que Nequi o Bancolombia", () => {
    // 400 / (1,5 % × 1,19 − 1 %) = 50.955 → $51.000.
    expect(costComparison().textContent).toContain("Por debajo de unos $51.000, una pasarela por porcentaje cobra menos");
  });

  it("explica que la comisión de esta pasarela es fija (1 % + 400 COP)", () => {
    const el = costComparison();
    expect(el.textContent).toMatch(/1 ?%.*400|400.*1 ?%/);
  });
});
