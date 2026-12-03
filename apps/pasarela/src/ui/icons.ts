// Iconos SVG propios (trazo simple, heredan el color del texto). Sin librerías ni emojis.
const NS = "http://www.w3.org/2000/svg";

const PATHS = {
  /** Corazón: quien dona. */
  donar:
    "M12 20.5C6 16.5 3 13 3 9.5 3 7 5 5 7.5 5c1.7 0 3.3.9 4.5 2.6C13.2 5.9 14.8 5 16.5 5 19 5 21 7 21 9.5c0 3.5-3 7-9 11z",
  /** Dos flechas cruzadas: la conversión automática. */
  convertir: "M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4",
  /** Edificio con columnas: la fundación que recibe. */
  fundacion: "M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18",
} as const;

export type IconName = keyof typeof PATHS;

export function icon(name: IconName, size = 28): SVGSVGElement {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("width", String(size));
  svg.setAttribute("height", String(size));
  svg.setAttribute("fill", "none");
  svg.setAttribute("stroke", "currentColor");
  svg.setAttribute("stroke-width", "1.8");
  svg.setAttribute("stroke-linecap", "round");
  svg.setAttribute("stroke-linejoin", "round");
  svg.setAttribute("aria-hidden", "true");
  const path = document.createElementNS(NS, "path");
  path.setAttribute("d", PATHS[name]);
  svg.append(path);
  return svg;
}
