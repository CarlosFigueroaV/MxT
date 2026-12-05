// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ingresar as build } from "./ingresar";

const demo = vi.hoisted(() => ({ importDemo: vi.fn() }));
vi.mock("../wallet/demo", () => ({ importDemo: demo.importDemo }));

const CODE = "SBNWKZ5L6FDEBTJ4DSGMHA6J5PSS6N5ZDJ2OJTBKMFJ4MHGBGS46GSNU";
/** Conectada al documento: así el botón envía el formulario como en el navegador. */
const ingresar = () => {
  const el = build();
  document.body.append(el);
  return el;
};
const flush = () => new Promise((r) => setTimeout(r, 0));
const field = (el: HTMLElement) => el.querySelector<HTMLInputElement>("input")!;
const enter = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('button[type="submit"]')!;
const type = (el: HTMLElement, value: string) => {
  field(el).value = value;
  field(el).dispatchEvent(new Event("input"));
};

beforeEach(() => {
  location.hash = "#/ingresar";
  demo.importDemo.mockReset().mockResolvedValue({ kind: "demo", publicKey: "G", sign: async (x: string) => x });
});
afterEach(() => document.body.replaceChildren());

describe("Entrar a tu fundación", () => {
  it("pide el código de acceso, lo esconde mientras se escribe y avisa que es solo de prueba", () => {
    const el = ingresar();
    expect(el.querySelector("h1")!.textContent).toContain("fundación");
    expect(field(el).type).toBe("password");
    expect(field(el).autocomplete).toBe("off");
    expect(el.textContent).toContain("red de pruebas");
    expect(el.textContent).toContain("Nunca");
    expect(el.textContent).toContain("← Volver");
  });

  it("con el código entra a Mi fundación", async () => {
    const el = ingresar();
    type(el, `  ${CODE} `);
    enter(el).click();
    await flush();
    expect(demo.importDemo).toHaveBeenCalledWith("cobrar", `  ${CODE} `);
    expect(location.hash).toBe("#/fundacion");
  });

  it("mientras revisa no deja pulsar dos veces", async () => {
    let finish: (v: unknown) => void = () => undefined;
    demo.importDemo.mockReturnValue(new Promise((r) => (finish = r)));
    const el = ingresar();
    type(el, CODE);
    enter(el).click();
    expect(enter(el).disabled).toBe(true);
    expect(enter(el).textContent).toContain("Revisando");
    enter(el).click();
    expect(demo.importDemo).toHaveBeenCalledOnce();
    finish({});
    await flush();
  });

  it("un código mal copiado se explica y deja volver a intentar", async () => {
    demo.importDemo.mockRejectedValue(new Error("Ese código de acceso no es válido. Revisa que lo copiaste completo."));
    const el = ingresar();
    type(el, "hola");
    enter(el).click();
    await flush();
    expect(el.querySelector('[role="alert"]')!.textContent).toContain("no es válido");
    expect(location.hash).toBe("#/ingresar");
    expect(enter(el).disabled).toBe(false);
    expect(el.querySelector('[role="alert"]')!.textContent).not.toBe("");
  });

  it("sin escribir nada pide el código y no va a la red", () => {
    const el = ingresar();
    enter(el).click();
    expect(demo.importDemo).not.toHaveBeenCalled();
    expect(el.querySelector('[role="alert"]')!.textContent).toContain("Pega tu código");
  });

  it("Enter en el campo también entra", async () => {
    const el = ingresar();
    type(el, CODE);
    el.querySelector("form")!.dispatchEvent(new Event("submit", { cancelable: true }));
    await flush();
    expect(location.hash).toBe("#/fundacion");
  });

  it("quien no tiene código puede crear su primera campaña", () => {
    const el = ingresar();
    expect(el.querySelector<HTMLAnchorElement>('a[href="#/cobrar"]')).not.toBeNull();
  });
});
