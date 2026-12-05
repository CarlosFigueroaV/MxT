import { describe, expect, it } from "vitest";
import { areaPath, compactPesos, niceMax, scaleLinear, stepPath } from "./chart-geometry";

describe("etiquetas cortas para los ejes", () => {
  it("abrevia miles y millones con coma decimal", () => {
    expect(compactPesos(0)).toBe("$0");
    expect(compactPesos(800)).toBe("$800");
    expect(compactPesos(50_000)).toBe("$50 mil");
    expect(compactPesos(1_500)).toBe("$1,5 mil");
    expect(compactPesos(2_000_000)).toBe("$2 M");
    expect(compactPesos(1_500_000)).toBe("$1,5 M");
  });
});

describe("máximo redondo del eje", () => {
  it("sube al siguiente 1, 2, 5 o 10 de su orden de magnitud", () => {
    expect(niceMax(7)).toBe(10);
    expect(niceMax(50_000)).toBe(50_000);
    expect(niceMax(50_001)).toBe(100_000);
    expect(niceMax(150_000)).toBe(200_000);
    expect(niceMax(225_000)).toBe(250_000); // 2,5 evita que el eje salte al doble y aplaste la gráfica
    expect(niceMax(1_200_000)).toBe(2_000_000);
  });

  it("con cero o valores negativos devuelve 1 para no dividir entre cero", () => {
    expect(niceMax(0)).toBe(1);
    expect(niceMax(-5)).toBe(1);
  });
});

describe("escala lineal", () => {
  it("convierte del dominio al rango", () => {
    const x = scaleLinear([0, 100], [10, 210]);
    expect(x(0)).toBe(10);
    expect(x(50)).toBe(110);
    expect(x(100)).toBe(210);
  });

  it("acepta un rango invertido (el eje vertical crece hacia arriba)", () => {
    const y = scaleLinear([0, 10], [200, 0]);
    expect(y(0)).toBe(200);
    expect(y(10)).toBe(0);
  });

  it("si el dominio es un solo valor (una donación) lo centra en vez de dar NaN", () => {
    const x = scaleLinear([5, 5], [0, 100]);
    expect(x(5)).toBe(50);
  });
});

describe("trazo en escalón", () => {
  const points = [
    { x: 10, y: 100 },
    { x: 50, y: 60 },
    { x: 90, y: 20 },
  ];

  it("sube de golpe en cada donación y sigue plano hasta el final", () => {
    expect(stepPath(points, 150)).toBe("M10 100 H50 V60 H90 V20 H150");
  });

  it("con un solo punto dibuja una línea plana hasta el final", () => {
    expect(stepPath([{ x: 10, y: 100 }], 150)).toBe("M10 100 H150");
  });

  it("sin puntos no dibuja nada", () => {
    expect(stepPath([], 150)).toBe("");
  });

  it("el área cierra el trazo contra la base del gráfico", () => {
    expect(areaPath(points, 150, 120)).toBe("M10 100 H50 V60 H90 V20 H150 V120 H10 Z");
  });

  it("redondea los decimales para no inflar el SVG", () => {
    expect(stepPath([{ x: 10.123456, y: 1.987654 }], 20.5551)).toBe("M10.1 2 H20.6");
  });
});
