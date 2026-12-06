// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { encodeCharge, type Charge } from "../lib/charge";
import { savedDonations } from "../lib/my-donations";
import { USDC_ISSUER } from "../lib/network";
import type { Quote } from "../lib/quotes";
import type { Wallet } from "../wallet/types";
import { donar } from "./donar";

const FOUNDATION = "GAMFO5ECMCT5ABQSRAAALCPYWEWOZLO2PGUJGN6A7W6Z6ROXN6LNGMKW";
const DONOR = "GBGS46GSNUBTNWKZ5L6FDEBTJ4DSGMHA6J5PSS6N5ZDJ2OJTBKMFJ4MH";
const TREASURY = "CCDKD5G2OPQUCAWODXWR7JPZJWENNZMKQU5E3J6HSPIUY5ZFWC3QWWZN";
const HASH = "cb0fd8774dbcf45bab5355dae383b06eb0ad818c2d6fe2371bbef21755401f04";
const usdc = (units: number) => BigInt(units) * 10_000_000n;

const m = vi.hoisted(() => ({
  balances: [] as unknown[],
  quote: vi.fn(),
  campaignTotal: vi.fn(),
  fundDonation: vi.fn(),
  isOfficialTreasury: vi.fn(),
  pay: vi.fn(),
  convertToUsdc: vi.fn(),
  createDemo: vi.fn(),
  restoreDemo: vi.fn(),
  forgetDemo: vi.fn(),
  connectFreighter: vi.fn(),
  prepareWallet: vi.fn(),
  celebrate: vi.fn(),
}));
vi.mock("../lib/network", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/network")>()),
  horizon: () => ({ loadAccount: async () => ({ balances: m.balances }) }),
}));
vi.mock("../lib/quotes", () => ({ quote: m.quote }));
vi.mock("../lib/rates", () => ({ copPerUsd: async () => ({ copPerUsd: "4000", source: "prueba", estimated: false }) }));
vi.mock("../lib/truway", () => ({
  NOT_OFFICIAL_TREASURY: "Este enlace apunta a una tesorería que no es de Truway.",
  campaignTotal: m.campaignTotal,
  fundDonation: m.fundDonation,
  isOfficialTreasury: m.isOfficialTreasury,
}));
vi.mock("../lib/payments", () => ({ pay: m.pay, convertToUsdc: m.convertToUsdc }));
vi.mock("../wallet/demo", () => ({ createDemo: m.createDemo, restoreDemo: m.restoreDemo, forgetDemo: m.forgetDemo }));
vi.mock("../wallet/freighter", () => ({ connectFreighter: m.connectFreighter }));
vi.mock("../wallet/prepare-wallet", () => ({ prepareWallet: m.prepareWallet }));
vi.mock("../ui/celebrate", () => ({ celebrate: m.celebrate }));

const wallet: Wallet = { kind: "demo", publicKey: DONOR, sign: async (x) => x };
const q = (send: "USDC" | "XLM", destAmount: string): Quote => ({ send, sendAmount: send === "USDC" ? destAmount : "80", sendMax: "81", dest: "USDC", destAmount, path: [], at: 0 });
const campaign: Charge = { v: 1, to: FOUNDATION, asset: "USDC", amount: "12.5", memo: "MxT-AB23CD", merchant: "Fundación Luz", title: "Útiles 2027", treasury: TREASURY, campaign: "MxT-AB23CD", goal: "200000" };
const flush = () => new Promise((r) => setTimeout(r, 0));
const donateButton = (el: HTMLElement) => el.querySelector<HTMLButtonElement>(".btn-dark")!;
const button = (el: HTMLElement, text: string) => [...el.querySelectorAll<HTMLButtonElement>("button")].find((b) => b.textContent?.includes(text))!;

/** Escribe el monto en el campo libre, como lo haría una persona, y espera las cotizaciones. */
async function typeAmount(el: HTMLElement, pesos: string): Promise<void> {
  const input = el.querySelector<HTMLInputElement>("input.amount-input")!;
  input.value = pesos;
  input.dispatchEvent(new Event("input"));
  await flush();
  await flush();
}

