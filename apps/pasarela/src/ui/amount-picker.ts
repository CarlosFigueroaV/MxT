import { STROOPS_PER_UNIT, formatStroops, fromStroops, mulDiv, parseUserAmount, roundStroops, toStroops } from "../lib/amounts";
import { copPerUsd } from "../lib/rates";
import { h } from "./dom";

const PRESETS = [20_000n, 50_000n, 100_000n];
const DEFAULT = 50_000n;

/** Pesos → dólares digitales, redondeado hacia arriba a centavos. */
function copToUsdc(copStroops: bigint, rate: string): bigint {
  return roundStroops(mulDiv(copStroops, STROOPS_PER_UNIT, toStroops(rate)), 2, true);
}

/** Dólares digitales → pesos, redondeado al millar más cercano (mínimo $1.000). */
function usdcToCopThousands(usdc: string, rate: string): bigint {
  const pesos = mulDiv(toStroops(usdc), toStroops(rate), STROOPS_PER_UNIT) / STROOPS_PER_UNIT;
  const rounded = ((pesos + 500n) / 1000n) * 1000n;
  return rounded > 0n ? rounded : 1000n;
}

const pesos = (units: bigint) => `$${formatStroops(units * STROOPS_PER_UNIT, 0)}`;

/**
 * Montos en pesos como botones grandes, más "Otro monto". Avisa con el monto en dólares
 * digitales (formato Stellar) y la etiqueta en pesos ("$50.000"). Con `suggestedUsdc`, ese monto
 * va primero con la etiqueta "sugerido"; con null, quien dona elige libre y arranca en $50.000.
 */
export function amountPicker(suggestedUsdc: string | null, onChange: (usdc: string | null, label: string) => void): HTMLElement {
  let rate = "3440";
  let selected: bigint | "otro" = 0n;
  const display = h("div", { class: "amount", "aria-live": "polite" }, "$0");
  const equiv = h("p", { class: "muted" }, "");
  const chips = h("div", { class: "chips", role: "group", "aria-label": "Montos sugeridos" });
  const other = h("input", { class: "field", inputmode: "numeric", placeholder: "Escribe otro monto en pesos", "aria-label": "Otro monto en pesos", hidden: true });

  const emit = () => {
    const cop = selected === "otro" ? parseUserAmount(other.value, 0) : selected * STROOPS_PER_UNIT;
    if (!cop || cop <= 0n) {
      display.textContent = "$0";
      equiv.textContent = "Elige o escribe cuánto quieres donar";
      onChange(null, "");
      return;
    }
    const usdc = copToUsdc(cop, rate);
    const label = `$${formatStroops(cop, 0)}`;
    display.textContent = label;
    equiv.textContent = `≈ ${formatStroops(usdc)} dólares digitales (USDC)`;
    onChange(fromStroops(usdc), label);
  };

  const drawChips = () => {
    const suggested = suggestedUsdc ? usdcToCopThousands(suggestedUsdc, rate) : null;
    const values = suggested ? [suggested, ...PRESETS.filter((p) => p !== suggested)] : PRESETS;
    if (selected === 0n) selected = suggested ?? DEFAULT;
    chips.replaceChildren(
      ...values.map((v) => {
        const b = h("button", { class: "chip", type: "button", "aria-pressed": String(selected === v) },
          pesos(v), v === suggested ? h("small", {}, "sugerido") : null);
        b.addEventListener("click", () => {
          selected = v;
          const at = Array.from(chips.children).indexOf(b);
          other.hidden = true;
          drawChips();
          (chips.children[at] as HTMLElement).focus(); // los botones se redibujan: el foco no debe perderse
          emit();
        });
        return b;
      }),
      (() => {
        const b = h("button", { class: "chip", type: "button", "aria-pressed": String(selected === "otro") }, "Otro monto");
        b.addEventListener("click", () => {
          selected = "otro";
          other.hidden = false;
          other.focus();
          drawChips();
          emit();
        });
        return b;
      })(),
    );
  };

  other.addEventListener("input", emit);
  void copPerUsd().then((r) => {
    rate = r.copPerUsd;
    if (r.estimated) equiv.dataset.estimated = "true";
    selected = 0n;
    drawChips();
    emit();
  });
  drawChips();
  emit();
  return h("section", { class: "picker" }, h("h2", {}, "¿Cuánto quieres donar?"), chips, other, display, equiv);
}
