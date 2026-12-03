import { describe, expect, it } from "vitest";
import { chargeLink, decodeCharge, encodeCharge, newMemo, type Charge } from "./charge";

const base: Charge = {
  v: 1,
  to: "GBGS46GSNUBTNWKZ5L6FDEBTJ4DSGMHA6J5PSS6N5ZDJ2OJTBKMFJ4MH",
  asset: "USDC",
  amount: "10.17",
  memo: "MxT-AB23CD",
  merchant: "Café Ñandú",
  title: "2 cafés",
};

describe("cobro en el enlace", () => {
  it("ida y vuelta conserva todo, con tildes y eñes", () => {
    expect(decodeCharge(encodeCharge(base))).toEqual(base);
  });

  it("el enlace usa la ruta del checkout", () => {
    expect(chargeLink(base, "https://pay.example/#/cobrar")).toMatch(/^https:\/\/pay\.example\/#\/pagar\//);
  });

  it("genera memos que caben en un memo de texto", () => {
    expect(newMemo()).toMatch(/^MxT-[A-Z2-9]{6}$/);
  });

  it("rechaza enlaces manipulados", () => {
    expect(() => decodeCharge("no-es-un-cobro")).toThrow();
    expect(() => decodeCharge(encodeCharge({ ...base, to: "GABC" }))).toThrow(/cuenta/);
    expect(() => decodeCharge(encodeCharge({ ...base, amount: "0" }))).toThrow(/monto/);
    expect(() => decodeCharge(encodeCharge({ ...base, memo: "otro" }))).toThrow(/código/);
  });

  it("lleva la tesorería de Truway y la campaña (por defecto, el código del cobro)", () => {
    const treasury = "CCDKD5G2OPQUCAWODXWR7JPZJWENNZMKQU5E3J6HSPIUY5ZFWC3QWWZN";
    expect(decodeCharge(encodeCharge({ ...base, treasury, campaign: "utiles-2027" }))).toMatchObject({ treasury, campaign: "utiles-2027" });
    expect(decodeCharge(encodeCharge({ ...base, treasury })).campaign).toBe("MxT-AB23CD");
    expect(decodeCharge(encodeCharge(base)).treasury).toBeUndefined();
    expect(() => decodeCharge(encodeCharge({ ...base, treasury: base.to }))).toThrow(/tesorería/);
    expect(() => decodeCharge(encodeCharge({ ...base, treasury, campaign: "<script>" }))).toThrow(/campaña/);
  });

  it("la meta es opcional: con ella viaja en pesos, sin ella la campaña no tiene límite", () => {
    expect(decodeCharge(encodeCharge({ ...base, goal: "5000000" })).goal).toBe("5000000");
    expect(decodeCharge(encodeCharge(base)).goal).toBeUndefined();
    expect(() => decodeCharge(encodeCharge({ ...base, goal: "5.000.000" }))).toThrow(/meta/);
  });

  it("recorta nombres largos", () => {
    expect(decodeCharge(encodeCharge({ ...base, merchant: "x".repeat(99) })).merchant).toHaveLength(40);
  });
});
