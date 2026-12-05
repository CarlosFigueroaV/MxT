// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { saveDonation, type SavedDonation } from "../lib/my-donations";
import { myDonations } from "./my-donations";

const NOW = Date.parse("2026-12-05T17:00:00Z");
const PANEL = "#/panel/CCDKD5G2OPQUCAWODXWR7JPZJWENNZMKQU5E3J6HSPIUY5ZFWC3QWWZN/MxT-AB23CD";
const hash = (n: number) => n.toString(16).padStart(64, "0");
const donation = (n: number, extra: Partial<SavedDonation> = {}): SavedDonation => ({
  hash: hash(n),
  label: "$50.000",
  foundation: "Fundación Luz",
  cause: "Útiles 2027",
  at: new Date(NOW - n * 3_600_000).toISOString(),
  panel: PANEL,
  ...extra,
});

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers().setSystemTime(NOW);
});
afterEach(() => vi.useRealTimers());

describe("bloque Mis donaciones", () => {
  it("si no hay donaciones guardadas no muestra nada", () => {
    expect(myDonations()).toBeNull();
  });

  it("lista cada donación con su fundación, causa, monto, cuándo fue y enlace al comprobante", () => {
    saveDonation(donation(2, { label: "$20.000", foundation: "Manos Unidas", cause: "Becas" }));
    saveDonation(donation(1));
    const el = myDonations()!;
    const items = [...el.querySelectorAll("li")];
    expect(items).toHaveLength(2);
    expect(items[0].textContent).toContain("Fundación Luz");
    expect(items[0].textContent).toContain("Útiles 2027");
    expect(items[0].textContent).toContain("$50.000");
    expect(items[0].textContent).toContain("hace 1 hora");
    expect(items[0].querySelector<HTMLAnchorElement>("a.receipt-link")!.getAttribute("href")).toBe(`#/recibo/${hash(1)}`);
    expect(items[0].querySelector<HTMLAnchorElement>("a.panel-link")!.getAttribute("href")).toBe(PANEL);
    expect(items[1].textContent).toContain("Manos Unidas");
  });

  it("sin causa muestra solo la fundación", () => {
    saveDonation(donation(1, { cause: "" }));
    const li = myDonations()!.querySelector("li")!;
    expect(li.textContent).toContain("Fundación Luz");
    expect(li.querySelector(".saved-cause")).toBeNull();
  });

  it("muestra todas las guardadas, la más reciente primero, sin recortar", () => {
    for (let i = 1; i <= 8; i++) saveDonation(donation(i));
    const el = myDonations()!;
    const items = [...el.querySelectorAll("li")];
    expect(items).toHaveLength(8);
    expect(items[0].querySelector("a.receipt-link")!.getAttribute("href")).toBe(`#/recibo/${hash(1)}`);
    expect(el.textContent).not.toContain("donaciones más");
  });

  it("aclara dónde está guardado y que el registro en la red es permanente", () => {
    saveDonation(donation(1));
    expect(myDonations()!.textContent).toContain("en este navegador");
    expect(myDonations()!.textContent).toContain("permanente");
  });

  it("los nombres de la fundación y la causa nunca entran como HTML", () => {
    saveDonation(donation(1, { foundation: "<img src=x onerror=alert(1)>", cause: "<script>alert(1)</script>" }));
    const el = myDonations()!;
    expect(el.querySelector("img, script")).toBeNull();
    expect(el.textContent).toContain("<img src=x onerror=alert(1)>");
  });
});
