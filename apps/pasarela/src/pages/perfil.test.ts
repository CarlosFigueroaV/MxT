// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { perfil } from "./perfil";

const KEY = "GAMFO5ECMCT5ABQSRAAALCPYWEWOZLO2PGUJGN6A7W6Z6ROXN6LNGMKW";
const m = vi.hoisted(() => ({
  wallet: null as unknown,
  local: { name: "", campaigns: [] } as { name: string; country?: string; campaigns: unknown[] },
  name: vi.fn(),
  country: vi.fn(),
  publish: vi.fn(async () => undefined),
}));
vi.mock("../wallet/demo", () => ({ restoreDemo: () => m.wallet }));
vi.mock("../lib/foundation", () => ({ localFoundation: () => m.local, rememberName: m.name, rememberCountry: m.country, publishFoundation: m.publish }));

const wallet = { kind: "demo", publicKey: KEY, sign: async (x: string) => x };
const flush = async () => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
};
const open = () => {
  const el = perfil();
  document.body.append(el);
  return el;
};
const nameField = (el: HTMLElement) => el.querySelector<HTMLInputElement>('input[aria-label="Nombre de la organización"]')!;
const countryField = (el: HTMLElement) => el.querySelector<HTMLSelectElement>("select")!;
const submit = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('button[type="submit"]')!;
const later = (el: HTMLElement) => [...el.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent === "Completar más tarde")!;
const error = (el: HTMLElement) => el.querySelector('[role="alert"]')!.textContent!;
const fill = (el: HTMLElement, name: string, country: string) => {
  nameField(el).value = name;
  nameField(el).dispatchEvent(new Event("input"));
  countryField(el).value = country;
  countryField(el).dispatchEvent(new Event("change"));
};

beforeEach(() => {
  m.wallet = wallet;
  m.local = { name: "", campaigns: [] };
  m.name.mockClear();
  m.country.mockClear();
  m.publish.mockReset().mockResolvedValue(undefined);
  location.hash = "#/perfil";
});
afterEach(() => document.body.replaceChildren());

describe("Ya casi está", () => {
  it("pide el nombre de la organización y el país, y ofrece completarlo más tarde", () => {
    const el = open();
    expect(el.querySelector("h1")!.textContent).toBe("Ya casi está");
    expect(nameField(el)).not.toBeNull();
    expect(countryField(el).options[0].textContent).toBe("Seleccionar país");
    expect(countryField(el).querySelector('option[value="CO"]')!.textContent).toBe("Colombia");
    expect(submit(el).textContent).toBe("Entrar a mi panel");
    expect(later(el)).toBeDefined();
  });

  it("sin haber entrado manda a ingresar", () => {
    m.wallet = null;
    open();
    expect(location.hash).toBe("#/ingresar");
  });

  it("si ya había un nombre guardado lo muestra puesto", () => {
    m.local = { name: "Fundación Luz", campaigns: [] };
    expect(nameField(open()).value).toBe("Fundación Luz");
  });

  it("guarda el nombre y el país, los publica en la cuenta y entra al panel", async () => {
    const el = open();
    fill(el, "  Fundación Luz ", "CO");
    submit(el).click();
    await flush();
    expect(m.name).toHaveBeenCalledWith(KEY, "Fundación Luz");
    expect(m.country).toHaveBeenCalledWith(KEY, "CO");
    expect(m.publish).toHaveBeenCalledWith(wallet, { name: "Fundación Luz", country: "CO", campaigns: [] });
    expect(location.hash).toBe("#/fundacion");
  });

  it("sin nombre o sin país lo pide y no guarda nada", async () => {
    const el = open();
    fill(el, "", "CO");
    submit(el).click();
    await flush();
    expect(error(el)).toContain("nombre");
    fill(el, "Fundación Luz", "");
    submit(el).click();
    await flush();
    expect(error(el)).toContain("país");
    expect(m.name).not.toHaveBeenCalled();
    expect(location.hash).toBe("#/perfil");
  });

  it("si publicar en la cuenta falla, igual entra al panel", async () => {
    m.publish.mockRejectedValue(new Error("sin red"));
    const el = open();
    fill(el, "Fundación Luz", "CO");
    submit(el).click();
    await flush();
    expect(location.hash).toBe("#/fundacion");
  });

  it("Completar más tarde entra al panel sin guardar nada", () => {
    const el = open();
    fill(el, "Fundación Luz", "CO");
    later(el).click();
    expect(m.name).not.toHaveBeenCalled();
    expect(location.hash).toBe("#/fundacion");
  });
});
