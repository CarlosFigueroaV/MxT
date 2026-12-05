// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readEmail, rememberEmail } from "../lib/credentials";
import { decodeCharge } from "../lib/charge";
import type { Foundation } from "../lib/foundation";
import { fundacion } from "./fundacion";

const KEY = "GAMFO5ECMCT5ABQSRAAALCPYWEWOZLO2PGUJGN6A7W6Z6ROXN6LNGMKW";
const TREASURY = "CCDKD5G2OPQUCAWODXWR7JPZJWENNZMKQU5E3J6HSPIUY5ZFWC3QWWZN";
const SECRET = "SBNWKZ5L6FDEBTJ4DSGMHA6J5PSS6N5ZDJ2OJTBKMFJ4MHGBGS46GSNU";

const m = vi.hoisted(() => ({
  wallet: null as unknown,
  load: vi.fn(),
  total: vi.fn(),
  secret: vi.fn(),
  forget: vi.fn(),
}));
vi.mock("../wallet/demo", () => ({ restoreDemo: () => m.wallet, demoSecret: m.secret, forgetDemo: m.forget }));
vi.mock("../lib/foundation", () => ({ loadFoundation: m.load }));
vi.mock("../lib/truway", async (importOriginal) => ({ ...(await importOriginal<typeof import("../lib/truway")>()), campaignTotal: m.total }));
vi.mock("../lib/rates", () => ({ copPerUsd: async () => ({ copPerUsd: "4000", source: "prueba", estimated: false }) }));

const usdc = (n: number) => BigInt(n) * 10_000_000n;
const flush = async () => {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
};
const foundation: Foundation = {
  name: "Fundación Luz",
  campaigns: [
    { id: "MxT-AB23CD", goal: "2000000", title: "Útiles 2027", at: 1_700_000_002_000 },
    { id: "MxT-ZZ99YY", title: "Sin meta", at: 1_700_000_001_000 },
  ],
};
const button = (el: HTMLElement, text: string) => [...el.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent?.startsWith(text))!;
const open = async () => {
  const el = fundacion();
  document.body.append(el);
  await flush();
  return el;
};

beforeEach(() => {
  m.wallet = { kind: "demo", publicKey: KEY, sign: async (x: string) => x };
  m.load.mockReset().mockResolvedValue(foundation);
  m.total.mockReset().mockResolvedValue(usdc(25));
  m.secret.mockReset().mockReturnValue(SECRET);
  m.forget.mockReset();
  localStorage.clear();
  location.hash = "#/fundacion";
});
afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe("Mi fundación: sin cuenta", () => {
  it("ofrece entrar con el código o crear la primera campaña, y no busca nada en la red", async () => {
    m.wallet = null;
    const el = await open();
    expect(el.querySelector('a[href="#/ingresar"]')).not.toBeNull();
    expect(el.querySelector('a[href="#/cobrar"]')).not.toBeNull();
    expect(m.load).not.toHaveBeenCalled();
  });
});

