// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { decodeCharge } from "../lib/charge";
import type { AccountStatus } from "../wallet/prepare-account";
import { cobrar } from "./cobrar";

const FOUNDATION = "GAMFO5ECMCT5ABQSRAAALCPYWEWOZLO2PGUJGN6A7W6Z6ROXN6LNGMKW";
const TREASURY = "CCDKD5G2OPQUCAWODXWR7JPZJWENNZMKQU5E3J6HSPIUY5ZFWC3QWWZN";

// La cuenta de prueba se controla desde la prueba: así se ve cada estado sin ir a la red.
const account = vi.hoisted(() => ({
  status: { kind: "creating", step: "crear" } as AccountStatus,
  listener: (_: AccountStatus) => undefined as void,
  retry: vi.fn(),
}));
vi.mock("../wallet/prepare-account", () => ({
  prepareAccount: () => ({
    status: () => account.status,
    subscribe(next: (s: AccountStatus) => void) {
      account.listener = next;
      next(account.status);
    },
    retry: account.retry,
  }),
}));
const set = (s: AccountStatus) => {
  account.status = s;
  account.listener(s);
};
const live = vi.hoisted(() => vi.fn());
vi.mock("../ui/campaign-live", () => ({ campaignLive: live }));
vi.mock("qrcode", () => ({ toCanvas: vi.fn(async () => undefined) }));
vi.mock("../lib/rates", () => ({ copPerUsd: async () => ({ copPerUsd: "4000", source: "prueba", estimated: false }) }));
vi.mock("../lib/public-url", () => ({ publicBase: () => "https://truway.test/" }));

const flush = () => new Promise((r) => setTimeout(r, 0));
const button = (el: HTMLElement, text: string) => [...el.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent?.startsWith(text))!;
const input = (el: HTMLElement, placeholder: string) => el.querySelector<HTMLInputElement>(`input[placeholder="${placeholder}"]`)!;
const type = (field: HTMLInputElement, value: string) => {
  field.value = value;
  field.dispatchEvent(new Event("input"));
};
/** El enlace de donación que se comparte, leído del botón de WhatsApp. */
const sharedCharge = (el: HTMLElement) => {
  const wa = el.querySelector<HTMLAnchorElement>('a[href^="https://wa.me/"]')!;
  const link = decodeURIComponent(wa.href.split("text=")[1]);
  expect(link.startsWith("https://truway.test/#/pagar/")).toBe(true);
  return decodeCharge(link.split("#/pagar/")[1]);
};

beforeEach(() => {
  account.status = { kind: "creating", step: "crear" };
  account.retry.mockReset();
  live.mockReset().mockImplementation(() => document.createElement("section"));
});
afterEach(() => {
  document.body.replaceChildren();
  vi.unstubAllGlobals();
});

