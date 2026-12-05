// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import type { Wallet } from "../wallet/types";
import { payerChoice } from "./payer-choice";

const KEY = "GBGS46GSNUBTNWKZ5L6FDEBTJ4DSGMHA6J5PSS6N5ZDJ2OJTBKMFJ4MH";
const freighter: Wallet = { kind: "freighter", publicKey: KEY, sign: async (x) => x };
const flush = () => new Promise((r) => setTimeout(r, 0));
const option = (el: HTMLElement, text: string) => [...el.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent?.includes(text))!;

function setup(connect = vi.fn(async () => freighter), demoKey: string | null = null) {
  const onChange = vi.fn();
  const onError = vi.fn();
  const choice = payerChoice({ connect, demoKey: () => demoKey, onChange, onError });
  return { choice, connect, onChange, onError };
}

describe("¿Cómo pagas?", () => {
  it("ofrece la cuenta de prueba y la billetera, con la cuenta de prueba elegida", () => {
    const { choice } = setup();
    expect(choice.el.querySelector("h2")!.textContent).toBe("¿Cómo pagas?");
    expect(option(choice.el, "Cuenta de prueba").getAttribute("aria-pressed")).toBe("true");
    expect(option(choice.el, "Mi billetera").getAttribute("aria-pressed")).toBe("false");
    expect(choice.el.textContent).toContain("Freighter");
  });

  it("con una cuenta de prueba guardada muestra cuál es", () => {
    const { choice } = setup(undefined, KEY);
    expect(option(choice.el, "Cuenta de prueba").textContent).toContain("GBGS…J4MH");
  });

  it("al elegir la billetera la conecta, la marca y avisa con ella", async () => {
    const { choice, onChange, connect } = setup();
    option(choice.el, "Mi billetera").click();
    await flush();
    expect(connect).toHaveBeenCalledOnce();
    expect(onChange).toHaveBeenLastCalledWith("freighter", freighter);
    expect(option(choice.el, "Mi billetera").getAttribute("aria-pressed")).toBe("true");
    expect(option(choice.el, "Cuenta de prueba").getAttribute("aria-pressed")).toBe("false");
    expect(option(choice.el, "Mi billetera").textContent).toContain("GBGS…J4MH");
  });

  it("mientras conecta lo dice y no deja pulsar dos veces", async () => {
    let finish: (w: Wallet) => void = () => undefined;
    const connect = vi.fn(() => new Promise<Wallet>((resolve) => (finish = resolve)));
    const { choice } = setup(connect);
    const wallet = option(choice.el, "Mi billetera");
    wallet.click();
    expect(wallet.textContent).toContain("Conectando");
    wallet.click();
    expect(connect).toHaveBeenCalledOnce();
    finish(freighter);
    await flush();
    expect(wallet.textContent).not.toContain("Conectando");
  });

  it("si la billetera falla explica por qué y se queda con la cuenta de prueba", async () => {
    const connect = vi.fn(async () => Promise.reject(new Error("No encontramos Freighter.")));
    const { choice, onError, onChange } = setup(connect);
    option(choice.el, "Mi billetera").click();
    await flush();
    expect(onError).toHaveBeenCalledWith("No encontramos Freighter.");
    expect(onChange).not.toHaveBeenCalled();
    expect(option(choice.el, "Cuenta de prueba").getAttribute("aria-pressed")).toBe("true");
    expect(option(choice.el, "Mi billetera").getAttribute("aria-pressed")).toBe("false");
  });

  it("se puede volver a la cuenta de prueba y luego a la billetera ya conectada sin pedirla otra vez", async () => {
    const { choice, onChange, connect } = setup();
    option(choice.el, "Mi billetera").click();
    await flush();
    option(choice.el, "Cuenta de prueba").click();
    expect(onChange).toHaveBeenLastCalledWith("demo", null);
    expect(option(choice.el, "Cuenta de prueba").getAttribute("aria-pressed")).toBe("true");
    option(choice.el, "Mi billetera").click();
    await flush();
    expect(connect).toHaveBeenCalledOnce();
    expect(onChange).toHaveBeenLastCalledWith("freighter", freighter);
  });

  it("refresh pone al día la cuenta de prueba que se acaba de crear u olvidar", () => {
    let key: string | null = null;
    const choice = payerChoice({ connect: async () => freighter, demoKey: () => key, onChange: vi.fn(), onError: vi.fn() });
    expect(option(choice.el, "Cuenta de prueba").textContent).not.toContain("GBGS");
    key = KEY;
    choice.refresh();
    expect(option(choice.el, "Cuenta de prueba").textContent).toContain("GBGS…J4MH");
  });
});
