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
  // Los del panel de la fundación (Mi fundación).
  home: "M3 11 12 3l9 8M5 10v10h5v-6h4v6h5V10",
  plus: "M12 5v14M5 12h14",
  key: "M14 10a4 4 0 1 0-4 4M10.5 13.5 4 20v2h3v-2h2v-2h2l2-2",
  logout: "M9 21H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h4M16 17l5-5-5-5M21 12H9",
  wallet: "M3 7a2 2 0 0 1 2-2h13v3M3 7v11a2 2 0 0 0 2 2h14a1 1 0 0 0 1-1V9a1 1 0 0 0-1-1H5a2 2 0 0 1-2-2M16 14h2",
  flag: "M5 21V4M5 4h12l-2 4 2 4H5",
  heart: "M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z",
  users: "M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20M10 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7M20 20v-1.5a3.5 3.5 0 0 0-2.5-3.3M15.5 4.2a3.5 3.5 0 0 1 0 6.6",
  pulse: "M3 12h4l3-8 4 16 3-8h4",
  folder: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
} as const;

export type IconName = keyof typeof PATHS;
export const ICON_NAMES = Object.keys(PATHS) as IconName[];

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
  svg.setAttribute("focusable", "false");
  const path = document.createElementNS(NS, "path");
  path.setAttribute("d", PATHS[name]);
  svg.append(path);
  return svg;
}
