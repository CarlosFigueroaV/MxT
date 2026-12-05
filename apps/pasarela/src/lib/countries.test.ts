import { describe, expect, it } from "vitest";
import { COUNTRIES, countryName } from "./countries";

describe("países para elegir", () => {
  it("cada país tiene un código de dos letras y un nombre, sin repetidos", () => {
    const codes = COUNTRIES.map((c) => c.code);
    expect(new Set(codes).size).toBe(codes.length);
    for (const c of COUNTRIES) {
      expect(c.code).toMatch(/^[A-Z]{2}$/);
      expect(c.name.length).toBeGreaterThan(2);
    }
  });

  it("incluye Colombia y una opción para otro país", () => {
    expect(countryName("CO")).toBe("Colombia");
    expect(COUNTRIES.some((c) => c.name === "Otro país")).toBe(true);
  });

  it("un código desconocido no devuelve nada", () => {
    expect(countryName("XX")).toBeNull();
    expect(countryName("")).toBeNull();
  });

  it("van en orden alfabético, con Otro país al final", () => {
    const names = COUNTRIES.slice(0, -1).map((c) => c.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "es")));
    expect(COUNTRIES.at(-1)!.name).toBe("Otro país");
  });
});
