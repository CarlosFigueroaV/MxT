// Matemática de las gráficas del panel: escalas y trazos SVG. Sin DOM, para poder probarla.

export interface Point {
  x: number;
  y: number;
}

/** Un decimal basta para pantalla y mantiene corto el atributo `d` del SVG. */
const n = (value: number): number => Math.round(value * 10) / 10;

/** Máximo "redondo" para el eje: el siguiente 1, 2, 2,5, 5 o 10 de su orden de magnitud. */
const NICE_STEPS = [1, 2, 2.5, 5, 10];

export function niceMax(value: number): number {
  if (!(value > 0)) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const fraction = value / magnitude;
  const nice = NICE_STEPS.find((step) => fraction <= step) ?? 10;
  return nice * magnitude;
}

/** Convierte valores del dominio al rango. Con un dominio de un solo valor lo deja en el centro. */
export function scaleLinear(domain: readonly [number, number], range: readonly [number, number]): (value: number) => number {
  const [d0, d1] = domain;
  const [r0, r1] = range;
  if (d0 === d1) return () => (r0 + r1) / 2;
  return (value) => r0 + ((value - d0) / (d1 - d0)) * (r1 - r0);
}

/**
 * Línea en escalón: cada donación sube el total de golpe y se mantiene plano hasta la siguiente,
 * y de la última hasta `endX`. Es la forma honesta de mostrar un acumulado que solo cambia con eventos.
 */
export function stepPath(points: readonly Point[], endX: number): string {
  if (points.length === 0) return "";
  const [first, ...rest] = points;
  const steps = rest.map((p) => `H${n(p.x)} V${n(p.y)}`).join(" ");
  return [`M${n(first.x)} ${n(first.y)}`, steps, `H${n(endX)}`].filter(Boolean).join(" ");
}

/** El mismo trazo cerrado contra la base del gráfico, para rellenarlo. */
export function areaPath(points: readonly Point[], endX: number, baseY: number): string {
  const line = stepPath(points, endX);
  return line ? `${line} V${n(baseY)} H${n(points[0].x)} Z` : "";
}

/** Número con un decimal máximo y coma: 1.5 → "1,5", 2 → "2". */
const trimmed = (value: number): string => String(Math.round(value * 10) / 10).replace(".", ",");

/** Etiqueta corta de un monto en pesos para los ejes: $800, $50 mil, $1,5 M. */
export function compactPesos(value: number): string {
  if (value >= 1_000_000) return `$${trimmed(value / 1_000_000)} M`;
  if (value >= 1_000) return `$${trimmed(value / 1_000)} mil`;
  return `$${Math.round(value)}`;
}
