import { describe, expect, it } from "vitest";
import { buildCampaignCharge } from "./campaign-charge";
import { decodeCharge, encodeCharge } from "./charge";
import { TRUWAY } from "./truway";

const FOUNDATION = "GAMFO5ECMCT5ABQSRAAALCPYWEWOZLO2PGUJGN6A7W6Z6ROXN6LNGMKW";

describe("el cobro de una campaña", () => {
  it("lleva a la fundación, la tesorería Truway y el código de la campaña como memo", () => {
    const charge = buildCampaignCharge({ to: FOUNDATION, name: "Fundación Luz", title: "Útiles", id: "MxT-AB23CD", goal: "5000000", copPerUsd: "4000" });
    expect(charge).toMatchObject({ v: 1, to: FOUNDATION, asset: "USDC", memo: "MxT-AB23CD", campaign: "MxT-AB23CD", merchant: "Fundación Luz", title: "Útiles", treasury: TRUWAY.demoTreasury, goal: "5000000" });
  });

  it("el monto de referencia son 50.000 pesos en dólares digitales", () => {
    expect(buildCampaignCharge({ to: FOUNDATION, name: "", title: "", id: "MxT-AB23CD", copPerUsd: "4000" }).amount).toBe("12.5");
  });

  it("sin nombre dice Mi fundación y sin meta no lleva meta", () => {
    const charge = buildCampaignCharge({ to: FOUNDATION, name: "  ", title: "", id: "MxT-AB23CD", copPerUsd: "4000" });
    expect(charge.merchant).toBe("Mi fundación");
    expect("goal" in charge).toBe(false);
  });

  it("sobrevive a ida y vuelta por el enlace", () => {
    const charge = buildCampaignCharge({ to: FOUNDATION, name: "Luz", title: "Útiles", id: "MxT-AB23CD", goal: "1000000", copPerUsd: "3440" });
    expect(decodeCharge(encodeCharge(charge))).toEqual(charge);
  });

  it("con tesorería propia, el enlace apunta a esa y no a la de demostración", () => {
    const own = "CDMFCWRNCSLMR7O2WPDBDITI7CHI5255VUESJ2Y5OATZ2DE4NO7TNMTM";
    const charge = buildCampaignCharge({ to: FOUNDATION, name: "Luz", title: "", id: "MxT-AB23CD", copPerUsd: "4000", treasury: own });
    expect(charge.treasury).toBe(own);
    expect(decodeCharge(encodeCharge(charge))?.treasury).toBe(own);
  });
});