/** Abre el enlace y espera la tasa y la meta. Con `pesos` escribe ese monto; con "" lo deja vacío. */
async function open(charge: Charge = campaign, pesos = "50000"): Promise<HTMLElement> {
  const el = donar(encodeCharge(charge));
  document.body.append(el);
  await flush();
  await flush();
  if (pesos && el.querySelector("input.amount-input")) await typeAmount(el, pesos);
  return el;
}

beforeEach(() => {
  m.balances = [{ asset_type: "credit_alphanum4", asset_code: "USDC", asset_issuer: USDC_ISSUER }];
  m.quote.mockReset().mockImplementation(async (send: "USDC" | "XLM", _dest: string, amount: string) => q(send, amount));
  m.campaignTotal.mockReset().mockResolvedValue(usdc(25));
  m.isOfficialTreasury.mockReset().mockResolvedValue(true);
  m.fundDonation.mockReset().mockResolvedValue({ hash: HASH, ledger: 9, elapsedMs: 4100, total: 375_000_000n });
  m.pay.mockReset().mockResolvedValue({ hash: HASH, ledger: 9, elapsedMs: 4600 });
  m.convertToUsdc.mockReset().mockResolvedValue({ hash: "c", ledger: 8, elapsedMs: 1 });
  m.createDemo.mockReset().mockResolvedValue(wallet);
  m.restoreDemo.mockReset().mockReturnValue(null);
  m.forgetDemo.mockReset();
  localStorage.clear();
  m.connectFreighter.mockReset();
  m.prepareWallet.mockReset().mockResolvedValue(undefined);
  m.celebrate.mockReset();
});
afterEach(() => document.body.replaceChildren());

