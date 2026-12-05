// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readEmail } from "../lib/credentials";
import { ingresar as build } from "./ingresar";

const KEY = "GAMFO5ECMCT5ABQSRAAALCPYWEWOZLO2PGUJGN6A7W6Z6ROXN6LNGMKW";
const m = vi.hoisted(() => ({
  exists: vi.fn(),
  save: vi.fn(),
  create: vi.fn(),
  publish: vi.fn(async () => undefined),
  name: vi.fn(),
}));
vi.mock("../wallet/demo", () => ({ demoAccountExists: m.exists, saveDemo: m.save, createDemoFrom: m.create }));
vi.mock("../lib/credentials", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/credentials")>()),
  deriveSecret: async (email: string, password: string) => `S|${email.trim().toLowerCase()}|${password}`,
}));
vi.mock("../lib/foundation", () => ({ publishFoundation: m.publish, rememberName: m.name }));

const wallet = { kind: "demo", publicKey: KEY, sign: async (x: string) => x };
const flush = async () => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
};
const open = (next = "") => {
  const el = build(next);
  document.body.append(el);
  return el;
};
const field = (el: HTMLElement, label: string) => el.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)!;
const type = (el: HTMLElement, label: string, value: string) => {
  const input = field(el, label);
  input.value = value;
  input.dispatchEvent(new Event("input"));
};
const submit = (el: HTMLElement) => el.querySelector<HTMLButtonElement>('button[type="submit"]')!;
const toggle = (el: HTMLElement) => el.querySelector<HTMLButtonElement>(".auth-switch button")!;
const error = (el: HTMLElement) => el.querySelector('[role="alert"]')!.textContent!;

beforeEach(() => {
  localStorage.clear();
  location.hash = "#/ingresar";
  m.exists.mockReset().mockResolvedValue(true);
  m.save.mockReset().mockReturnValue(wallet);
  m.create.mockReset().mockResolvedValue(wallet);
  m.publish.mockClear();
  m.name.mockClear();
});
afterEach(() => document.body.replaceChildren());

describe("pantalla de entrada: aspecto y modos", () => {
  it("lleva la marca y empieza en iniciar sesión cuando se entra desde la cabecera", () => {
    const el = open();
    expect(el.querySelector(".auth-brand")!.textContent).toContain("Truway");
    expect(el.querySelector("h1")!.textContent).toBe("Entra a tu fundación");
    expect(field(el, "Nombre de tu fundación").closest("label")!.hidden).toBe(true);
    expect(submit(el).textContent).toContain("Iniciar sesión");
    expect(field(el, "Contraseña").type).toBe("password");
    expect(field(el, "Correo").type).toBe("email");
  });

  it("desde Recibir donaciones empieza creando la fundación, con su nombre", () => {
    const el = open("cobrar");
    expect(el.querySelector("h1")!.textContent).toBe("Crea tu fundación");
    expect(field(el, "Nombre de tu fundación")).not.toBeNull();
    expect(submit(el).textContent).toContain("Crear mi fundación");
    expect(el.textContent).toContain("no podemos recuperar");
  });

  it("se cambia entre crear e iniciar sesión", () => {
    const el = open("cobrar");
    toggle(el).click();
    expect(el.querySelector("h1")!.textContent).toBe("Entra a tu fundación");
    toggle(el).click();
    expect(el.querySelector("h1")!.textContent).toBe("Crea tu fundación");
  });

  it("ofrece el código de acceso como otra forma de entrar y ← Volver", () => {
    const el = open();
    expect(el.querySelector('a[href="#/codigo"]')).not.toBeNull();
    expect(el.textContent).toContain("← Volver");
  });
});

describe("revisar lo escrito", () => {
  it("un correo o contraseña que no sirven se explican sin ir a la red", async () => {
    const el = open();
    type(el, "Correo", "ana");
    type(el, "Contraseña", "12345678");
    submit(el).click();
    await flush();
    expect(error(el)).toContain("correo");
    type(el, "Correo", "ana@fundacion.org");
    type(el, "Contraseña", "corta");
    submit(el).click();
    await flush();
    expect(error(el)).toContain("8 caracteres");
    expect(m.exists).not.toHaveBeenCalled();
  });

  it("al crear, el nombre de la fundación es obligatorio", async () => {
    const el = open("cobrar");
    type(el, "Correo", "ana@fundacion.org");
    type(el, "Contraseña", "12345678");
    submit(el).click();
    await flush();
    expect(error(el)).toContain("nombre");
    expect(m.create).not.toHaveBeenCalled();
  });
});

