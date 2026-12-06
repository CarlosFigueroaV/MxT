// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { encodeCharge, type Charge } from "../lib/charge";
import { campana } from "./campana";

const FOUNDATION = "GAMFO5ECMCT5ABQSRAAALCPYWEWOZLO2PGUJGN6A7W6Z6ROXN6LNGMKW";
const TREASURY = "CCDKD5G2OPQUCAWODXWR7JPZJWENNZMKQU5E3J6HSPIUY5ZFWC3QWWZN";

const live = vi.hoisted(() => vi.fn());
vi.mock("../ui/campaign-live", () => ({ campaignLive: live }));
const qr = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock("qrcode", () => ({ toCanvas: qr }));
vi.mock("../lib/public-url", () => ({ publicBase: () => "https://truway.test/" }));

const base: Charge = { v: 1, to: FOUNDATION, asset: "USDC", amount: "12.5", memo: "MxT-AB23CD", merchant: "Fundación Luz", title: "Útiles 2027", treasury: TREASURY, campaign: "MxT-AB23CD", goal: "2000000" };
const flush = () => new Promise((r) => setTimeout(r, 0));
const button = (el: HTMLElement, text: string) => [...el.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent?.startsWith(text))!;
const open = (charge: Charge = base) => campana(encodeCharge(charge));

beforeEach(() => {
  live.mockReset().mockImplementation(() => document.createElement("section"));
  qr.mockClear();
});
afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe("Tu campaña: QR y opciones para compartir", () => {
  it("muestra la causa, la meta, el QR del enlace y las tres opciones", () => {
    const el = open();
    expect(el.textContent).toContain("Útiles 2027");
    expect(el.querySelector(".amount")!.textContent).toBe("$2.000.000");
    expect(el.textContent).toContain("código MxT-AB23CD");
    expect(qr).toHaveBeenCalledWith(el.querySelector("canvas"), expect.stringContaining("https://truway.test/#/pagar/"), expect.anything());
    expect(button(el, "Copiar enlace")).toBeDefined();
    expect(el.querySelector('a[href^="https://wa.me/"]')).not.toBeNull();
    expect(live).toHaveBeenCalledWith(TREASURY, "MxT-AB23CD", "2000000");
  });

  it("el botón del panel lleva al tablero de la fundación, no al panel público claro", () => {
    const el = open();
    const panel = [...el.querySelectorAll<HTMLAnchorElement>("a")].find((a) => a.textContent === "Abrir mi panel")!;
    expect(panel.getAttribute("href")).toBe("#/fundacion");
    expect(el.querySelector('a[href^="#/panel/"]')).toBeNull();
    expect(el.textContent).not.toContain("Abrir el panel público");
  });

  it("sin meta dice Sin límite", () => {
    const { goal: _goal, ...unlimited } = base;
    const el = open(unlimited);
    expect(el.querySelector(".amount")!.textContent).toBe("Sin límite");
  });

  it("se puede volver a abrir con solo el enlace: es una pantalla con dirección propia", () => {
    const first = open().querySelector<HTMLAnchorElement>('a[href^="https://wa.me/"]')!.href;
    const second = open().querySelector<HTMLAnchorElement>('a[href^="https://wa.me/"]')!.href;
    expect(second).toBe(first);
  });

  it("copia el enlace al portapapeles", async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    const el = open();
    button(el, "Copiar enlace").click();
    await flush();
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("https://truway.test/#/pagar/"));
    expect(button(el, "¡Copiado!")).toBeDefined();
  });

  it("sin portapapeles (http en el celular) muestra el enlace para copiarlo a mano", async () => {
    vi.stubGlobal("navigator", { clipboard: { writeText: vi.fn(async () => Promise.reject(new Error("inseguro"))) } });
    const prompt = vi.fn();
    vi.stubGlobal("prompt", prompt);
    const el = open();
    button(el, "Copiar enlace").click();
    await flush();
    expect(prompt).toHaveBeenCalledWith("Copia el enlace de donación:", expect.stringContaining("#/pagar/"));
  });

  it("un enlace roto se explica y no arma nada", () => {
    const el = campana("esto-no-es-un-enlace");
    expect(el.querySelector("h1")!.textContent).toBe("Este enlace no funciona");
    expect(live).not.toHaveBeenCalled();
  });

  it("un enlace de pago directo (sin tesorería) no es una campaña", () => {
    const { treasury: _t, campaign: _c, ...direct } = base;
    const el = open(direct);
    expect(el.querySelector("h1")!.textContent).toBe("Este enlace no es de una campaña");
    expect(live).not.toHaveBeenCalled();
  });

  it("tiene ← Volver", () => {
    expect(open().textContent).toContain("← Volver");
  });
});