describe("Donar a una campaña de Truway", () => {
  it("un enlace roto se explica sin mostrar nada más", () => {
    const el = donar("esto-no-es-un-enlace");
    expect(el.querySelector("h1")!.textContent).toBe("Este enlace no funciona");
    expect(el.querySelector("button")).toBeNull();
  });

  it("muestra la fundación, la causa y cuánto lleva la campaña hacia su meta", async () => {
    const el = await open();
    expect(el.textContent).toContain("Fundación Luz");
    expect(el.querySelector("h1")!.textContent).toBe("Útiles 2027");
    expect(el.querySelector(".goal")!.textContent).toContain("$100.000");
    expect(el.querySelector(".goal")!.textContent).toContain("de $200.000");
    expect(m.campaignTotal).toHaveBeenCalledWith(TREASURY, "MxT-AB23CD");
    expect(donateButton(el).textContent).toContain("Donar $50.000");
    expect(donateButton(el).disabled).toBe(false);
  });

  it("desde el principio ofrece ver cómo van las donaciones de la campaña", async () => {
    const el = await open(campaign, "");
    const link = [...el.querySelectorAll<HTMLAnchorElement>("a")].find((a) => a.textContent?.includes("Ver cómo van las donaciones"))!;
    expect(link.getAttribute("href")).toBe(`#/panel/${TREASURY}/MxT-AB23CD/200000`);
  });

  it("sin meta, el enlace al panel no lleva meta", async () => {
    const el = await open({ ...campaign, goal: undefined }, "");
    const link = [...el.querySelectorAll<HTMLAnchorElement>("a")].find((a) => a.textContent?.includes("Ver cómo van las donaciones"))!;
    expect(link.getAttribute("href")).toBe(`#/panel/${TREASURY}/MxT-AB23CD`);
  });

  it("el monto se escribe libremente: arranca vacío, sin atajos ni etiquetas, y no deja donar hasta escribir", async () => {
    const el = await open(campaign, "");
    expect(el.querySelector<HTMLInputElement>("input.amount-input")!.value).toBe("");
    expect(el.querySelector(".picker .chip, .picker small")).toBeNull();
    expect(donateButton(el).textContent).toContain("Elige un monto");
    expect(donateButton(el).disabled).toBe(true);
    await typeAmount(el, "35000");
    expect(donateButton(el).textContent).toContain("Donar $35.000");
    expect(donateButton(el).disabled).toBe(false);
  });

  it("dona en dólares digitales: crea la cuenta de prueba y registra fund() en Truway", async () => {
    const el = await open();
    donateButton(el).click();
    await flush();
    await flush();
    expect(m.createDemo).toHaveBeenCalledWith("pagar", expect.any(Function));
    expect(m.convertToUsdc).not.toHaveBeenCalled();
    expect(m.fundDonation).toHaveBeenCalledWith(wallet, TREASURY, "MxT-AB23CD", "12.5");
    expect(m.celebrate).toHaveBeenCalledOnce();
    expect(el.querySelector("h1")!.textContent).toBe("¡Gracias por donar $50.000!");
    // El botón Donar ya no existe: el foco pasa al agradecimiento para que el lector lo anuncie.
    expect(document.activeElement).toBe(el.querySelector("h1"));
    expect(el.textContent).toContain("Confirmado por la red en 4,1 s");
    expect(el.querySelector(`a[href="#/recibo/${HASH}"]`)).not.toBeNull();
    expect(el.querySelector(`a[href="#/panel/${TREASURY}/MxT-AB23CD/200000"]`)).not.toBeNull();
  });

  it("al terminar ordena las acciones: comprobante, campaña y, al final, el registro público como botón", async () => {
    const el = await open();
    donateButton(el).click();
    await flush();
    await flush();
    const actions = [...el.querySelectorAll<HTMLAnchorElement>(".success-actions a")];
    expect(actions.map((a) => a.textContent)).toEqual([
      "Ver mi comprobante→",
      "Ver todas las donaciones de la campaña",
      "Ver el registro público en Stellar↗",
    ]);
    expect(actions.every((a) => a.classList.contains("btn"))).toBe(true);
    const stellar = actions[2];
    expect(stellar.getAttribute("href")).toContain(HASH);
    expect(stellar.target).toBe("_blank");
    expect(stellar.rel).toContain("noopener");
    expect(el.querySelector(".success .success-mark")).not.toBeNull();
  });

  it("guarda la donación en el navegador para encontrar el comprobante al volver", async () => {
    const el = await open();
    donateButton(el).click();
    await flush();
    await flush();
    expect(savedDonations()).toEqual([
      { hash: HASH, label: "$50.000", foundation: "Fundación Luz", cause: "Útiles 2027", at: expect.any(String), panel: `#/panel/${TREASURY}/MxT-AB23CD/200000` },
    ]);
  });

  it("si la donación falla no se guarda nada", async () => {
    m.fundDonation.mockRejectedValue(new Error("El registro en Truway falló."));
    const el = await open();
    donateButton(el).click();
    await flush();
    await flush();
    expect(savedDonations()).toEqual([]);
  });

  it("dona en lumens: primero los convierte a dólares digitales y luego registra", async () => {
    m.restoreDemo.mockReturnValue(wallet);
    const el = await open();
    button(el, "Lumens").click();
    donateButton(el).click();
    await flush();
    await flush();
    expect(m.createDemo).not.toHaveBeenCalled();
    expect(m.convertToUsdc).toHaveBeenCalledWith(q("XLM", "12.5"), wallet, "12.5", "MxT-AB23CD");
    expect(m.fundDonation).toHaveBeenCalledOnce();
    expect(m.convertToUsdc.mock.invocationCallOrder[0]).toBeLessThan(m.fundDonation.mock.invocationCallOrder[0]);
  });

  it("si el registro falla lo explica y deja volver a intentar", async () => {
    m.fundDonation.mockRejectedValue(new Error("El registro en Truway falló. Tu dinero no se movió; inténtalo de nuevo."));
    const el = await open();
    donateButton(el).click();
    await flush();
    await flush();
    expect(el.textContent).toContain("El registro en Truway falló");
    expect(donateButton(el).disabled).toBe(false);
    expect(m.celebrate).not.toHaveBeenCalled();
  });

  it("si falla con la cuenta de prueba guardada, ofrece empezar con una cuenta nueva", async () => {
    m.restoreDemo.mockReturnValue(wallet);
    m.fundDonation.mockRejectedValueOnce(new Error("No te alcanza el saldo para este pago."));
    const el = await open();
    donateButton(el).click();
    await flush();
    await flush();
    expect(el.textContent).toContain("No te alcanza el saldo para este pago.");
    button(el, "cuenta de prueba nueva").click();
    expect(m.forgetDemo).toHaveBeenCalledWith("pagar");
    expect(button(el, "cuenta de prueba nueva")).toBeUndefined();
    donateButton(el).click();
    await flush();
    await flush();
    expect(m.createDemo).toHaveBeenCalledWith("pagar", expect.any(Function));
    expect(m.celebrate).toHaveBeenCalledOnce();
  });

  it("con Freighter no ofrece una cuenta nueva: la billetera es de la persona", async () => {
    m.connectFreighter.mockResolvedValue({ ...wallet, kind: "freighter" });
    m.fundDonation.mockRejectedValueOnce(new Error("No te alcanza el saldo para este pago."));
    const el = await open();
    button(el, "conectar mi billetera").click();
    await flush();
    donateButton(el).click();
    await flush();
    await flush();
    expect(el.textContent).toContain("No te alcanza el saldo");
    expect(button(el, "cuenta de prueba nueva")).toBeUndefined();
  });

  it("si no se puede leer la meta, esconde la barra pero deja donar", async () => {
    m.campaignTotal.mockRejectedValue(new Error("sin red"));
    const el = await open();
    expect(el.querySelector<HTMLElement>(".goal")!.hidden).toBe(true);
    expect(donateButton(el).disabled).toBe(false);
  });
});

