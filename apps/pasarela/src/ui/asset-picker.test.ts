// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Quote } from "../lib/quotes";
import { assetPicker } from "./asset-picker";

const quote = vi.hoisted(() => vi.fn());
vi.mock("../lib/quotes", () => ({ quote }));

const q = (send: "USDC" | "XLM", sendAmount: string): Quote => ({ send, sendAmount, sendMax: sendAmount, dest: "USDC", destAmount: "10", path: [], at: 0 });
const card = (el: HTMLElement, name: string) => [...el.querySelectorAll<HTMLButtonElement>(".asset-card")].find((c) => c.textContent?.includes(name))!;

beforeEach(() => {
  vi.useFakeTimers();
  quote.mockReset().mockImplementation(async (send: "USDC" | "XLM") => (send === "USDC" ? q("USDC", "10") : q("XLM", "66.5")));
});
afterEach(() => vi.useRealTimers());

describe("¿Con qué donas?", () => {
  it("sin monto no cotiza y muestra rayas", () => {
    const picker = assetPicker("USDC", () => undefined);
    expect(card(picker.el, "Dólares digitales").textContent).toContain("—");
    expect(quote).not.toHaveBeenCalled();
    picker.stop();
  });

  it("cotiza las dos monedas y avisa la elegida", async () => {
    const onQuote = vi.fn();
    const picker = assetPicker("USDC", onQuote);
    picker.setAmount("10");
    await vi.advanceTimersByTimeAsync(0);
    expect(onQuote).toHaveBeenLastCalledWith(q("USDC", "10"));
    expect(card(picker.el, "Lumens").textContent).toContain("66,50 XLM");
    card(picker.el, "Lumens").click();
    expect(onQuote).toHaveBeenLastCalledWith(q("XLM", "66.5"));
    expect(card(picker.el, "Lumens").getAttribute("aria-checked")).toBe("true");
    picker.setAmount(null);
    await vi.advanceTimersByTimeAsync(0);
    expect(onQuote).toHaveBeenLastCalledWith(null);
    picker.stop();
  });

  it("sin ruta de conversión desactiva esa moneda y pasa a la que sí sirve", async () => {
    quote.mockImplementation(async (send: "USDC" | "XLM") => (send === "USDC" ? Promise.reject(new Error("sin red")) : q("XLM", "66.5")));
    const onQuote = vi.fn();
    const picker = assetPicker("USDC", onQuote);
    picker.setAmount("10");
    await vi.advanceTimersByTimeAsync(0);
    expect(card(picker.el, "Dólares digitales").disabled).toBe(true);
    expect(card(picker.el, "Dólares digitales").textContent).toContain("Sin conversión disponible");
    expect(onQuote).toHaveBeenLastCalledWith(q("XLM", "66.5"));
    picker.stop();
  });

  it("es un grupo de opciones: Tab entra a la elegida y las flechas cambian de opción", async () => {
    const onQuote = vi.fn();
    const picker = assetPicker("USDC", onQuote);
    document.body.append(picker.el);
    picker.setAmount("10");
    await vi.advanceTimersByTimeAsync(0);
    const group = picker.el.querySelector<HTMLElement>("[role=radiogroup]")!;
    expect(document.getElementById(group.getAttribute("aria-labelledby")!)?.textContent).toBe("¿Con qué donas?");
    const [usdc, lumens] = [card(picker.el, "Dólares digitales"), card(picker.el, "Lumens")];
    expect([usdc.getAttribute("role"), usdc.getAttribute("aria-checked"), usdc.tabIndex]).toEqual(["radio", "true", 0]);
    expect([lumens.getAttribute("aria-checked"), lumens.tabIndex]).toEqual(["false", -1]);
    usdc.focus();
    usdc.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    expect(document.activeElement).toBe(lumens);
    expect([lumens.getAttribute("aria-checked"), lumens.tabIndex, usdc.tabIndex]).toEqual(["true", 0, -1]);
    expect(onQuote).toHaveBeenLastCalledWith(q("XLM", "66.5"));
    lumens.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowDown", bubbles: true }));
    expect(document.activeElement).toBe(usdc);
    usdc.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true }));
    expect(document.activeElement).toBe(lumens);
    lumens.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true }));
    expect(document.activeElement).toBe(lumens);
    picker.stop();
    picker.el.remove();
  });

  it("las flechas saltan la moneda que no tiene conversión", async () => {
    quote.mockImplementation(async (send: "USDC" | "XLM") => (send === "USDC" ? Promise.reject(new Error("sin red")) : q("XLM", "66.5")));
    const picker = assetPicker("USDC", () => undefined);
    document.body.append(picker.el);
    picker.setAmount("10");
    await vi.advanceTimersByTimeAsync(0);
    const lumens = card(picker.el, "Lumens");
    lumens.focus();
    lumens.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    expect(document.activeElement).toBe(lumens);
    expect(lumens.getAttribute("aria-checked")).toBe("true");
    picker.stop();
    picker.el.remove();
  });

  it("el foco no se pierde al elegir ni cuando el precio se renueva solo", async () => {
    const picker = assetPicker("USDC", () => undefined);
    document.body.append(picker.el);
    picker.setAmount("10");
    await vi.advanceTimersByTimeAsync(0);
    const lumens = card(picker.el, "Lumens");
    lumens.focus();
    lumens.click();
    await vi.advanceTimersByTimeAsync(15_000);
    expect(quote).toHaveBeenCalledTimes(4);
    expect(card(picker.el, "Lumens")).toBe(lumens);
    expect(document.activeElement).toBe(lumens);
    picker.stop();
    picker.el.remove();
  });

  it("no muestra ningún contador junto a la pregunta, aunque el precio se renueve solo", () => {
    const picker = assetPicker("USDC", () => undefined);
    expect(picker.el.querySelector(".ring")).toBeNull();
    expect(picker.el.querySelector("[role=img], .picker-head")).toBeNull();
    picker.stop();
  });

  it("renueva el precio cada 15 s y deja de hacerlo con stop()", async () => {
    const picker = assetPicker("USDC", () => undefined);
    picker.setAmount("10");
    await vi.advanceTimersByTimeAsync(0);
    expect(quote).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(15_000);
    expect(quote).toHaveBeenCalledTimes(4);
    picker.stop();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(quote).toHaveBeenCalledTimes(4);
  });
});
