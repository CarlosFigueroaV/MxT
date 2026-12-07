import { GATEWAY_REFERENCE, POLLAR_FEE, breakEvenCop, costTable } from "../lib/costs";
import { h } from "./dom";

const SAMPLE_AMOUNTS = ["20000", "100000", "500000"];
const pesos = (n: number) => `$${Math.round(n).toLocaleString("es-CO")}`;

/**
 * Tabla de costos reales: lo que cuesta donar por esta pasarela (comisión fija de Pollar) frente
 * a lo que cobraría una pasarela tradicional por porcentaje (Wompi/Nequi), para unos montos de
 * ejemplo. Cifras con fuente citada, no inventadas: ver src/lib/costs.ts.
 */
export function costComparison(): HTMLElement {
  const rows = costTable(SAMPLE_AMOUNTS);
  const table = h("table", { class: "cost-table" },
    h("thead", {},
      h("tr", {},
        h("th", {}, "Donación"),
        h("th", {}, "Esta pasarela"),
        ...GATEWAY_REFERENCE.rates.map((r) => h("th", {}, r.method)))),
    h("tbody", {},
      ...rows.map((row) =>
        // Cada celda lleva el nombre de su columna: en el celular la tabla se apila y lo muestra al lado.
        h("tr", {},
          h("td", { "data-label": "Donación" }, pesos(Number(row.cop))),
          h("td", { class: "cost-ours", "data-label": "Esta pasarela" }, `${pesos(row.ours)} (${row.oursPct.toFixed(1).replace(".", ",")} %)`),
          ...row.gateway.map((g) => h("td", { "data-label": g.method }, `${pesos(g.cop)} (${g.pct.toFixed(2).replace(".", ",")} %)`))))));

  return h("div", { class: "cost-comparison" },
    h("h3", {}, "Cuánto cuesta donar"),
    h("p", { class: "muted" },
      `Esta pasarela cobra una comisión fija (${POLLAR_FEE.pct} % + $${POLLAR_FEE.fixedCop} COP por depósito), así que entre más grande la donación, menor es el porcentaje. `,
      h("a", { href: GATEWAY_REFERENCE.source, target: "_blank", rel: "noopener" }, `${GATEWAY_REFERENCE.name} cobra por porcentaje`),
      ", con IVA incluido."),
    h("p", { class: "muted" },
      `Por debajo de unos ${pesos(breakEvenCop())}, una pasarela por porcentaje cobra menos. Desde ahí, esta sale más barata, y cada donación queda además en un registro público.`),
    table);
}