describe("Donar: cuenta de quien recibe y billeteras", () => {
  it("si la fundación no acepta dólares digitales no deja donar", async () => {
    m.balances = [{ asset_type: "native" }];
    const el = await open();
    expect(el.textContent).toContain("todavía no acepta dólares digitales");
    expect(donateButton(el).disabled).toBe(true);
  });

  it("pregunta si tienes billetera y, si no, dona con una cuenta de prueba que se crea sola", async () => {
    const el = await open();
    expect(el.textContent).toContain("¿Tienes billetera?");
    expect(button(el, "conectar mi billetera")).toBeDefined();
    expect(el.textContent).not.toContain("¿Cómo pagas?");
  });

  it("paga con la billetera Freighter: la prepara, la usa y no crea una cuenta de prueba", async () => {
    const freighter: Wallet = { ...wallet, kind: "freighter" };
    m.connectFreighter.mockResolvedValue(freighter);
    const el = await open();
    button(el, "conectar mi billetera").click();
    await flush();
    expect(el.querySelector(".payer")!.textContent).toContain("Pagas con tu billetera");
    expect(el.querySelector(".payer")!.textContent).toContain("GBGS…J4MH");
    donateButton(el).click();
    await flush();
    await flush();
    expect(m.createDemo).not.toHaveBeenCalled();
    expect(m.prepareWallet).toHaveBeenCalledWith(freighter, "USDC", "12.5");
    expect(m.fundDonation).toHaveBeenCalledWith(freighter, TREASURY, "MxT-AB23CD", "12.5");
    expect(el.querySelector("h1")!.textContent).toBe("¡Gracias por donar $50.000!");
  });

  it("con la billetera y lumens, prepara con lumens antes de convertir", async () => {
    const freighter: Wallet = { ...wallet, kind: "freighter" };
    m.connectFreighter.mockResolvedValue(freighter);
    const el = await open();
    button(el, "conectar mi billetera").click();
    await flush();
    button(el, "Lumens").click();
    donateButton(el).click();
    await flush();
    await flush();
    expect(m.prepareWallet).toHaveBeenCalledWith(freighter, "XLM", "80");
    expect(m.convertToUsdc).toHaveBeenCalledWith(q("XLM", "12.5"), freighter, "12.5", "MxT-AB23CD");
  });

  it("si la billetera no está lista (sin saldo) lo explica y no registra nada", async () => {
    m.connectFreighter.mockResolvedValue({ ...wallet, kind: "freighter" });
    m.prepareWallet.mockRejectedValueOnce(new Error("Tu billetera no tiene suficientes dólares digitales de prueba."));
    const el = await open();
    button(el, "conectar mi billetera").click();
    await flush();
    donateButton(el).click();
    await flush();
    await flush();
    expect(el.textContent).toContain("no tiene suficientes dólares digitales");
    expect(m.fundDonation).not.toHaveBeenCalled();
    expect(donateButton(el).disabled).toBe(false);
  });

  it("volver a la cuenta de prueba después de conectar la billetera usa la cuenta de prueba", async () => {
    m.connectFreighter.mockResolvedValue({ ...wallet, kind: "freighter" });
    const el = await open();
    button(el, "conectar mi billetera").click();
    await flush();
    button(el, "Usar cuenta de prueba").click();
    donateButton(el).click();
    await flush();
    await flush();
    expect(m.createDemo).toHaveBeenCalledWith("pagar", expect.any(Function));
    expect(m.prepareWallet).not.toHaveBeenCalled();
  });

  it("si Freighter falla muestra por qué y deja pagar con la cuenta de prueba", async () => {
    m.connectFreighter.mockRejectedValue(new Error("Tu billetera está en la red real."));
    const el = await open();
    button(el, "conectar mi billetera").click();
    await flush();
    expect(el.textContent).toContain("Tu billetera está en la red real.");
    expect(el.querySelector(".payer")!.textContent).toContain("¿Tienes billetera?");
  });
});