describe("Recibir donaciones: tu campaña", () => {
  it("mientras se crea la cuenta muestra el paso y no deja crear el enlace", () => {
    const el = cobrar();
    expect(el.textContent).toContain("Creando tu cuenta de prueba");
    expect(button(el, "Crear enlace").disabled).toBe(true);
    set({ kind: "creating", step: "activar" });
    expect(el.textContent).toContain("Activando dólares digitales");
    set({ kind: "ready", publicKey: FOUNDATION });
    expect(el.textContent).toContain("Tu cuenta de prueba está lista");
    expect(button(el, "Crear enlace").disabled).toBe(false);
  });

  it("si la cuenta falla lo dice y ofrece reintentar", () => {
    const el = cobrar();
    set({ kind: "failed", message: "No pudimos crear tu cuenta de prueba." });
    expect(el.querySelector(".account-status.failed")!.textContent).toContain("No pudimos crear tu cuenta");
    button(el, "Reintentar").click();
    expect(account.retry).toHaveBeenCalledOnce();
  });

  it("la meta se escribe con separador de miles y los atajos la llenan", () => {
    const el = cobrar();
    const goal = el.querySelector<HTMLInputElement>(".goal-amount")!;
    type(goal, "5000000");
    expect(goal.value).toBe("$5.000.000");
    expect(el.textContent).toContain("Meta: $5.000.000. Cada quien dona lo que quiera.");
    button(el, "$10.000.000").click();
    expect(goal.value).toBe("$10.000.000");
  });

  it("con meta: el enlace lleva la meta, la cuenta y la tesorería Truway", async () => {
    const el = cobrar();
    set({ kind: "ready", publicKey: FOUNDATION });
    await flush();
    type(input(el, "Ej. Fundación Manos Unidas"), "  Fundación Luz  ");
    type(input(el, "Útiles escolares 2027"), "Útiles 2027");
    type(el.querySelector<HTMLInputElement>(".goal-amount")!, "2.000.000");
    button(el, "Crear enlace").click();
    const charge = sharedCharge(el);
    expect(charge).toMatchObject({ to: FOUNDATION, asset: "USDC", amount: "12.5", merchant: "Fundación Luz", title: "Útiles 2027", treasury: TREASURY, goal: "2000000" });
    expect(charge.campaign).toBe(charge.memo);
    expect(el.querySelector(".amount")!.textContent).toBe("$2.000.000");
    expect(el.querySelector<HTMLAnchorElement>('a[href^="#/panel/"]')!.getAttribute("href")).toBe(`#/panel/${TREASURY}/${charge.memo}/2000000`);
    expect(live).toHaveBeenCalledWith(TREASURY, charge.memo, "2000000");
  });

  it("sin límite: el enlace no lleva meta y el nombre vacío queda como Mi fundación", () => {
    const el = cobrar();
    set({ kind: "ready", publicKey: FOUNDATION });
    button(el, "Sin límite").click();
    expect(el.querySelector<HTMLElement>(".goal-box")!.hidden).toBe(true);
    expect(el.textContent).toContain("Sin límite: la campaña recibe donaciones sin una cifra final.");
    button(el, "Crear enlace").click();
    const charge = sharedCharge(el);
    expect(charge.goal).toBeUndefined();
    expect(charge.merchant).toBe("Mi fundación");
    expect(el.querySelector(".amount")!.textContent).toBe("Sin límite");
    expect(el.querySelector<HTMLAnchorElement>('a[href^="#/panel/"]')!.getAttribute("href")).toBe(`#/panel/${TREASURY}/${charge.memo}`);
  });

  it("con meta pero sin escribirla no crea el enlace y lleva al campo", () => {
    const el = cobrar();
    document.body.append(el);
    set({ kind: "ready", publicKey: FOUNDATION });
    button(el, "Sin límite").click();
    button(el, "Con meta").click();
    button(el, "Crear enlace").click();
    expect(el.querySelector(".goal-amount")).not.toBeNull();
    expect(document.activeElement).toBe(el.querySelector(".goal-amount"));
  });
});

describe("Recibir donaciones: compartir", () => {
  const share = () => {
    const el = cobrar();
    set({ kind: "ready", publicKey: FOUNDATION });
    button(el, "Sin límite").click();
    button(el, "Crear enlace").click();
    return el;
  };

  it("copia el enlace al portapapeles", async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    const el = share();
    button(el, "Copiar enlace").click();
    await flush();
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("https://truway.test/#/pagar/"));
    expect(button(el, "¡Copiado!")).toBeDefined();
  });

  it("sin portapapeles (http en el celular) muestra el enlace para copiarlo a mano", async () => {
    vi.stubGlobal("navigator", { clipboard: { writeText: vi.fn(async () => Promise.reject(new Error("inseguro"))) } });
    const prompt = vi.fn();
    vi.stubGlobal("prompt", prompt);
    const el = share();
    button(el, "Copiar enlace").click();
    await flush();
    expect(prompt).toHaveBeenCalledWith("Copia el enlace de donación:", expect.stringContaining("#/pagar/"));
  });
});
