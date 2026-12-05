// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { amountPicker } from "./amount-picker";

const rate = vi.hoisted(() => ({ value: { copPerUsd: "4000", source: "prueba", estimated: false } }));
vi.mock("../lib/rates", () => ({ copPerUsd: async () => rate.value }));

const flush = () => new Promise((r) => setTimeout(r, 0));
const chip = (el: HTMLElement, text: string) =>
  [...el.querySelectorAll<HTMLButtonElement>(".chip")].find((b) => b.textContent?.startsWith(text))!;

beforeEach(() => (rate.value = { copPerUsd: "4000", source: "prueba", estimated: false }));

describe("selector de monto en pesos", () => {
  it("arranca en $50.000 y avisa el equivalente en dólares digitales", async () => {
    const onChange = vi.fn();
    const el = amountPicker(null, onChange);
    await flush();
    expect(onChange).toHaveBeenLastCalledWith("12.5", "$50.000");
    expect(chip(el, "$50.000").getAttribute("aria-pressed")).toBe("true");
    expect(el.textContent).toContain("≈ 12,50 dólares digitales (USDC)");
    expect(el.querySelector("small")).toBeNull();
  });

  it("al tocar otro monto lo elige y no pierde el foco", async () => {
    const onChange = vi.fn();
    const el = amountPicker(null, onChange);
    document.body.append(el);
    await flush();
    chip(el, "$20.000").click();
    expect(onChange).toHaveBeenLastCalledWith("5", "$20.000");
    expect(chip(el, "$20.000").getAttribute("aria-pressed")).toBe("true");
    expect(document.activeElement?.textContent).toBe("$20.000");
    el.remove();
  });

  it("Otro monto: escribe en pesos y sin monto no deja donar", async () => {
    const onChange = vi.fn();
    const el = amountPicker(null, onChange);
    await flush();
    chip(el, "Otro monto").click();
    const input = el.querySelector<HTMLInputElement>("input")!;
    expect(input.hidden).toBe(false);
    expect(onChange).toHaveBeenLastCalledWith(null, "");
    input.value = "7.500";
    input.dispatchEvent(new Event("input"));
    expect(onChange).toHaveBeenLastCalledWith("1.875", "$7.500");
    input.value = "0";
    input.dispatchEvent(new Event("input"));
    expect(onChange).toHaveBeenLastCalledWith(null, "");
    expect(el.textContent).toContain("Elige o escribe cuánto quieres donar");
  });

  it("con monto sugerido lo pone primero, redondeado al millar", async () => {
    const onChange = vi.fn();
    const el = amountPicker("8.75", onChange);
    await flush();
    const first = el.querySelector<HTMLButtonElement>(".chip")!;
    expect(first.textContent).toBe("$35.000sugerido");
    expect(first.getAttribute("aria-pressed")).toBe("true");
    expect(onChange).toHaveBeenLastCalledWith("8.75", "$35.000");
  });

  it("marca la tasa como estimada cuando no hay conexión con la fuente", async () => {
    rate.value = { copPerUsd: "3440", source: "valor de respaldo", estimated: true };
    const el = amountPicker(null, () => undefined);
    await flush();
    expect(el.querySelector<HTMLElement>("p.muted")!.dataset.estimated).toBe("true");
  });
});
