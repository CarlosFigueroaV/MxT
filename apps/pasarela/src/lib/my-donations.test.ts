// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { savedDonations, saveDonation, type SavedDonation } from "./my-donations";

const hash = (n: number) => n.toString(16).padStart(64, "0");
const donation = (n: number, extra: Partial<SavedDonation> = {}): SavedDonation => ({
  hash: hash(n),
  label: "$50.000",
  foundation: "Fundación Luz",
  cause: "Útiles 2027",
  at: `2026-12-05T1${n % 10}:00:00.000Z`,
  panel: "#/panel/CCDKD5G2OPQUCAWODXWR7JPZJWENNZMKQU5E3J6HSPIUY5ZFWC3QWWZN/MxT-AB23CD",
  ...extra,
});

beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe("mis donaciones guardadas en el navegador", () => {
  it("sin nada guardado la lista está vacía", () => {
    expect(savedDonations()).toEqual([]);
  });

  it("guarda una donación y la devuelve al volver", () => {
    saveDonation(donation(1));
    expect(savedDonations()).toEqual([donation(1)]);
  });

  it("las más recientes van primero", () => {
    saveDonation(donation(1, { at: "2026-12-05T10:00:00.000Z" }));
    saveDonation(donation(2, { at: "2026-12-05T12:00:00.000Z" }));
    saveDonation(donation(3, { at: "2026-12-05T11:00:00.000Z" }));
    expect(savedDonations().map((d) => d.hash)).toEqual([hash(2), hash(3), hash(1)]);
  });

  it("guardar la misma donación dos veces no la duplica", () => {
    saveDonation(donation(1));
    saveDonation(donation(1));
    expect(savedDonations()).toHaveLength(1);
  });

  it("conserva solo las últimas 50", () => {
    for (let i = 1; i <= 55; i++) saveDonation(donation(i, { at: new Date(Date.UTC(2026, 11, 5, 0, i)).toISOString() }));
    const list = savedDonations();
    expect(list).toHaveLength(50);
    expect(list[0].hash).toBe(hash(55));
    expect(list.at(-1)!.hash).toBe(hash(6));
  });

  it("ignora lo guardado que está dañado o fue manipulado", () => {
    localStorage.setItem("mxt.donaciones", JSON.stringify([donation(1), { hash: "no-es-un-hash", label: "$1" }, "texto", null, donation(2, { panel: "javascript:alert(1)" })]));
    expect(savedDonations().map((d) => d.hash)).toEqual([hash(1)]);
    localStorage.setItem("mxt.donaciones", "{esto no es json");
    expect(savedDonations()).toEqual([]);
  });

  it("si el navegador bloquea el almacenamiento no se rompe nada", () => {
    const blocked = () => {
      throw new DOMException("bloqueado", "SecurityError");
    };
    vi.stubGlobal("localStorage", { getItem: blocked, setItem: blocked, removeItem: blocked });
    expect(() => saveDonation(donation(1))).not.toThrow();
    expect(savedDonations()).toEqual([]);
  });
});
