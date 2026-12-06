// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CARD_DELAY, cardForm } from "./card-form";

const flush = async () => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
};
const field = (el: HTMLElement, label: string) => el.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)!;
const type = (input: HTMLInputElement, value: string) => {
  input.value = value;
  input.dispatchEvent(new Event("input"));
};
const button = (el: HTMLElement, text: string) => [...el.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent?.startsWith(text))!;

const make = () => {
  const onPaid = vi.fn();
  const onBack = vi.fn();
  const el = cardForm({ amount: "$50.000", merchant: "Fundación Luz", onPaid, onBack });
  document.body.append(el);
  return { el, onPaid, onBack };
};
const fillValid = (el: HTMLElement) => {
  type(field(el, "Nombre del titular"), "Juan Pérez");
  type(field(el, "Número de tarjeta"), "4242424242424242");
  type(field(el, "Vencimiento"), "1234");
  type(field(el, "CVV"), "123");
};

beforeEach(() => {
  CARD_DELAY.ms = 0;
  localStorage.clear();
  sessionStorage.clear();
});
afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe("pago con tarjeta", () => {
  it("no muestra avisos de prueba: solo el comercio, la tarjeta y el formulario", () => {
    const { el } = make();
    expect(el.textContent).toContain("Fundación Luz");
    expect(el.textContent).not.toContain("Pago de prueba");
    expect(el.textContent).not.toContain("no se cobra");
    expect(el.querySelector(".card-notice")).toBeNull();
  });

  it("el botón dice cuánto se paga", () => {
    const { el } = make();
    expect(button(el, "Pagar").textContent).toContain("Pagar $50.000");
  });

  it("da formato al número, al vencimiento y limita el código", () => {
    const { el } = make();
    type(field(el, "Número de tarjeta"), "4242a42424242424242999");
    expect(field(el, "Número de tarjeta").value).toBe("4242 4242 4242 4242");
    type(field(el, "Vencimiento"), "1234");
    expect(field(el, "Vencimiento").value).toBe("12/34");
    type(field(el, "CVV"), "12ab3456");
    expect(field(el, "CVV").value).toBe("1234");
  });

  it("la tarjeta dibujada sigue lo que se escribe", () => {
    const { el } = make();
    type(field(el, "Nombre del titular"), "Juan Pérez");
    type(field(el, "Número de tarjeta"), "4242424242424242");
    type(field(el, "Vencimiento"), "1234");
    const preview = el.querySelector(".card-preview")!.textContent!;
    expect(preview).toContain("JUAN PÉREZ");
    expect(preview).toContain("4242 4242 4242 4242");
    expect(preview).toContain("12/34");
  });

  it("el botón de la tarjeta de prueba rellena todo", () => {
    const { el } = make();
    button(el, "Usar la tarjeta de prueba").click();
    expect(field(el, "Número de tarjeta").value).toBe("4242 4242 4242 4242");
    expect(field(el, "Nombre del titular").value).not.toBe("");
    expect(field(el, "Vencimiento").value).toMatch(/^\d\d\/\d\d$/);
    expect(field(el, "CVV").value).toHaveLength(3);
  });

  it.each(["Nombre del titular", "Número de tarjeta", "Vencimiento", "CVV"])("es libre: aunque %s esté vacío o incompleto, paga", async (label) => {
    const { el, onPaid } = make();
    fillValid(el);
    type(field(el, label), "1");
    button(el, "Pagar").click();
    await flush();
    expect(onPaid).toHaveBeenCalledOnce();
  });

  it("es libre: con todos los campos vacíos también paga, sin mostrar errores", async () => {
    const { el, onPaid } = make();
    button(el, "Pagar").click();
    await flush();
    expect(onPaid).toHaveBeenCalledOnce();
    expect(el.querySelector('[role="alert"]')).toBeNull();
  });

  it("con todo bien paga: dice que procesa y al terminar avisa", async () => {
    CARD_DELAY.ms = 20;
    const { el, onPaid } = make();
    fillValid(el);
    button(el, "Pagar").click();
    expect(el.textContent).toContain("Procesando");
    expect(button(el, "Procesando").disabled).toBe(true);
    expect(onPaid).not.toHaveBeenCalled();
    await new Promise((r) => setTimeout(r, 40));
    expect(onPaid).toHaveBeenCalledOnce();
  });

  it("al pagar borra lo escrito de la tarjeta", async () => {
    const { el } = make();
    fillValid(el);
    button(el, "Pagar").click();
    await flush();
    for (const label of ["Nombre del titular", "Número de tarjeta", "Vencimiento", "CVV"]) expect(field(el, label).value).toBe("");
  });

  it("no guarda nada de la tarjeta ni lo envía a ningún sitio", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const { el } = make();
    fillValid(el);
    button(el, "Pagar").click();
    await flush();
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("no deja que el navegador ofrezca tarjetas guardadas", () => {
    const { el } = make();
    for (const input of el.querySelectorAll("input")) expect(input.getAttribute("autocomplete")).toBe("off");
  });

  it("permite volver a cambiar el monto", () => {
    const { el, onBack } = make();
    button(el, "← Cambiar monto").click();
    expect(onBack).toHaveBeenCalledOnce();
  });

  it("no paga dos veces si se pulsa dos veces", async () => {
    CARD_DELAY.ms = 20;
    const { el, onPaid } = make();
    fillValid(el);
    button(el, "Pagar").click();
    button(el, "Procesando").click();
    await new Promise((r) => setTimeout(r, 40));
    expect(onPaid).toHaveBeenCalledOnce();
  });
});