describe("iniciar sesión", () => {
  const fill = (el: HTMLElement) => {
    type(el, "Correo", " Ana@Fundacion.org ");
    type(el, "Contraseña", "12345678");
  };

  it("con la cuenta existente la guarda en este navegador y va a Mi fundación", async () => {
    const el = open();
    fill(el);
    submit(el).click();
    await flush();
    expect(m.save).toHaveBeenCalledWith("cobrar", "S|ana@fundacion.org|12345678");
    expect(readEmail(KEY)).toBe("ana@fundacion.org");
    expect(location.hash).toBe("#/fundacion");
  });

  it("desde Recibir donaciones sigue a la campaña", async () => {
    const el = open("cobrar");
    toggle(el).click();
    fill(el);
    submit(el).click();
    await flush();
    expect(location.hash).toBe("#/cobrar");
  });

  it("si no hay cuenta con esos datos dice que el correo o la contraseña están mal y no guarda nada", async () => {
    m.exists.mockResolvedValue(false);
    const el = open();
    fill(el);
    submit(el).click();
    await flush();
    expect(error(el)).toContain("Correo o contraseña incorrectos");
    expect(m.save).not.toHaveBeenCalled();
    expect(location.hash).toBe("#/ingresar");
    expect(submit(el).disabled).toBe(false);
  });

  it("si la red falla lo dice y deja reintentar", async () => {
    m.exists.mockRejectedValue(new Error("No pudimos revisar el código ahora. Revisa tu internet e inténtalo de nuevo."));
    const el = open();
    fill(el);
    submit(el).click();
    await flush();
    expect(error(el)).toContain("internet");
    expect(submit(el).disabled).toBe(false);
  });

  it("mientras revisa no deja enviar dos veces", async () => {
    let finish: (v: boolean) => void = () => undefined;
    m.exists.mockReturnValue(new Promise<boolean>((r) => (finish = r)));
    const el = open();
    fill(el);
    submit(el).click();
    await flush();
    expect(submit(el).disabled).toBe(true);
    expect(submit(el).textContent).toContain("Entrando");
    submit(el).click();
    expect(m.exists).toHaveBeenCalledOnce();
    finish(true);
    await flush();
  });
});

describe("crear la fundación", () => {
  const fill = (el: HTMLElement) => {
    type(el, "Nombre de tu fundación", "  Fundación Luz ");
    type(el, "Correo", "ana@fundacion.org");
    type(el, "Contraseña", "12345678");
  };

  it("crea la cuenta nueva, guarda nombre y correo, la publica y sigue a la campaña", async () => {
    m.exists.mockResolvedValue(false);
    const el = open("cobrar");
    fill(el);
    submit(el).click();
    await flush();
    expect(m.create).toHaveBeenCalledWith("cobrar", "S|ana@fundacion.org|12345678", expect.any(Function));
    expect(m.name).toHaveBeenCalledWith(KEY, "Fundación Luz");
    expect(m.publish).toHaveBeenCalledWith(wallet, { name: "Fundación Luz", campaigns: [] });
    expect(readEmail(KEY)).toBe("ana@fundacion.org");
    expect(location.hash).toBe("#/cobrar");
  });

  it("cuenta lo que va pasando mientras se crea", async () => {
    m.exists.mockResolvedValue(false);
    let step: (s: "fondear") => void = () => undefined;
    let finish: (w: unknown) => void = () => undefined;
    m.create.mockImplementation((_r: string, _s: string, onStep: (s: "fondear") => void) => {
      step = onStep;
      return new Promise((r) => (finish = r));
    });
    const el = open("cobrar");
    fill(el);
    submit(el).click();
    await flush();
    step("fondear");
    expect(el.querySelector('[role="status"]')!.textContent).toContain("saldo de prueba");
    finish(wallet);
    await flush();
  });

  it("si ese correo y contraseña ya tienen fundación, manda a iniciar sesión sin crear nada", async () => {
    const el = open("cobrar");
    fill(el);
    submit(el).click();
    await flush();
    expect(error(el)).toContain("ya tiene una fundación");
    expect(m.create).not.toHaveBeenCalled();
  });

  it("si publicar el nombre en la red falla, igual entra", async () => {
    m.exists.mockResolvedValue(false);
    m.publish.mockRejectedValueOnce(new Error("sin red"));
    const el = open("cobrar");
    fill(el);
    submit(el).click();
    await flush();
    expect(location.hash).toBe("#/cobrar");
  });

  it("si no se puede crear la cuenta lo dice y deja reintentar", async () => {
    m.exists.mockResolvedValue(false);
    m.create.mockRejectedValue(new Error("No pudimos darte saldo de prueba. Inténtalo en un minuto."));
    const el = open("cobrar");
    fill(el);
    submit(el).click();
    await flush();
    expect(error(el)).toContain("saldo de prueba");
    expect(submit(el).disabled).toBe(false);
    expect(location.hash).toBe("#/ingresar");
  });
});
