import { h } from "./dom";

/** Cuánto dura el "Procesando…" (se puede achicar en las pruebas). */
export const CARD_DELAY = { ms: 1400 };

/** La tarjeta de prueba que se sugiere en pantalla. */
const TEST_CARD = { name: "Donante de Prueba", number: "4242 4242 4242 4242", expiry: "12/34", cvv: "123" };

const digits = (value: string, max: number) => value.replace(/\D/g, "").slice(0, max);
const formatNumber = (value: string) => digits(value, 16).replace(/(\d{4})(?=\d)/g, "$1 ");
const formatExpiry = (value: string) => {
  const d = digits(value, 4);
  return d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d;
};

export interface CardFormOptions {
  /** Lo que se paga, ya con formato: "$50.000". */
  amount: string;
  merchant: string;
  /** El pago de prueba terminó. */
  onPaid(): void;
  /** La persona quiere volver a cambiar el monto. */
  onBack(): void;
}

/**
 * Pantalla de pago con tarjeta de prueba. Simula el paso de pagar: no cobra nada y nada de lo escrito
 * se guarda ni sale del navegador; al pagar se borra de los campos. Solo valida el formato.
 */
export function cardForm(options: CardFormOptions): HTMLElement {
  const input = (label: string, placeholder: string, mode: "text" | "numeric", extra: Record<string, string> = {}) =>
    h("input", { class: "field", "aria-label": label, placeholder, inputmode: mode, autocomplete: "off", ...extra });
  const name = input("Nombre del titular", "Juan Pérez", "text", { maxlength: "26" });
  const number = input("Número de tarjeta", "4242 4242 4242 4242", "numeric");
  const expiry = input("Vencimiento", "MM/AA", "numeric");
  const cvv = input("CVV", "123", "numeric");

  const previewNumber = h("div", { class: "card-number" }, "•••• •••• •••• ••••");
  const previewName = h("div", { class: "card-holder" }, "TU NOMBRE");
  const previewExpiry = h("div", { class: "card-expiry" }, "••/••");
  const preview = h("div", { class: "card-preview", "aria-hidden": "true" },
    h("div", { class: "card-chip" }),
    previewNumber,
    h("div", { class: "card-foot" }, previewName, h("div", {}, h("small", {}, "vence"), previewExpiry)));
  const showPreview = () => {
    previewNumber.textContent = number.value || "•••• •••• •••• ••••";
    previewName.textContent = name.value.toUpperCase() || "TU NOMBRE";
    previewExpiry.textContent = expiry.value || "••/••";
  };

  const error = h("p", { class: "auth-error", role: "alert" }, "");
  const pay = h("button", { class: "btn btn-dark pay-button", type: "submit" }, `Pagar ${options.amount}`);
  const useTest = h("button", { class: "btn btn-ghost", type: "button" }, "Usar la tarjeta de prueba");
  const back = h("button", { class: "back-link", type: "button" }, "← Cambiar monto");
  let busy = false;

  const fill = (el: HTMLInputElement, value: string, format: (v: string) => string) => {
    el.value = format(value);
    showPreview();
  };
  name.addEventListener("input", showPreview);
  number.addEventListener("input", () => fill(number, number.value, formatNumber));
  expiry.addEventListener("input", () => fill(expiry, expiry.value, formatExpiry));
  cvv.addEventListener("input", () => (cvv.value = digits(cvv.value, 4)));
  useTest.addEventListener("click", () => {
    name.value = TEST_CARD.name;
    fill(number, TEST_CARD.number, formatNumber);
    fill(expiry, TEST_CARD.expiry, formatExpiry);
    cvv.value = TEST_CARD.cvv;
    error.textContent = "";
  });
  back.addEventListener("click", () => {
    if (!busy) options.onBack();
  });

  /** El primer problema que tenga lo que se escribió, con el campo donde está; null si todo está bien. */
  const problem = (): { message: string; field: HTMLInputElement } | null => {
    if (!name.value.trim()) return { message: "Escribe el nombre del titular.", field: name };
    if (digits(number.value, 16).length !== 16) return { message: "El número de tarjeta debe tener 16 dígitos.", field: number };
    const month = Number(expiry.value.slice(0, 2));
    if (!/^\d\d\/\d\d$/.test(expiry.value) || month < 1 || month > 12) return { message: "Escribe el vencimiento como MM/AA, por ejemplo 12/34.", field: expiry };
    if (cvv.value.length < 3) return { message: "El código de seguridad (CVV) tiene 3 o 4 dígitos.", field: cvv };
    return null;
  };

  const form = h("form", { class: "card-form", novalidate: true },
    h("label", { class: "fgroup" }, h("span", { class: "flabel" }, "Nombre del titular"), name),
    h("label", { class: "fgroup" }, h("span", { class: "flabel" }, "Número de tarjeta"), number),
    h("div", { class: "card-row" },
      h("label", { class: "fgroup" }, h("span", { class: "flabel" }, "Vencimiento"), expiry),
      h("label", { class: "fgroup" }, h("span", { class: "flabel" }, "CVV"), cvv)),
    error,
    pay,
    useTest);
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (busy) return;
    const found = problem();
    if (found) {
      error.textContent = found.message;
      found.field.focus();
      return;
    }
    error.textContent = "";
    busy = true;
    pay.disabled = true;
    pay.textContent = "Procesando el pago de prueba…";
    await new Promise((resolve) => setTimeout(resolve, CARD_DELAY.ms));
    // Nada de la tarjeta queda en pantalla ni en memoria de los campos.
    for (const el of [name, number, expiry, cvv]) el.value = "";
    showPreview();
    busy = false;
    options.onPaid();
  });

  return h("div", { class: "card-step" },
    back,
    h("p", { class: "muted" }, "Donas a"),
    h("h1", { class: "donar-title" }, options.merchant),
    h("p", { class: "card-notice" },
      `Pago de prueba: no se cobra nada. Usa la tarjeta ${TEST_CARD.number}, cualquier fecha y cualquier CVV, o pulsa el botón de abajo.`),
    preview,
    form);
}