describe("Mi fundación: con cuenta", () => {
  it("muestra el nombre y cada campaña con su código y su causa", async () => {
    const el = await open();
    expect(el.querySelector("h1")!.textContent).toBe("Fundación Luz");
    expect(el.textContent).toContain("Útiles 2027");
    expect(el.textContent).toContain("MxT-AB23CD");
    expect(el.textContent).toContain("Sin meta");
    expect(el.querySelectorAll(".fcampaign")).toHaveLength(2);
  });

  it("lee de Truway lo recaudado de cada campaña y lo compara con su meta", async () => {
    const el = await open();
    expect(m.total).toHaveBeenCalledWith(TREASURY, "MxT-AB23CD");
    expect(m.total).toHaveBeenCalledWith(TREASURY, "MxT-ZZ99YY");
    const first = el.querySelector(".fcampaign")!;
    expect(first.textContent).toContain("$100.000");
    expect(first.textContent).toContain("de $2.000.000");
  });

  it("suma lo recaudado en todas las campañas", async () => {
    const el = await open();
    expect(el.querySelector(".foundation-total .amount")!.textContent).toBe("$200.000");
  });

  it("cada campaña se puede compartir de nuevo y tiene su panel público", async () => {
    const el = await open();
    const first = el.querySelector(".fcampaign")!;
    const share = first.querySelector<HTMLAnchorElement>('a[href^="#/campana/"]')!;
    const charge = decodeCharge(share.getAttribute("href")!.slice("#/campana/".length));
    expect(charge).toMatchObject({ to: KEY, merchant: "Fundación Luz", title: "Útiles 2027", campaign: "MxT-AB23CD", goal: "2000000", treasury: TREASURY });
    expect(first.querySelector("a[href^='#/panel/']")!.getAttribute("href")).toBe(`#/panel/${TREASURY}/MxT-AB23CD/2000000`);
    expect(el.querySelectorAll(".fcampaign")[1].querySelector("a[href^='#/panel/']")!.getAttribute("href")).toBe(`#/panel/${TREASURY}/MxT-ZZ99YY`);
  });

  it("si no se puede leer el total de una campaña lo dice, y las demás siguen", async () => {
    m.total.mockRejectedValueOnce(new Error("No pudimos leer el total de la campaña.")).mockResolvedValue(usdc(10));
    const el = await open();
    const [first, second] = [...el.querySelectorAll(".fcampaign")];
    expect(first.textContent).toContain("No pudimos leer");
    expect(second.textContent).toContain("$40.000");
  });

  it("sin campañas invita a crear la primera", async () => {
    m.load.mockResolvedValue({ name: "Fundación Luz", campaigns: [] });
    const el = await open();
    expect(el.textContent).toContain("Todavía no tienes campañas");
    expect(el.querySelector(".saved-empty a[href='#/cobrar']")!.textContent).toBe("Crear mi primera campaña");
    expect(m.total).not.toHaveBeenCalled();
  });

  it("muestra el país de la fundación", async () => {
    m.load.mockResolvedValue({ ...foundation, country: "CO" });
    const el = await open();
    expect(el.querySelector(".foundation-country")!.textContent).toBe("Colombia");
  });

  it("sin país no deja un renglón vacío", async () => {
    const el = await open();
    expect(el.querySelector(".foundation-country")!.hasAttribute("hidden")).toBe(true);
  });

  it("sin nombre guardado se llama Mi fundación", async () => {
    m.load.mockResolvedValue({ name: "", campaigns: [] });
    const el = await open();
    expect(el.querySelector("h1")!.textContent).toBe("Mi fundación");
  });

  it("tiene ← Volver y Nueva campaña", async () => {
    const el = await open();
    expect(el.textContent).toContain("← Volver");
    expect(el.querySelector('a[href="#/cobrar"]')!.textContent).toContain("Nueva campaña");
  });
});

describe("Mi fundación: código de acceso y salir", () => {
  it("el código está escondido hasta que se pide y entonces avisa que hay que guardarlo", async () => {
    const el = await open();
    expect(el.textContent).not.toContain(SECRET);
    button(el, "Mostrar mi código").click();
    expect(el.querySelector(".access-code")!.textContent).toBe(SECRET);
    expect(el.textContent).toContain("Guárdalo");
    button(el, "Ocultar").click();
    expect(el.textContent).not.toContain(SECRET);
  });

  it("copia el código al portapapeles", async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    const el = await open();
    button(el, "Mostrar mi código").click();
    button(el, "Copiar código").click();
    await flush();
    expect(writeText).toHaveBeenCalledWith(SECRET);
    expect(button(el, "¡Copiado!")).toBeDefined();
  });

  it("sin portapapeles muestra el código para copiarlo a mano", async () => {
    vi.stubGlobal("navigator", { clipboard: { writeText: vi.fn(async () => Promise.reject(new Error("inseguro"))) } });
    const prompt = vi.fn();
    vi.stubGlobal("prompt", prompt);
    const el = await open();
    button(el, "Mostrar mi código").click();
    button(el, "Copiar código").click();
    await flush();
    expect(prompt).toHaveBeenCalledWith("Copia tu código de acceso:", SECRET);
  });

  it("salir pide confirmar: si se arrepiente, nada cambia", async () => {
    vi.stubGlobal("confirm", vi.fn(() => false));
    const el = await open();
    button(el, "Salir").click();
    expect(m.forget).not.toHaveBeenCalled();
    expect(location.hash).toBe("#/fundacion");
  });

  it("quien entró con correo ve con cuál, y al salir se le dice que vuelve con su correo y contraseña", async () => {
    rememberEmail(KEY, "ana@fundacion.org");
    const confirm = vi.fn(() => true);
    vi.stubGlobal("confirm", confirm);
    const el = await open();
    expect(el.querySelector(".foundation-email")!.textContent).toContain("ana@fundacion.org");
    button(el, "Salir").click();
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("correo y contraseña"));
    expect(readEmail(KEY)).toBeNull();
    expect(m.forget).toHaveBeenCalledWith("cobrar");
  });

  it("sin correo (cuenta creada sin login) no muestra sesión y avisa del código de acceso", async () => {
    const el = await open();
    expect(el.querySelector(".foundation-email")).toBeNull();
  });

  it("al confirmar, olvida la cuenta de este navegador y vuelve a la portada", async () => {
    const confirm = vi.fn(() => true);
    vi.stubGlobal("confirm", confirm);
    const el = await open();
    button(el, "Salir").click();
    expect(confirm).toHaveBeenCalledWith(expect.stringContaining("código de acceso"));
    expect(m.forget).toHaveBeenCalledWith("cobrar");
    expect(location.hash).toBe("#/");
  });
});
