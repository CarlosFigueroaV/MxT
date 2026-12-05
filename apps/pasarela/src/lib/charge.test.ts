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

describe("enlaces manipulados (revisión de seguridad T40)", () => {
  const tampered = (patch: Record<string, unknown>) => encodeCharge({ ...base, ...patch } as Charge);

  it("rechaza montos que no son un monto de Stellar", () => {
    for (const amount of ["-1", "1e5", "0x10", "1.12345678", "Infinity", "NaN", "", "0.0000000", 10, null]) {
      expect(() => decodeCharge(tampered({ amount })), String(amount)).toThrow(/monto/);
    }
  });

  it("rechaza montos que no caben en Stellar y normaliza los válidos", () => {
    expect(() => decodeCharge(tampered({ amount: "922337203685.4775808" }))).toThrow(/monto/);
    expect(decodeCharge(tampered({ amount: "922337203685.4775807" })).amount).toBe("922337203685.4775807");
    expect(decodeCharge(tampered({ amount: " 010.500 " })).amount).toBe("10.5");
  });

  it("rechaza cuentas que no son una cuenta Stellar normal", () => {
    const contract = "CCDKD5G2OPQUCAWODXWR7JPZJWENNZMKQU5E3J6HSPIUY5ZFWC3QWWZN";
    const muxed = "MA7QYNF7SOWQ3GLR2BGMZEHXAVIRZA4KVWLTJJFC7MGXUA74P7UJUAAAAAAAAAAAPCICA";
    const secret = "SBKGCMBY56MHTT4EGE3YJIYL4CPWKSGJ7VDEQF4J3B3VO7YLQDGD3KCT";
    for (const to of [contract, muxed, secret, base.to.toLowerCase(), 42]) {
      expect(() => decodeCharge(tampered({ to })), String(to)).toThrow(/cuenta/);
    }
  });

  it("rechaza tesorerías que no son contratos y metas raras", () => {
    for (const treasury of [base.to, "C123", 7]) {
      expect(() => decodeCharge(tampered({ treasury })), String(treasury)).toThrow(/tesorería/);
    }
    for (const goal of ["0", "-5", "05000", "1".repeat(13), "1e6", 5000000]) {
      expect(() => decodeCharge(tampered({ goal })), String(goal)).toThrow(/meta/);
    }
  });

  it("solo acepta USDC o XLM", () => {
    expect(() => decodeCharge(tampered({ asset: "BTC" }))).toThrow(/moneda/);
  });

  it("quita caracteres de control y no deja pasar campos extra", () => {
    const charge = decodeCharge(tampered({ merchant: "Fundación\u0000\u001b Luz", title: "\nCausa\t", extra: "x", __proto__: { admin: true } }));
    expect(charge.merchant).toBe("Fundación Luz");
    expect(charge.title).toBe("Causa");
    expect(Object.keys(charge).sort()).toEqual(["amount", "asset", "memo", "merchant", "title", "to", "v"]);
    expect((charge as unknown as Record<string, unknown>).admin).toBeUndefined();
  });

  it("un JSON que no es un objeto se rechaza como enlace dañado", () => {
    const b64 = (text: string) => btoa(text).replace(/=+$/, "");
    for (const json of ["null", "[]", "5", "\"texto\""]) {
      expect(() => decodeCharge(b64(json)), json).toThrow("El enlace de pago está incompleto o dañado.");
    }
  });
});