describe("Donar: enlaces manipulados", () => {
  it("si la tesorería no es de Truway avisa y no deja donar", async () => {
    m.isOfficialTreasury.mockResolvedValue(false);
    const el = await open();
    expect(el.textContent).toContain("no es de Truway");
    expect(donateButton(el).disabled).toBe(true);
  });

  it("si no se pudo verificar por la red deja intentar: fund() vuelve a verificar", async () => {
    m.isOfficialTreasury.mockRejectedValue(new Error("sin red"));
    const el = await open();
    expect(donateButton(el).disabled).toBe(false);
  });

  it("el nombre y la causa del enlace nunca entran como HTML", async () => {
    const el = await open({ ...campaign, merchant: "<img src=x onerror=alert(1)>", title: "<script>alert(1)</script>" });
    expect(el.querySelector("img, script")).toBeNull();
    expect(el.querySelector("h1")!.textContent).toBe("<script>alert(1)</script>");
    expect(el.textContent).toContain("<img src=x onerror=alert(1)>");
  });
});

describe("Donar sin Truway (pago directo)", () => {
  const direct: Charge = { v: 1, to: FOUNDATION, asset: "USDC", amount: "12.5", memo: "MxT-AB23CD", merchant: "Fundación Luz", title: "" };

  it("deja escrito el monto del enlace, sin etiquetas, y paga directo a la cuenta de la fundación", async () => {
    const el = await open(direct, "");
    expect(el.querySelector(".goal")).toBeNull();
    expect(el.querySelector<HTMLInputElement>("input.amount-input")!.value).toBe("$50.000");
    expect(el.textContent).not.toContain("sugerido");
    donateButton(el).click();
    await flush();
    await flush();
    expect(m.pay).toHaveBeenCalledWith({ ...direct, amount: "12.5" }, q("USDC", "12.5"), wallet);
    expect(el.querySelector("h1")!.textContent).toBe("¡Gracias por donar $50.000!");
    expect(el.textContent).toContain("La red lo confirmó en 4,6 s");
  });

  it("un error técnico del pago no se muestra tal cual", async () => {
    m.pay.mockRejectedValue(new TypeError("Cannot read properties of undefined (reading 'digest')"));
    const el = await open(direct);
    donateButton(el).click();
    await flush();
    await flush();
    expect(el.textContent).not.toContain("digest");
    expect(donateButton(el).disabled).toBe(false);
  });

  it("un enlace en lumens muestra el monto fijo en XLM", async () => {
    const el = await open({ ...direct, asset: "XLM", amount: "80" });
    expect(el.querySelector(".amount")!.textContent).toBe("80,00 XLM");
    expect(m.quote).toHaveBeenCalledWith("XLM", "XLM", "80");
  });
});
