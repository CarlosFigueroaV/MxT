import { STROOPS_PER_UNIT, formatStroops, fromStroops, mulDiv, parseUserAmount, pesosToUsdc, toStroops } from "../lib/amounts";
import { FALLBACK_RATE, copPerUsd } from "../lib/rates";
import { h } from "./dom";

/** Dólares digitales → pesos, redondeado al millar más cercano (mínimo $1.000). */
function usdcToCopThousands(usdc: string, rate: string): bigint {
  const pesos = mulDiv(toStroops(usdc), toStroops(rate), STROOPS_PER_UNIT) / STROOPS_PER_UNIT;
  const rounded = ((pesos + 500n) / 1000n) * 1000n;
  return rounded > 0n ? rounded : 1000n;
}

const pesos = (units: bigint) => `$${formatStroops(units * STROOPS_PER_UNIT, 0)}`;

/**
 * Monto en pesos que la persona escribe con total libertad: un solo campo grande, vacío al
 * empezar, sin atajos ni etiquetas. Debajo avisa cuánto son en dólares digitales (formato
 * Stellar). Solo si el enlace trae un monto fijo (`suggestedUsdc`) el campo arranca con él escrito.
 */
export function amountPicker(suggestedUsdc: string | null, onChange: (usdc: string | null, label: string) => void): HTMLElement {
  let rate = FALLBACK_RATE;
  let touched = false; // si la persona ya escribió algo, no se le cambia el monto
  const input = h("input", {
    class: "field amount-input",
    inputmode: "numeric",
    placeholder: "$0",
    autocomplete: "off",
    "aria-label": "Monto a donar en pesos",
  });
  const equiv = h("p", { class: "muted", "aria-live": "polite" }, "");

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

  const suggestedPesos = () => (suggestedUsdc ? usdcToCopThousands(suggestedUsdc, rate) : null);

  input.addEventListener("focus", () => input.select()); // lo ya escrito se reemplaza con solo escribir
  input.addEventListener("input", () => {
    touched = true;
    // Separador de miles mientras se escribe: 150000 se ve como $150.000.
    const cop = currentCop();
    if (cop) input.value = pesos(cop / STROOPS_PER_UNIT);
    emit();
  });

  void copPerUsd().then((r) => {
    rate = r.copPerUsd;
    if (r.estimated) equiv.dataset.estimated = "true";
    const suggested = suggestedPesos();
    if (!touched && suggested) input.value = pesos(suggested);
    emit();
  });
  const first = suggestedPesos();
  if (first) input.value = pesos(first);
  emit();
  return h("section", { class: "picker" }, h("h2", {}, "¿Cuánto quieres donar?"), input, equiv);
}
