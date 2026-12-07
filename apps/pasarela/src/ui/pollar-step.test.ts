// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pollarStep, type PollarStepHandle } from "./pollar-step";

afterEach(() => document.body.replaceChildren());

/** Simula la pestaña que abre `window.open`: solo necesitamos que reciba la URL final en `location.href`. */
const fakeTab = () => ({ closed: false, close: vi.fn(), location: { href: "" } });

function make(overrides: Partial<Parameters<typeof pollarStep>[0]> = {}): { el: HTMLElement; onPaid: ReturnType<typeof vi.fn>; onBack: ReturnType<typeof vi.fn> } {
  const onPaid = vi.fn();
  const onBack = vi.fn();
  const openWindow = vi.fn(() => fakeTab());
  vi.stubGlobal("open", openWindow);
  const el = pollarStep({
    amountCop: "10000",
    merchant: "Fundación Luz",
    startDeposit: vi.fn(async () => ({ url: "https://sandbox-anchor.pollar.xyz/interactive/x?token=t", id: "x" })),
    waitForCop: vi.fn(async () => "9600"),
    wallet: { publicKey: "GAAAA", sign: vi.fn(async (xdr: string) => xdr) },
    onPaid,
    onBack,
    ...overrides,
  });
  document.body.append(el);
  return { el, onPaid, onBack };
}

const button = (el: HTMLElement, text: string) => [...el.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent?.includes(text))!;
const flush = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => vi.restoreAllMocks());

describe("paso de pago con Pollar", () => {
  it("antes de pagar dice cuánto cobra Pollar y cuánto le llega a la fundación, en pesos y en dólares", () => {
    const { el } = make({ amountCop: "20000", copPerUsd: "3523.12" });
    expect(el.querySelector(".pollar-breakdown")?.textContent).toMatch(
      /^Pagas \$20\.000\. Pollar cobra \$600 de comisión, así que a la fundación le llegan \$19\.400 \(US\$5,5\d con la tasa de hoy\)\.$/);
  });

  it("sin tasa, el desglose queda solo en pesos", () => {
    const { el } = make({ amountCop: "5000" });
    expect(el.querySelector(".pollar-breakdown")?.textContent).toBe("Pagas $5.000. Pollar cobra $450 de comisión, así que a la fundación le llegan $4.550.");
  });

  it("muestra el monto, el ancla y explica que es una pasarela real", () => {
    const { el } = make();
    expect(el.textContent).toContain("Pollar");
    expect(el.textContent).toContain("10.000 COP");
    expect(el.textContent).toContain("Fundación Luz");
    expect(el.textContent).toMatch(/pasarela.*real|sandbox/i);
  });

  it("prepara el depósito con la página visible, antes de que la persona abra Pollar", async () => {
    const start = vi.fn(async () => ({ url: "https://sandbox-anchor.pollar.xyz/interactive/abc?t=x", id: "abc" }));
    const { el } = make({ startDeposit: start });
    expect(button(el, "Abrir pasarela").disabled).toBe(true);
    await flush();
    expect(start).toHaveBeenCalledOnce();
    expect(button(el, "Abrir pasarela").disabled).toBe(false);
  });

  it("al pulsar «Abrir pasarela» abre la URL ya lista en el mismo clic, sin esperar a la red", async () => {
    const start = vi.fn(async () => ({ url: "https://sandbox-anchor.pollar.xyz/interactive/abc?t=x", id: "abc" }));
    const { el } = make({ startDeposit: start });
    await flush();
    const openWindow = vi.fn(() => fakeTab());
    vi.stubGlobal("open", openWindow);
    button(el, "Abrir pasarela").click();
    expect(openWindow).toHaveBeenCalledWith("https://sandbox-anchor.pollar.xyz/interactive/abc?t=x", "_blank", "noopener");
    expect(start).toHaveBeenCalledOnce();
  });

  it("si la cuenta llega tarde, prepara el depósito en ese momento", async () => {
    const start = vi.fn(async () => ({ url: "https://sandbox-anchor.pollar.xyz/interactive/x?t=t", id: "x" }));
    const { el } = make({ startDeposit: start, wallet: undefined });
    await flush();
    expect(start).not.toHaveBeenCalled();
    expect(el.textContent).toContain("Creando tu cuenta de prueba");
    (el as PollarStepHandle).setWallet({ publicKey: "GBBBB", sign: vi.fn(async (xdr: string) => xdr) });
    await flush();
    expect(start).toHaveBeenCalledOnce();
    expect(button(el, "Abrir pasarela").disabled).toBe(false);
  });

  it("cuando llega el COP, dice cuánto llegó y llama onPaid con el monto", async () => {
    const wait = vi.fn(async () => "9600");
    const { el, onPaid } = make({ waitForCop: wait });
    await flush();
    button(el, "Abrir pasarela").click();
    for (let i = 0; i < 10; i++) await flush();
    expect(onPaid).toHaveBeenCalledWith("10000");
    expect(el.textContent).toContain("9.600");
  });

  it("si el ancla falla, lo dice sin jerga y deja volver a intentar", async () => {
    const start = vi.fn()
      .mockRejectedValueOnce(new Error("El sandbox de Pollar no está disponible. Inténtalo en un minuto."))
      .mockResolvedValueOnce({ url: "https://sandbox-anchor.pollar.xyz/interactive/y?t=t", id: "y" });
    const { el, onPaid } = make({ startDeposit: start });
    for (let i = 0; i < 5; i++) await flush();
    expect(el.querySelector('[role="alert"]')!.textContent).toContain("sandbox de Pollar");
    expect(onPaid).not.toHaveBeenCalled();
    expect(button(el, "Abrir pasarela").disabled).toBe(false);
    button(el, "Abrir pasarela").click();
    await flush();
    expect(start).toHaveBeenCalledTimes(2);
    expect(el.querySelector('[role="alert"]')!.textContent).toBe("");
  });

  it("deja volver al monto con «Cambiar monto»", () => {
    const { el, onBack } = make();
    button(el, "Cambiar monto").click();
    expect(onBack).toHaveBeenCalledOnce();
  });

  it("si Pollar rechaza el pago (p. ej. tope diario), ofrece una cuenta de prueba nueva", async () => {
    const wait = vi.fn(async () => { throw new Error("Superaste el tope diario de COP 80000.00 para esta cuenta"); });
    const onNeedFreshWallet = vi.fn(async () => ({ publicKey: "GNEW1", sign: vi.fn(async (xdr: string) => xdr) }));
    const { el } = make({ waitForCop: wait, onNeedFreshWallet });
    await flush();
    button(el, "Abrir pasarela").click();
    for (let i = 0; i < 5; i++) await flush();
    expect(el.querySelector('[role="alert"]')!.textContent).toContain("tope diario");
    expect(button(el, "cuenta de prueba nueva").hidden).toBe(false);
    button(el, "cuenta de prueba nueva").click();
    await flush();
    expect(onNeedFreshWallet).toHaveBeenCalledOnce();
  });

  it("sin manejador de cuenta nueva, no muestra el botón aunque Pollar rechace el pago", async () => {
    const wait = vi.fn(async () => { throw new Error("Superaste el tope diario"); });
    const { el } = make({ waitForCop: wait });
    await flush();
    button(el, "Abrir pasarela").click();
    for (let i = 0; i < 5; i++) await flush();
    expect(el.querySelector('[role="alert"]')!.textContent).toContain("tope diario");
    expect(button(el, "cuenta de prueba nueva").hidden).toBe(true);
  });
});
