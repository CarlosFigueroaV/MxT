// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import type { Wallet } from "../wallet/types";
import { payerChoice } from "./payer-choice";

const KEY = "GBGS46GSNUBTNWKZ5L6FDEBTJ4DSGMHA6J5PSS6N5ZDJ2OJTBKMFJ4MH";
const freighter: Wallet = { kind: "freighter", publicKey: KEY, sign: async (x) => x };
const flush = () => new Promise((r) => setTimeout(r, 0));
const button = (el: HTMLElement, text: string) => [...el.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent?.includes(text))!;

function setup(connect = vi.fn(async () => freighter), demoKey: string | null = null) {
  const onChange = vi.fn();
  const onError = vi.fn();
  const choice = payerChoice({ connect, demoKey: () => demoKey, onChange, onError });
  return { choice, connect, onChange, onError };
}

describe("¿Tienes billetera?", () => {
  it("pregunta si tiene billetera y tranquiliza: si no, se crea una cuenta de prueba al donar", () => {
    const { choice } = setup();
    expect(choice.el.textContent).toContain("¿Tienes billetera?");
    expect(choice.el.textContent).toContain("creamos una cuenta de prueba por ti");
    expect(button(choice.el, "conectar mi billetera")).toBeDefined();
    expect(button(choice.el, "Usar cuenta de prueba")).toBeUndefined();
  });

  it("con una cuenta de prueba guardada dice cuál se usará", () => {
    const { choice } = setup(undefined, KEY);
    expect(choice.el.textContent).toContain("tu cuenta de prueba guardada");
    expect(choice.el.textContent).toContain("GBGS…J4MH");
  });

  it("al conectar, avisa con la billetera y muestra que se paga con ella", async () => {
    const { choice, onChange, connect } = setup();
    button(choice.el, "conectar mi billetera").click();
    await flush();
    expect(connect).toHaveBeenCalledOnce();
    expect(onChange).toHaveBeenLastCalledWith("freighter", freighter);
    expect(choice.el.textContent).toContain("Pagas con tu billetera");
    expect(choice.el.textContent).toContain("GBGS…J4MH");
    expect(button(choice.el, "conectar mi billetera")).toBeUndefined();
  });

  it("mientras conecta lo dice y no deja pulsar dos veces", async () => {
    let finish: (w: Wallet) => void = () => undefined;
    const connect = vi.fn(() => new Promise<Wallet>((resolve) => (finish = resolve)));
    const { choice } = setup(connect);
    const connectButton = button(choice.el, "conectar mi billetera");
    connectButton.click();
    expect(connectButton.textContent).toContain("Conectando");
    expect(connectButton.getAttribute("aria-disabled")).toBe("true");
    connectButton.click();
    expect(connect).toHaveBeenCalledOnce();
    finish(freighter);
    await flush();
    expect(choice.el.textContent).toContain("Pagas con tu billetera");
  });

  it("mientras conecta el botón no suelta el foco, y el cambio se anuncia", async () => {
    let finish: (w: Wallet) => void = () => undefined;
    const { choice } = setup(vi.fn(() => new Promise<Wallet>((resolve) => (finish = resolve))));
    document.body.append(choice.el);
    const connectButton = button(choice.el, "conectar mi billetera");
    connectButton.focus();
    connectButton.click();
    expect(connectButton.disabled).toBe(false);
    expect(document.activeElement).toBe(connectButton);
    finish(freighter);
    await flush();
    expect(document.activeElement).toBe(connectButton);
    expect(connectButton.getAttribute("aria-disabled")).toBe("false");
    expect(choice.el.querySelector("[aria-live=polite]")!.textContent).toContain("Pagas con tu billetera");
    choice.el.remove();
  });

  it("si la billetera falla explica por qué y se queda con la cuenta de prueba", async () => {
    const connect = vi.fn(async () => Promise.reject(new Error("No encontramos Freighter.")));
    const { choice, onError, onChange } = setup(connect);
    button(choice.el, "conectar mi billetera").click();
    await flush();
    expect(onError).toHaveBeenCalledWith("No encontramos Freighter.");
    expect(onChange).not.toHaveBeenCalled();
    expect(choice.el.textContent).toContain("¿Tienes billetera?");
    expect(button(choice.el, "conectar mi billetera").disabled).toBe(false);
  });

  it("se puede volver a la cuenta de prueba y luego a la billetera ya conectada sin pedirla otra vez", async () => {
    const { choice, onChange, connect } = setup();
    button(choice.el, "conectar mi billetera").click();
    await flush();
    button(choice.el, "Usar cuenta de prueba").click();
    expect(onChange).toHaveBeenLastCalledWith("demo", null);
    expect(choice.el.textContent).toContain("¿Tienes billetera?");
    button(choice.el, "conectar mi billetera").click();
    await flush();
    expect(connect).toHaveBeenCalledOnce();
    expect(onChange).toHaveBeenLastCalledWith("freighter", freighter);
  });

  it("refresh pone al día la cuenta de prueba que se acaba de crear u olvidar", () => {
    let key: string | null = null;
    const choice = payerChoice({ connect: async () => freighter, demoKey: () => key, onChange: vi.fn(), onError: vi.fn() });
    expect(choice.el.textContent).not.toContain("GBGS");
    key = KEY;
    choice.refresh();
    expect(choice.el.textContent).toContain("GBGS…J4MH");
  });
});
