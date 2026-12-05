import { STROOPS_PER_UNIT, formatStroops, fromStroops, mulDiv, parseUserAmount, pesosToUsdc, toStroops } from "../lib/amounts";
import { copPerUsd } from "../lib/rates";
import { h } from "./dom";

const PRESETS = [20_000n, 50_000n, 100_000n];
const DEFAULT = 50_000n;

/** Dólares digitales → pesos, redondeado al millar más cercano (mínimo $1.000). */
function usdcToCopThousands(usdc: string, rate: string): bigint {
  const pesos = mulDiv(toStroops(usdc), toStroops(rate), STROOPS_PER_UNIT) / STROOPS_PER_UNIT;
  const rounded = ((pesos + 500n) / 1000n) * 1000n;
  return rounded > 0n ? rounded : 1000n;
}

const pesos = (units: bigint) => `$${formatStroops(units * STROOPS_PER_UNIT, 0)}`;

/**
 * Monto en pesos que se escribe libremente desde el inicio, con atajos ($20.000, $50.000, $100.000)
 * que solo rellenan el campo. Avisa con el monto en dólares digitales (formato Stellar) y la
 * etiqueta en pesos ("$50.000"). Con `suggestedUsdc`, ese monto va primero con la etiqueta
 * "sugerido" y arranca escrito; con null, el campo arranca en $50.000.
 */
export function amountPicker(suggestedUsdc: string | null, onChange: (usdc: string | null, label: string) => void): HTMLElement {
  let rate = "3440";
  let touched = false; // si la persona ya escribió o eligió algo, no se le cambia el monto
  const input = h("input", {
    class: "field amount-input",
    inputmode: "numeric",
    placeholder: "$0",
    autocomplete: "off",
    "aria-label": "Monto a donar en pesos",
    value: pesos(DEFAULT),
  });
  const equiv = h("p", { class: "muted", "aria-live": "polite" }, "");
  const chips = h("div", { class: "chips", role: "group", "aria-label": "Montos sugeridos" });

  const currentCop = () => parseUserAmount(input.value, 0);

  const emit = () => {
    const cop = currentCop();
    if (!cop || cop <= 0n) {
      equiv.textContent = "Escribe cuánto quieres donar";
      onChange(null, "");
      return;
    }
    const usdc = pesosToUsdc(cop, rate);
    equiv.textContent = `≈ ${formatStroops(usdc)} dólares digitales (USDC)`;
    onChange(fromStroops(usdc), `$${formatStroops(cop, 0)}`);
  };

  /** Marca el atajo que coincide con lo escrito; los botones no se recrean, así el foco no se pierde. */
  const syncChips = () => {
    const cop = currentCop();
    for (const chip of Array.from(chips.children) as HTMLElement[]) {
      chip.setAttribute("aria-pressed", String(cop !== null && chip.dataset.pesos === String(cop / STROOPS_PER_UNIT)));
    }
  };

  const suggestedPesos = () => (suggestedUsdc ? usdcToCopThousands(suggestedUsdc, rate) : null);

  const drawChips = () => {
    const suggested = suggestedPesos();
    const values = suggested ? [suggested, ...PRESETS.filter((p) => p !== suggested)] : PRESETS;
    chips.replaceChildren(
      ...values.map((v) => {
        const chip = h("button", { class: "chip", type: "button", "aria-pressed": "false", "data-pesos": String(v) }, pesos(v), v === suggested ? h("small", {}, "sugerido") : null);
        chip.addEventListener("click", () => {
          touched = true;
          input.value = pesos(v);
          syncChips();
          emit();
        });
        return chip;
      }),
    );
    syncChips();
  };

  input.addEventListener("focus", () => input.select()); // el monto ya puesto se reemplaza con solo escribir
  input.addEventListener("input", () => {
    touched = true;
    // Separador de miles mientras se escribe: 150000 se ve como $150.000.
    const cop = currentCop();
    if (cop) input.value = pesos(cop / STROOPS_PER_UNIT);
    syncChips();
    emit();
  });

  void copPerUsd().then((r) => {
    rate = r.copPerUsd;
    if (r.estimated) equiv.dataset.estimated = "true";
    const suggested = suggestedPesos();
    if (!touched && suggested) input.value = pesos(suggested);
    drawChips();
    emit();
  });
  const first = suggestedPesos();
  if (first) input.value = pesos(first);
  drawChips();
  emit();
  return h("section", { class: "picker" }, h("h2", {}, "¿Cuánto quieres donar?"), input, chips, equiv);
}
