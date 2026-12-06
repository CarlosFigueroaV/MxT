// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { decodeCharge } from "../lib/charge";
import { localFoundation, rememberCampaign } from "../lib/foundation";
import type { AccountStatus } from "../wallet/prepare-account";
import { cobrar } from "./cobrar";

const FOUNDATION = "GAMFO5ECMCT5ABQSRAAALCPYWEWOZLO2PGUJGN6A7W6Z6ROXN6LNGMKW";
const OWN_TREASURY = "CDMFCWRNCSLMR7O2WPDBDITI7CHI5255VUESJ2Y5OATZ2DE4NO7TNMTM";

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
const chain = vi.hoisted(() => ({ publish: vi.fn(async () => undefined) }));
vi.mock("../lib/foundation", async (importOriginal) => ({ ...(await importOriginal<typeof import("../lib/foundation")>()), publishFoundation: chain.publish }));
const treasury = vi.hoisted(() => ({ ensure: vi.fn() }));
vi.mock("../lib/treasury", () => ({ ensureTreasury: treasury.ensure }));
vi.mock("../wallet/demo", () => ({ demoSecret: () => "SDEMOSECRET", restoreDemo: () => ({ kind: "demo", publicKey: "GAMFO5ECMCT5ABQSRAAALCPYWEWOZLO2PGUJGN6A7W6Z6ROXN6LNGMKW", sign: async (x: string) => x }) }));
const live = vi.hoisted(() => vi.fn());
vi.mock("../ui/campaign-live", () => ({ campaignLive: live }));
vi.mock("qrcode", () => ({ toCanvas: vi.fn(async () => undefined) }));
vi.mock("../lib/rates", async (importOriginal) => ({ ...(await importOriginal<typeof import("../lib/rates")>()), copPerUsd: async () => ({ copPerUsd: "4000", source: "prueba", estimated: false }) }));
vi.mock("../lib/public-url", () => ({ publicBase: () => "https://truway.test/" }));

const flush = () => new Promise((r) => setTimeout(r, 0));
const button = (el: HTMLElement, text: string) => [...el.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent?.startsWith(text))!;
const input = (el: HTMLElement, placeholder: string) => el.querySelector<HTMLInputElement>(`input[placeholder="${placeholder}"]`)!;
const type = (field: HTMLInputElement, value: string) => {
  field.value = value;
  field.dispatchEvent(new Event("input"));
};
/** Al crear el enlace la app abre la pantalla de la campaña (`#/campana/<datos>`): se lee su cobro. */
const createdCharge = () => {
  expect(location.hash.startsWith("#/campana/")).toBe(true);
  return decodeCharge(location.hash.slice("#/campana/".length));
};

