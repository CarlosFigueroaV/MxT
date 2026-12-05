// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { amountPicker } from "./amount-picker";

const rate = vi.hoisted(() => ({ value: { copPerUsd: "4000", source: "prueba", estimated: false } }));
vi.mock("../lib/rates", () => ({ copPerUsd: async () => rate.value }));

const flush = () => new Promise((r) => setTimeout(r, 0));
const chip = (el: HTMLElement, text: string) =>
  [...el.querySelectorAll<HTMLButtonElement>(".chip")].find((b) => b.textContent?.startsWith(text))!;
const field = (el: HTMLElement) => el.querySelector<HTMLInputElement>("input")!;
const type = (input: HTMLInputElement, value: string) => {
  input.value = value;
  input.dispatchEvent(new Event("input"));
};

beforeEach(() => (rate.value = { copPerUsd: "4000", source: "prueba", estimated: false }));

describe("selector de monto en pesos", () => {
  it("el campo para escribir el monto está visible desde el inicio y arranca en $50.000", async () => {
    const onChange = vi.fn();
    const el = amountPicker(null, onChange);
    await flush();
    expect(field(el).hidden).toBe(false);
    expect(field(el).value).toBe("$50.000");
    expect(onChange).toHaveBeenLastCalledWith("12.5", "$50.000");
    expect(chip(el, "$50.000").getAttribute("aria-pressed")).toBe("true");
    expect(el.textContent).toContain("≈ 12,50 dólares digitales (USDC)");
    expect(el.querySelector("small")).toBeNull();
  });

  it("no hay un botón 'Otro monto': escribir es siempre posible", () => {
    const el = amountPicker(null, () => undefined);
    expect(chip(el, "Otro monto")).toBeUndefined();
  });

  it("escribir cualquier monto lo usa y lo muestra con separador de miles", async () => {
    const onChange = vi.fn();
    const el = amountPicker(null, onChange);
    await flush();
    type(field(el), "150000");
    expect(field(el).value).toBe("$150.000");
    expect(onChange).toHaveBeenLastCalledWith("37.5", "$150.000");
    type(field(el), "7.500");
    expect(onChange).toHaveBeenLastCalledWith("1.875", "$7.500");
  });

  it("los atajos solo rellenan el campo y no pierden el foco", async () => {
    const onChange = vi.fn();
    const el = amountPicker(null, onChange);
    document.body.append(el);
    await flush();
    chip(el, "$20.000").focus();
    chip(el, "$20.000").click();
    expect(field(el).value).toBe("$20.000");
    expect(onChange).toHaveBeenLastCalledWith("5", "$20.000");
    expect(chip(el, "$20.000").getAttribute("aria-pressed")).toBe("true");
    expect(chip(el, "$50.000").getAttribute("aria-pressed")).toBe("false");
    expect(document.activeElement?.textContent).toBe("$20.000");
    el.remove();
  });

  it("al escribir un monto distinto ningún atajo queda marcado", async () => {
    const el = amountPicker(null, () => undefined);
    await flush();
    type(field(el), "12000");
    for (const c of el.querySelectorAll(".chip")) expect(c.getAttribute("aria-pressed")).toBe("false");
  });

  it("sin monto o en cero no deja donar y lo explica", async () => {
    const onChange = vi.fn();
    const el = amountPicker(null, onChange);
    await flush();
    type(field(el), "");
    expect(onChange).toHaveBeenLastCalledWith(null, "");
    expect(el.textContent).toContain("Escribe cuánto quieres donar");
    type(field(el), "0");
    expect(onChange).toHaveBeenLastCalledWith(null, "");
  });

  it("con monto sugerido lo pone primero y escrito, redondeado al millar", async () => {
    const onChange = vi.fn();
    const el = amountPicker("8.75", onChange);
    await flush();
    const first = el.querySelector<HTMLButtonElement>(".chip")!;
    expect(first.textContent).toBe("$35.000sugerido");
    expect(first.getAttribute("aria-pressed")).toBe("true");
    expect(field(el).value).toBe("$35.000");
    expect(onChange).toHaveBeenLastCalledWith("8.75", "$35.000");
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
