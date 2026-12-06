// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { amountPicker } from "./amount-picker";

const rate = vi.hoisted(() => ({ value: { copPerUsd: "4000", source: "prueba", estimated: false } }));
vi.mock("../lib/rates", async (importOriginal) => ({ ...(await importOriginal<typeof import("../lib/rates")>()), copPerUsd: async () => rate.value }));

const flush = () => new Promise((r) => setTimeout(r, 0));
const field = (el: HTMLElement) => el.querySelector<HTMLInputElement>("input")!;
const type = (input: HTMLInputElement, value: string) => {
  input.value = value;
  input.dispatchEvent(new Event("input"));
};

beforeEach(() => (rate.value = { copPerUsd: "4000", source: "prueba", estimated: false }));

describe("selector de monto en pesos", () => {
  it("el campo está vacío y visible: la persona elige libremente cuánto donar", async () => {
    const onChange = vi.fn();
    const el = amountPicker(null, onChange);
    await flush();
    expect(field(el).hidden).toBe(false);
    expect(field(el).value).toBe("");
    expect(onChange).toHaveBeenLastCalledWith(null, "");
    expect(el.textContent).toContain("Escribe cuánto quieres donar");
  });

  it("no ofrece atajos ni etiquetas: solo el campo", async () => {
    const el = amountPicker(null, () => undefined);
    await flush();
    expect(el.querySelectorAll("button")).toHaveLength(0);
    expect(el.querySelector(".chip, small")).toBeNull();
    expect(el.textContent).not.toContain("sugerido");
  });

  it("escribir cualquier monto lo usa y lo muestra con separador de miles", async () => {
    const onChange = vi.fn();
    const el = amountPicker(null, onChange);
    await flush();
    type(field(el), "150000");
    expect(field(el).value).toBe("$150.000");
    expect(onChange).toHaveBeenLastCalledWith("37.5", "$150.000");
    expect(el.textContent).toContain("≈ 37,50 dólares digitales (USDC)");
    type(field(el), "7.500");
    expect(onChange).toHaveBeenLastCalledWith("1.875", "$7.500");
  });

  it("al borrar o dejar en cero no deja donar y lo explica", async () => {
    const onChange = vi.fn();
    const el = amountPicker(null, onChange);
    await flush();
    type(field(el), "12000");
    type(field(el), "");
    expect(onChange).toHaveBeenLastCalledWith(null, "");
    expect(el.textContent).toContain("Escribe cuánto quieres donar");
    type(field(el), "0");
    expect(onChange).toHaveBeenLastCalledWith(null, "");
  });

  it("con el monto de un enlace directo lo deja escrito, sin etiqueta, redondeado al millar", async () => {
    const onChange = vi.fn();
    const el = amountPicker("8.75", onChange);
    await flush();
    expect(field(el).value).toBe("$35.000");
    expect(onChange).toHaveBeenLastCalledWith("8.75", "$35.000");
    expect(el.textContent).not.toContain("sugerido");
  });

  it("si la persona ya escribió, la tasa que llega después no le cambia el monto", async () => {
    const onChange = vi.fn();
    const el = amountPicker("8.75", onChange);
    type(field(el), "10000");
    await flush();
    expect(field(el).value).toBe("$10.000");
    expect(onChange).toHaveBeenLastCalledWith("2.5", "$10.000");
  });

  it("marca la tasa como estimada cuando no hay conexión con la fuente", async () => {
    rate.value = { copPerUsd: "3440", source: "valor de respaldo", estimated: true };
    const el = amountPicker(null, () => undefined);
    await flush();
    expect(el.querySelector<HTMLElement>("p.muted")!.dataset.estimated).toBe("true");
  });
});

describe("la tasa con la que se convierte", () => {
  it("mientras llega, dice que la está consultando", () => {
    const el = amountPicker(null, () => undefined);
    expect(el.querySelector(".rate-line")!.textContent).toBe("Consultando la tasa de hoy…");
  });

  it("muestra que es la TRM oficial de hoy y cuánto vale un dólar", async () => {
    rate.value = { copPerUsd: "3523.12", source: "TRM oficial", estimated: false, official: true } as typeof rate.value;
    const el = amountPicker(null, () => undefined);
    await flush();
    expect(el.querySelector(".rate-line")!.textContent).toBe("Tasa: TRM oficial de hoy, $3.523,12 por dólar");
  });

  it("sin conexión dice que la tasa es estimada", async () => {
    rate.value = { copPerUsd: "3520", source: "valor de respaldo", estimated: true };
    const el = amountPicker(null, () => undefined);
    await flush();
    expect(el.querySelector(".rate-line")!.textContent).toContain("Tasa estimada: $3.520,00 por dólar");
  });
});