beforeEach(() => {
  location.hash = "";
  localStorage.clear();
  chain.publish.mockClear();
  treasury.ensure.mockReset().mockImplementation(async () => ({ treasury: OWN_TREASURY, treasuryAt: Date.now() }));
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

  it("con meta: el enlace lleva la meta, la cuenta y la tesorería propia de la fundación", async () => {
    const el = cobrar();
    set({ kind: "ready", publicKey: FOUNDATION });
    await flush();
    type(input(el, "Ej. Fundación Manos Unidas"), "  Fundación Luz  ");
    type(input(el, "Útiles escolares 2027"), "Útiles 2027");
    type(el.querySelector<HTMLInputElement>(".goal-amount")!, "2.000.000");
    button(el, "Crear enlace").click();
    await flush();
    const charge = createdCharge();
    expect(charge).toMatchObject({ to: FOUNDATION, asset: "USDC", amount: "12.5", merchant: "Fundación Luz", title: "Útiles 2027", treasury: OWN_TREASURY, goal: "2000000" });
    expect(charge.campaign).toBe(charge.memo);
  });

  it("sin límite: el enlace no lleva meta y el nombre vacío queda como Mi fundación", async () => {
    const el = cobrar();
    set({ kind: "ready", publicKey: FOUNDATION });
    button(el, "Sin límite").click();
    expect(el.querySelector<HTMLElement>(".goal-box")!.hidden).toBe(true);
    expect(el.textContent).toContain("Sin límite: la campaña recibe donaciones sin una cifra final.");
    button(el, "Crear enlace").click();
    await flush();
    const charge = createdCharge();
    expect(charge.goal).toBeUndefined();
    expect(charge.merchant).toBe("Mi fundación");
  });

  it("con meta pero sin escribirla no crea el enlace y lleva al campo", async () => {
    const el = cobrar();
    document.body.append(el);
    set({ kind: "ready", publicKey: FOUNDATION });
    button(el, "Sin límite").click();
    button(el, "Con meta").click();
    button(el, "Crear enlace").click();
    await flush();
    expect(el.querySelector(".goal-amount")).not.toBeNull();
    expect(document.activeElement).toBe(el.querySelector(".goal-amount"));
  });

  it("la campaña queda guardada en su fundación y se publica en su cuenta", async () => {
    const el = cobrar();
    set({ kind: "ready", publicKey: FOUNDATION });
    type(input(el, "Ej. Fundación Manos Unidas"), "Fundación Luz");
    type(input(el, "Útiles escolares 2027"), "Útiles 2027");
    type(el.querySelector<HTMLInputElement>(".goal-amount")!, "2.000.000");
    button(el, "Crear enlace").click();
    await flush();
    const charge = createdCharge();
    const saved = localFoundation(FOUNDATION);
    expect(saved.name).toBe("Fundación Luz");
    expect(saved.campaigns).toEqual([expect.objectContaining({ id: charge.memo, goal: "2000000", title: "Útiles 2027" })]);
    await flush();
    expect(chain.publish).toHaveBeenCalledWith(expect.objectContaining({ publicKey: FOUNDATION }), { name: "Fundación Luz", campaigns: saved.campaigns });
  });

  it("si publicar en la cuenta falla, la campaña igual se crea", async () => {
    chain.publish.mockRejectedValueOnce(new Error("sin red"));
    const el = cobrar();
    set({ kind: "ready", publicKey: FOUNDATION });
    button(el, "Sin límite").click();
    button(el, "Crear enlace").click();
    await flush();
    await flush();
    expect(createdCharge().merchant).toBe("Mi fundación");
    expect(localFoundation(FOUNDATION).campaigns).toHaveLength(1);
  });

  it("una fundación que ya entró ve su nombre puesto", () => {
    rememberCampaign(FOUNDATION, "Fundación Luz", { id: "MxT-AB23CD", title: "Antes", at: 1_700_000_000_000 });
    const el = cobrar();
    set({ kind: "ready", publicKey: FOUNDATION });
    expect(input(el, "Ej. Fundación Manos Unidas").value).toBe("Fundación Luz");
  });

  it("no pisa el nombre que la persona ya escribió", () => {
    rememberCampaign(FOUNDATION, "Fundación Luz", { id: "MxT-AB23CD", title: "Antes", at: 1_700_000_000_000 });
    const el = cobrar();
    type(input(el, "Ej. Fundación Manos Unidas"), "Otra");
    set({ kind: "ready", publicKey: FOUNDATION });
    expect(input(el, "Ej. Fundación Manos Unidas").value).toBe("Otra");
  });

  it("al crear la primera campaña prepara la tesorería de la fundación y avisa mientras tanto", async () => {
    let finish: (v: { treasury: string; treasuryAt: number }) => void = () => undefined;
    treasury.ensure.mockImplementation(() => new Promise((r) => (finish = r)));
    const el = cobrar();
    set({ kind: "ready", publicKey: FOUNDATION });
    button(el, "Sin límite").click();
    button(el, "Crear enlace").click();
    await flush();
    expect(el.textContent).toContain("Creando la tesorería de tu fundación");
    expect(location.hash).toBe("");
    expect(treasury.ensure).toHaveBeenCalledWith(expect.objectContaining({ publicKey: FOUNDATION }), "SDEMOSECRET");
    finish({ treasury: OWN_TREASURY, treasuryAt: Date.now() });
    await flush();
    expect(createdCharge().treasury).toBe(OWN_TREASURY);
  });

  it("si no se puede crear la tesorería lo dice, no avanza y deja volver a intentar", async () => {
    const failure = new Error("No pudimos crear la tesorería de tu fundación. Tu campaña no se perdió: inténtalo de nuevo.");
    treasury.ensure.mockRejectedValueOnce(failure).mockRejectedValueOnce(failure); // la precarga y el clic
    const el = cobrar();
    set({ kind: "ready", publicKey: FOUNDATION });
    button(el, "Sin límite").click();
    button(el, "Crear enlace").click();
    await flush();
    expect(el.querySelector(".account-status.failed")!.textContent).toContain("No pudimos crear la tesorería");
    expect(location.hash).toBe("");
    expect(localFoundation(FOUNDATION).campaigns).toHaveLength(0);
    expect(button(el, "Crear enlace").disabled).toBe(false);
    button(el, "Crear enlace").click();
    await flush();
    expect(createdCharge().treasury).toBe(OWN_TREASURY);
  });

  it("en cuanto la cuenta está lista empieza a crear la tesorería, sin esperar el clic", async () => {
    const el = cobrar();
    expect(treasury.ensure).not.toHaveBeenCalled();
    set({ kind: "ready", publicKey: FOUNDATION });
    await flush();
    expect(treasury.ensure).toHaveBeenCalledWith(expect.objectContaining({ publicKey: FOUNDATION }), "SDEMOSECRET");
    expect(el.textContent).not.toContain("Creando la tesorería");
    expect(button(el, "Crear enlace").disabled).toBe(false);
  });

  it("si la precarga falla no muestra error: el clic lo vuelve a intentar", async () => {
    treasury.ensure.mockRejectedValueOnce(new Error("falló en segundo plano"));
    const el = cobrar();
    set({ kind: "ready", publicKey: FOUNDATION });
    await flush();
    expect(el.querySelector(".account-status.failed")).toBeNull();
    button(el, "Sin límite").click();
    button(el, "Crear enlace").click();
    await flush();
    expect(createdCharge().treasury).toBe(OWN_TREASURY);
  });
});
